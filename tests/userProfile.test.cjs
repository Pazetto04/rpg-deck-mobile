const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/loadLib.cjs');
const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const photo = { source: 'data:image/jpeg;base64,/9j/', uri: 'data:image/jpeg;base64,/9j/', width: 500, height: 500, crop: { zoom: 2, x: 0.3, y: 0.7 } };
function fixture() {
  const items = new Map(), uploads = [], updates = [];
  let active = owner, failUpload = false;
  const storage = { getItem: async (key) => items.get(key) || null, setItem: async (key, value) => { items.set(key, value); } };
  const client = {
    auth: {
      getSession: async () => ({ data: { session: active ? { user: { id: active } } : null } }),
      updateUser: async (update) => { updates.push(update); return { data: { user: { id: active, user_metadata: update.data } } }; },
    },
    storage: { from: (bucket) => { assert.equal(bucket, 'character-portraits'); return {
      upload: async (path, bytes, options) => { uploads.push({ path, bytes, options }); return failUpload ? { error: Error('Upload failed') } : {}; },
      download: async () => { throw Error('Unexpected download'); },
    }; } },
  };
  return { items, uploads, updates, client, storage, setOwner: (id) => { active = id; }, fail: () => { failUpload = true; }, options: { client, storage, project: 'test-project', owner, displayName: '  New Name  ', photoChanged: true, photo, token: 'new-avatar-123' } };
}
test('account profile uploads JPEG bytes privately before publishing bounded metadata', async () => {
  const { saveAccountProfile, profileCacheKey } = await load('userProfile');
  const f = fixture();
  const user = await saveAccountProfile(f.options);
  assert.equal(user.id, owner);
  assert.deepEqual(f.uploads.map((x) => x.path), [`${owner}/profile/new-avatar-123/source.jpg`, `${owner}/profile/new-avatar-123/thumbnail.jpg`]);
  assert.ok(f.uploads.every((x) => x.bytes instanceof ArrayBuffer && x.options.contentType === 'image/jpeg' && x.options.upsert === false));
  assert.deepEqual(f.updates[0].data, { display_name: 'New Name', rpg_deck_avatar: { token: 'new-avatar-123', width: 500, height: 500, crop: photo.crop } });
  assert.deepEqual(JSON.parse(f.items.get(profileCacheKey('test-project', owner, 'new-avatar-123'))), photo);
});
test('failed media upload preserves the previous Auth profile and supports retry', async () => {
  const { saveAccountProfile } = await load('userProfile');
  const f = fixture(); f.fail();
  await assert.rejects(saveAccountProfile(f.options), /Upload failed/);
  assert.equal(f.updates.length, 0);
});
test('display-name-only edits preserve a remote photo that has not downloaded', async () => {
  const { saveAccountProfile } = await load('userProfile');
  const f = fixture();
  await saveAccountProfile({ ...f.options, photoChanged: false, photo: null });
  assert.deepEqual(f.updates, [{ data: { display_name: 'New Name' } }]);
  assert.equal(f.uploads.length, 0);
});
test('removing the profile photo restores the bundled default without uploading', async () => {
  const { saveAccountProfile } = await load('userProfile');
  const f = fixture();
  await saveAccountProfile({ ...f.options, photo: null });
  assert.deepEqual(f.updates[0].data, { display_name: 'New Name', rpg_deck_avatar: null });
  assert.equal(f.uploads.length, 0);
});
test('signed-out and switched-account saves cannot update another account', async () => {
  const { saveAccountProfile } = await load('userProfile');
  for (const id of [null, other]) {
    const f = fixture(); f.setOwner(id);
    await assert.rejects(saveAccountProfile(f.options), /Entre novamente/);
    assert.equal(f.uploads.length, 0); assert.equal(f.updates.length, 0);
  }
  const f = fixture();
  f.storage.setItem = async () => { f.setOwner(other); };
  await assert.rejects(saveAccountProfile(f.options), /Entre novamente/);
  assert.equal(f.updates.length, 0);
});
test('cached photos open offline and cache keys separate accounts and projects', async () => {
  const { loadAccountPhoto, profileCacheKey } = await load('userProfile');
  const f = fixture();
  f.items.set(profileCacheKey('test-project', owner, 'new-avatar-123'), JSON.stringify(photo));
  f.client.auth.getSession = async () => { throw Error('Offline'); };
  const args = { ...f.options, avatar: { ...photo, token: 'new-avatar-123' } };
  assert.deepEqual(await loadAccountPhoto(args), photo);
  await assert.rejects(loadAccountPhoto({ ...args, owner: other }), /Offline/);
  await assert.rejects(loadAccountPhoto({ ...args, project: 'another-project' }), /Offline/);
});
test('guest profile persists locally without modifying account cache', async () => {
  const { saveGuestProfile, guestProfileKey } = await load('userProfile');
  const f = fixture();
  const saved = await saveGuestProfile(f.storage, '  Local Player  ', photo);
  assert.deepEqual(JSON.parse(f.items.get(guestProfileKey)), saved);
  assert.equal(saved.displayName, 'Local Player'); assert.equal(f.updates.length, 0);
  await saveGuestProfile(f.storage, 'Local Player', null);
  assert.equal(JSON.parse(f.items.get(guestProfileKey)).portrait, null);
});
test('invalid display names, image sizes and metadata paths are rejected', async () => {
  const { profileAvatar, saveAccountProfile } = await load('userProfile');
  const f = fixture();
  for (const displayName of ['', '  ', 'a'.repeat(61)]) await assert.rejects(saveAccountProfile({ ...f.options, displayName }), /nome de exibição/);
  for (const avatar of [{ ...photo, token: '../another-owner' }, { ...photo, token: 'valid-token', width: 9000 }, { ...photo, token: 'valid-token', crop: { ...photo.crop, zoom: Infinity } }]) assert.equal(profileAvatar(avatar), null);
  assert.equal(f.updates.length, 0);
});
test('account identity ignores untrusted metadata paths and keeps ownership from Auth', async () => {
  const { accountIdentity } = await load('signupFlow');
  const identity = accountIdentity({ id: owner, user_metadata: { user_id: other, rpg_deck_avatar: { ...photo, token: 'valid-token', path: `${other}/secret.jpg` } } });
  assert.equal(identity.id, owner);
  assert.deepEqual(identity.avatar, { token: 'valid-token', width: 500, height: 500, crop: photo.crop });
});
test('simultaneous profile refresh and avatar rendering share the same cached-photo lookup', async () => {
  const { loadAccountPhoto, profileCacheKey } = await load('userProfile');
  const f = fixture();
  f.items.set(profileCacheKey('test-project', owner, 'new-avatar-123'), JSON.stringify(photo));
  let reads = 0;
  const original = f.storage.getItem;
  f.storage.getItem = async (key) => { reads++; await Promise.resolve(); return original(key); };
  const args = { ...f.options, avatar: { ...photo, token: 'new-avatar-123' } };
  const first = loadAccountPhoto(args), second = loadAccountPhoto(args);
  assert.equal(first, second); assert.deepEqual(await first, photo); assert.equal(reads, 1);
});
