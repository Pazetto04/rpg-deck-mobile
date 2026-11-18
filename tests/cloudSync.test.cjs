const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/loadLib.cjs');
const copy = (value) => JSON.parse(JSON.stringify(value));
const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
function storage() {
  const values = new Map();
  return { values, fail: false, async getItem(key) { return values.get(key) || null; }, async setItem(key, value) { if (this.fail) throw Error('Disk full'); values.set(key, value); } };
}
async function setup(owner = A, disk = storage()) {
  const { CloudStore, accountKey } = await load('cloudStore');
  const store = new CloudStore(disk, accountKey('test', owner), owner);
  await store.load();
  return { store, disk };
}
async function hero(name = 'Hero') {
  const { createCharacter, builtinPresets } = await load('characters');
  return createCharacter(name, 'Player', builtinPresets()[0]);
}
function transport(owner = A) {
  const rows = { characters: new Map(), presets: new Map() };
  const api = {
    rows, offline: false, afterWrite: null, beforeWrite: null,
    check() { if (this.offline) throw Error('Offline'); },
    async list(kind) { this.check(); return [...rows[kind].values()].map(copy); },
    async get(kind, id) { this.check(); return rows[kind].has(id) ? copy(rows[kind].get(id)) : null; },
    async downloadPortrait() { throw Error('Unexpected image download'); },
    async uploadPortrait() { return { portrait_source_path: null, portrait_thumbnail_path: null, portrait_metadata: {} }; },
    async write(kind, id, revision, payload) {
      this.check(); if (this.beforeWrite) await this.beforeWrite(kind, id);
      const previous = rows[kind].get(id);
      if (revision === null && previous) { const e = Error('Duplicate'); e.code = '23505'; throw e; }
      if (revision !== null && (!previous || previous.revision !== revision)) return null;
      const next = { ...(previous || {}), ...copy(payload), id, user_id: owner, schema_version: 2, revision: previous ? previous.revision + 1 : 1, deleted_at: payload.deleted_at ? new Date().toISOString() : null };
      rows[kind].set(id, next);
      if (this.afterWrite) await this.afterWrite(kind, id);
      return copy(next);
    },
  };
  return api;
}
async function add(store, item) { store.edit((deck) => ({ ...deck, characters: [...deck.characters, item], activeCharacterId: item.id })); await store.flush(); }
function rename(store, id, name) { store.edit((deck) => ({ ...deck, characters: deck.characters.map((c) => c.id === id ? { ...c, character: { ...c.character, name } } : c) })); }

test('first account is empty; legacy guest data is preserved and never automatically uploaded', async () => {
  const { initialState } = await load('characters');
  const { CloudStore, guestKey } = await load('cloudStore');
  const disk = storage(), legacy = initialState();
  disk.values.set('@rpg-deck/v1', JSON.stringify(legacy));
  const guest = new CloudStore(disk, guestKey); await guest.load();
  const { store } = await setup(A, disk); const api = transport(); await store.sync(api);
  assert.deepEqual(store.state.deck.characters, []);
  assert.equal(api.rows.characters.size, 0);
  assert.equal(guest.state.deck.characters[0].id, legacy.characters[0].id);
  assert.equal(disk.values.get('@rpg-deck/v1'), JSON.stringify(legacy));
});

test('explicit guest import is backed up, independent and idempotent across restart', async () => {
  const { initialState, builtinPresets } = await load('characters');
  const legacy = initialState(); legacy.presets = [{ ...builtinPresets()[0], id: 'custom', builtin: false }];
  legacy.characters[0].presetId = 'custom';
  const disk = storage(); disk.values.set('@rpg-deck/v1', JSON.stringify(legacy));
  const { store } = await setup(A, disk);
  assert.equal(await store.importGuest(), 2);
  const imported = store.state.deck.characters[0];
  assert.notEqual(imported.id, legacy.characters[0].id);
  assert.equal(imported.attributes[0].id, legacy.characters[0].attributes[0].id);
  assert.equal(imported.presetId, store.state.deck.presets[0].id);
  assert.ok([...disk.values.keys()].some((key) => key.includes('import-backup')));
  const { store: restored } = await setup(A, disk);
  assert.equal(await restored.importGuest(), 0);
  assert.equal(restored.state.deck.characters.length, 1);
});

test('offline writes and deletions survive restarts and reconcile with tombstones', async () => {
  const { store, disk } = await setup(); const item = await hero(); const api = transport();
  await add(store, item); api.offline = true; await store.sync(api);
  assert.equal(store.pending, 1); assert.ok(store.syncError);
  const { store: reloaded } = await setup(A, disk); api.offline = false; await reloaded.sync(api);
  assert.equal(reloaded.pending, 0); assert.equal(api.rows.characters.get(item.id).revision, 1);
  reloaded.edit((deck) => ({ ...deck, characters: [] })); await reloaded.flush();
  const { store: deleted } = await setup(A, disk); assert.equal(deleted.pending, 1);
  await deleted.sync(api);
  assert.ok(api.rows.characters.get(item.id).deleted_at);
  assert.equal(deleted.pending, 0);
  const { store: newPhone } = await setup(A, storage()); await newPhone.sync(api);
  assert.equal(newPhone.state.deck.characters.length, 0);
});

test('edits made during upload are retained and queued against the acknowledged revision', async () => {
  const { store } = await setup(); const item = await hero(); const api = transport();
  await add(store, item);
  api.afterWrite = async () => { api.afterWrite = null; rename(store, item.id, 'Edited during upload'); };
  await store.sync(api);
  assert.equal(store.state.deck.characters[0].character.name, 'Edited during upload');
  assert.equal(store.pending, 1);
  await store.sync(api); assert.equal(store.pending, 0);
  assert.equal(api.rows.characters.get(item.id).data.character.name, 'Edited during upload');
});

test('a lost INSERT acknowledgement is recovered without duplicate characters', async () => {
  const { store } = await setup(); const item = await hero(); const api = transport(); await add(store, item);
  api.afterWrite = async () => { api.afterWrite = null; throw Error('Connection lost after commit'); };
  await store.sync(api); assert.equal(store.pending, 1);
  await store.sync(api);
  assert.equal(store.pending, 0); assert.equal(store.state.deck.characters.length, 1); assert.equal(api.rows.characters.size, 1);
});

test('concurrent edits preserve local copy and keep the newer server original', async () => {
  const { store } = await setup(); const item = await hero(); const api = transport(); await add(store, item); await store.sync(api);
  rename(store, item.id, 'Local version');
  const remote = api.rows.characters.get(item.id); remote.revision++; remote.data.character.name = 'Other phone';
  await store.sync(api);
  assert.equal(store.state.deck.characters.length, 2);
  assert.equal(store.state.deck.characters.find((c) => c.id === item.id).character.name, 'Other phone');
  assert.ok(store.state.deck.characters.some((c) => c.character.name === 'Local version (cópia local)'));
  assert.equal(store.state.conflicts.length, 1);
});

test('a revision race between pull and push is resolved without blind upsert', async () => {
  const { store } = await setup(); const item = await hero(); const api = transport(); await add(store, item); await store.sync(api);
  rename(store, item.id, 'Local race');
  api.beforeWrite = async () => { api.beforeWrite = null; const remote = api.rows.characters.get(item.id); remote.revision++; remote.data.character.name = 'Remote race'; };
  await store.sync(api);
  assert.equal(store.state.deck.characters.find((c) => c.id === item.id).character.name, 'Remote race');
  assert.ok(store.state.deck.characters.some((c) => c.character.name.startsWith('Local race')));
  assert.equal(store.pending, 1);
});

test('remote deletion preserves unsynced local edits under a new ID', async () => {
  const { store } = await setup(); const item = await hero(); const api = transport(); await add(store, item); await store.sync(api);
  rename(store, item.id, 'Keep my work');
  const remote = api.rows.characters.get(item.id); remote.revision++; remote.deleted_at = new Date().toISOString();
  await store.sync(api);
  assert.equal(store.state.deck.characters.length, 1);
  assert.notEqual(store.state.deck.characters[0].id, item.id);
  assert.match(store.state.deck.characters[0].character.name, /Keep my work/);
});

test('local deletion conflicting with remote edits keeps the remote record', async () => {
  const { store } = await setup(); const item = await hero(); const api = transport(); await add(store, item); await store.sync(api);
  store.edit((deck) => ({ ...deck, characters: [] }));
  const remote = api.rows.characters.get(item.id); remote.revision++; remote.data.character.name = 'Do not delete newer work';
  await store.sync(api);
  assert.equal(store.state.deck.characters[0].character.name, 'Do not delete newer work');
  assert.equal(api.rows.characters.get(item.id).deleted_at, null); assert.equal(store.pending, 0);
});

test('a completed account A request never changes account B cache', async () => {
  const disk = storage(), { store: a } = await setup(A, disk), { store: b } = await setup(B, disk);
  const item = await hero(); const api = transport(); await add(a, item);
  api.afterWrite = async () => { await b.flush(); };
  await a.sync(api);
  assert.equal(b.state.deck.characters.length, 0);
  const { store: restoredB } = await setup(B, disk); assert.equal(restoredB.state.deck.characters.length, 0);
  const { store: restoredA } = await setup(A, disk); assert.equal(restoredA.state.deck.characters[0].id, item.id);
});

test('invalid/cross-account cloud rows and corrupt caches are never accepted or overwritten', async () => {
  const { store, disk } = await setup(); const item = await hero(); const api = transport(); await add(store, item);
  api.rows.characters.set('bad', { id: 'bad', user_id: B, revision: 1, schema_version: 2, data: item, deleted_at: null });
  await store.sync(api); assert.ok(store.syncError); assert.equal(store.state.deck.characters.length, 1); assert.equal(store.pending, 1);
  const before = '{bad-json'; disk.values.set(store.key, before);
  const { store: invalid } = await setup(A, disk); assert.equal(invalid.writable, false); assert.equal(disk.values.get(store.key), before);
});

test('failed local saves block uploads and failed destructive commits preserve originals', async () => {
  const { store, disk } = await setup(); const item = await hero(); const api = transport(); await add(store, item);
  disk.fail = true; rename(store, item.id, 'Unsaved'); await store.sync(api);
  assert.equal(api.rows.characters.size, 0); assert.equal(store.pending, 1); assert.ok(store.error);
  await assert.rejects(store.commitDeck((deck) => ({ ...deck, characters: [] })));
  assert.equal(store.state.deck.characters[0].character.name, 'Unsaved');
  disk.fail = false; await store.flush(); await store.sync(api); assert.equal(store.pending, 0);
});

test('JSONB key order does not create false dirty records and JPEG bytes decode correctly', async () => {
  const { stableJSON } = await load('syncModel'); const { jpegBytes } = await load('mediaBytes');
  assert.equal(stableJSON({ z: 1, a: [{ y: 2, x: 3 }] }), stableJSON({ a: [{ x: 3, y: 2 }], z: 1 }));
  for (const bytes of [[0], [255, 216], [255, 216, 255], [0, 1, 2, 3, 4, 5, 255]]) {
    const base64 = Buffer.from(bytes).toString('base64');
    assert.deepEqual([...new Uint8Array(jpegBytes('data:image/jpeg;base64,' + base64))], bytes);
  }
  assert.throws(() => jpegBytes('data:image/png;base64,AAAA'));
  assert.throws(() => jpegBytes('data:image/jpeg;base64,abc!'));
});

test('native/web auth callbacks accept only the app route and support query and fragment tokens', async () => {
  const { parseAuthCallback } = await load('authFlow');
  assert.equal(parseAuthCallback('https://evil.example/auth/callback?code=steal', 'https://app.example'), null);
  assert.equal(parseAuthCallback('rpgdeck://wrong/callback?code=wrong'), null);
  assert.equal(parseAuthCallback('rpgdeck://auth/other?code=wrong'), null);
  assert.equal(parseAuthCallback('not a URL'), null);
  assert.equal(parseAuthCallback('rpgdeck://auth/callback?code=test-code').code, 'test-code');
  const recovery = parseAuthCallback('http://localhost:8081/auth/callback?type=recovery#access_token=test-access&refresh_token=test-refresh', 'http://localhost:8081');
  assert.equal(recovery.access, 'test-access'); assert.equal(recovery.refresh, 'test-refresh'); assert.equal(recovery.recovery, true);
  assert.equal(parseAuthCallback('rpgdeck://auth/callback?error=expired').error, true);
});

test('downloaded portraits retain cloud identity and do not become spurious pending uploads', async () => {
  const { store } = await setup(); const item = await hero(); const api = transport();
  item.character.photoKey = '@rpg-deck/photo/photo-version';
  api.uploadPortrait = async (sheet) => ({ portrait_source_path: `${A}/${sheet.id}/photo-version/source.jpg`, portrait_thumbnail_path: `${A}/${sheet.id}/photo-version/thumbnail.jpg`, portrait_metadata: { token: 'photo-version' } });
  api.downloadPortrait = async (row) => ({ key: '@rpg-deck/photo/downloaded-version', cacheId: row.portrait_source_path + '|' + row.portrait_thumbnail_path });
  await add(store, item); await store.sync(api); assert.equal(store.pending, 0);
  const { store: newPhone } = await setup(); await newPhone.sync(api);
  assert.equal(newPhone.state.deck.characters[0].character.photoKey, '@rpg-deck/photo/downloaded-version');
  assert.equal(newPhone.pending, 0);
  const row = api.rows.characters.get(item.id); row.revision++; row.portrait_metadata.token = 'new-image';
  api.downloadPortrait = async () => { throw Error('Download interrupted'); };
  await newPhone.sync(api); assert.ok(newPhone.syncError);
  assert.equal(newPhone.state.deck.characters[0].character.photoKey, '@rpg-deck/photo/downloaded-version');
});

test('custom preset deletion synchronizes independently and retains character sheet data', async () => {
  const { builtinPresets } = await load('characters'); const { store } = await setup(); const api = transport();
  const preset = { ...builtinPresets()[0], id: 'custom-preset', builtin: false };
  const item = await hero(); item.presetId = preset.id;
  store.edit((deck) => ({ ...deck, characters: [item], presets: [preset], activeCharacterId: item.id })); await store.sync(api);
  assert.equal(api.rows.presets.size, 1);
  store.edit((deck) => ({ ...deck, presets: [] })); await store.sync(api);
  assert.ok(api.rows.presets.get(preset.id).deleted_at);
  assert.equal(store.state.deck.characters[0].presetId, preset.id);
  assert.equal(store.pending, 0);
});

test('restoring the same deleted ID preserves work under a fresh ID instead of resurrecting a tombstone', async () => {
  const { store } = await setup(); const item = await hero(); const api = transport(); await add(store, item); await store.sync(api);
  store.edit((deck) => ({ ...deck, characters: [] })); await store.sync(api);
  await add(store, item); await store.sync(api);
  assert.equal(store.state.deck.characters.length, 1);
  assert.notEqual(store.state.deck.characters[0].id, item.id);
  assert.ok(api.rows.characters.get(item.id).deleted_at);
  assert.equal(store.pending, 0);
});

test('a failed final deletion commit preserves both in-memory and persisted original sheets', async () => {
  const { store, disk } = await setup(); const item = await hero(); await add(store, item);
  const originalWrite = disk.setItem.bind(disk); let writes = 0;
  disk.setItem = async (key, value) => { if (++writes === 2) throw Error('Final deletion write failed'); return originalWrite(key, value); };
  await assert.rejects(store.commitDeck((deck) => ({ ...deck, characters: [] })));
  assert.equal(store.state.deck.characters[0].id, item.id);
  assert.equal(JSON.parse(disk.values.get(store.key)).deck.characters[0].id, item.id);
});

test('invalid environment values disable cloud access without breaking offline startup', async () => {
  const { cloudConfiguration } = await load('authFlow');
  assert.equal(cloudConfiguration('', ''), null);
  assert.equal(cloudConfiguration('https://', 'sb_publishable_test'), null);
  assert.equal(cloudConfiguration('https://project.supabase.co', 'sb_secret_private'), null);
  assert.equal(cloudConfiguration('https://project.supabase.co', 'sb_publishable_REPLACE_ME'), null);
  assert.equal(cloudConfiguration('https://project.supabase.co', 'sb_publishable_test').project, 'project.supabase.co');
});
