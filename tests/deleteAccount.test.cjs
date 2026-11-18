const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { transformSync } = require('@babel/core');
const load = require('./helpers/loadLib.cjs');
const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
function backend() {
  const files = new Set([`${owner}/profile/old/source.jpg`, `${owner}/profile/old/thumbnail.jpg`, `${owner}/character/token/photo.jpg`, `${other}/private.jpg`]);
  const campaignFiles = new Set([`${owner}/campaign/doc.pdf`]);
  const calls = [];
  let validPassword = true, validUser = true, failMedia = false, failDeletion = false;
  const admin = {
    auth: {
      getUser: async (jwt) => { calls.push(['getUser', jwt]); return { data: { user: validUser ? { id: owner, email: 'actual@example.com' } : null } }; },
      admin: {
        signOut: async (jwt, scope) => { calls.push(['revoke', jwt, scope]); return {}; },
        deleteUser: async (id, soft) => { calls.push(['delete', id, soft]); return failDeletion ? { error: Error('Delete failed') } : {}; },
      },
    },
    storage: { from: (bucket) => { assert.ok(['character-portraits','campaign-documents'].includes(bucket)); const bucketFiles=bucket==='campaign-documents' ? campaignFiles : files; return {
      list: async (folder, { limit, offset }) => {
        calls.push(['list', folder, offset]);
        if (failMedia) return { error: Error('Storage failed') };
        const entries = new Map();
        for (const file of bucketFiles) if (file.startsWith(`${folder}/`)) {
          const rest = file.slice(folder.length + 1), name = rest.split('/')[0];
          entries.set(name, { name, id: rest.includes('/') ? null : 'file-id' });
        }
        return { data: [...entries.values()].sort((a, b) => a.name.localeCompare(b.name)).slice(offset, offset + limit) };
      },
      remove: async (paths) => { calls.push(['remove', paths]); paths.forEach((name) => bucketFiles.delete(name)); return {}; },
    }; } },
  };
  let source = fs.readFileSync(path.join(__dirname, '../supabase/functions/delete-account/index.ts'), 'utf8').split('// Hosted entry point.')[0];
  source = source.replace(/^import[^\n]+\n/, '');
  const code = transformSync(source, { configFile: false, babelrc: false, filename: 'index.ts', plugins: ['@babel/plugin-transform-typescript', '@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  new Function('module', 'exports', code)(mod, mod.exports);
  const handler = mod.exports.createDeleteAccountHandler({ admin, verifyPassword: async (email, password) => { calls.push(['password', email, password]); return validPassword; } });
  const request = (body = { password: 'current password', confirmation: 'EXCLUIR' }, token = 'owner-token') => handler(new Request('https://local.test/delete-account', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) }));
  return { calls, files, campaignFiles, request, wrongPassword: () => { validPassword = false; }, invalidUser: () => { validUser = false; }, failMedia: () => { failMedia = true; }, failDeletion: () => { failDeletion = true; } };
}
test('delete function targets Auth owner only, including nested photos and more than one page', async () => {
  const f = backend();
  for (let i = 0; i < 205; i++) f.files.add(`${owner}/character/token/file-${i}.jpg`);
  const result = await f.request({ confirmation: 'EXCLUIR', password: 'current password', userId: other, email: 'forged@example.com' });
  assert.equal(result.status, 200);
  assert.equal(f.campaignFiles.size, 0);
  assert.deepEqual(await result.json(), { deleted: true, userId: owner });
  assert.deepEqual([...f.files], [`${other}/private.jpg`]);
  assert.ok(f.calls.filter((x) => x[0] === 'list').every((x) => x[1] === owner || x[1].startsWith(`${owner}/`)));
  assert.deepEqual(f.calls.find((x) => x[0] === 'password'), ['password', 'actual@example.com', 'current password']);
  assert.deepEqual(f.calls.slice(-2), [['revoke', 'owner-token', 'global'], ['delete', owner, false]]);
});
test('anonymous calls, invalid sessions, wrong passwords and missing confirmation cannot delete data', async () => {
  for (const setup of ['anonymous', 'invalid', 'password', 'confirmation']) {
    const f = backend();
    if (setup === 'invalid') f.invalidUser();
    if (setup === 'password') f.wrongPassword();
    const result = await f.request({ password: 'secret', confirmation: setup === 'confirmation' ? 'no' : 'EXCLUIR' }, setup === 'anonymous' ? null : 'token');
    assert.ok(result.status === 400 || result.status === 401);
    assert.equal(f.calls.filter((x) => ['remove', 'delete', 'revoke'].includes(x[0])).length, 0);
    assert.equal(f.files.size, 4);
  }
});
test('Storage failures stop before Auth deletion; partial deletion failures never report success', async () => {
  const f = backend(); f.failMedia();
  assert.equal((await f.request()).status, 503);
  assert.equal(f.calls.some((x) => x[0] === 'delete'), false);
  const partial = backend(); partial.failDeletion();
  const result = await partial.request();
  assert.equal(result.status, 503);
  assert.match((await result.json()).error, /fotos podem já ter sido removidas/);
  assert.deepEqual([...partial.files], [`${other}/private.jpg`]);
});
test('client requires confirmation/session and sends no owner ID or privileged key', async () => {
  const { requestAccountDeletion } = await load('deleteAccount');
  const campaignFiles = new Set([`${owner}/campaign/doc.pdf`]);
  const calls = [];
  const client = { auth: { getSession: async () => ({ data: { session: { user: { id: owner }, access_token: 'user-jwt' } } }) }, functions: { invoke: async (...args) => { calls.push(args); return { data: { deleted: true, userId: owner } }; } } };
  await assert.rejects(requestAccountDeletion(client, owner, 'password', 'no'), /EXCLUIR/);
  await assert.rejects(requestAccountDeletion(client, other, 'password', 'EXCLUIR'), /Entre novamente/);
  assert.equal(calls.length, 0);
  await requestAccountDeletion(client, owner, 'password', 'EXCLUIR');
  assert.deepEqual(calls[0], ['delete-account', { headers: { Authorization: 'Bearer user-jwt' }, body: { password: 'password', confirmation: 'EXCLUIR' } }]);
});
test('missing backend or unconfirmed response never counts as deletion', async () => {
  const { requestAccountDeletion } = await load('deleteAccount');
  const client = { auth: { getSession: async () => ({ data: { session: { user: { id: owner } } } }) }, functions: { invoke: async () => ({ error: { context: { status: 404 } } }) } };
  await assert.rejects(requestAccountDeletion(client, owner, 'password', 'EXCLUIR'), /Publique delete-account/);
  client.functions.invoke = async () => ({ data: { deleted: true, userId: other } });
  await assert.rejects(requestAccountDeletion(client, owner, 'password', 'EXCLUIR'), /não confirmou/);
});
test('local cleanup preserves guest data, shared photos and other accounts/projects', async () => {
  const { clearAccountCache } = await load('deleteAccount');
  const deckKey = `@rpg-deck/sync/v1/project/${owner}`;
  const keys = [deckKey, `@rpg-deck/sync/v1/import-backup/${encodeURIComponent(deckKey)}`, `@rpg-deck/user-profile/project/${owner}/token`, '@rpg-deck/sync/v1/guest', `@rpg-deck/user-profile/project/${other}/token`, `@rpg-deck/user-profile/another-project/${owner}/token`, '@rpg-deck/photo/shared'];
  let removed;
  await clearAccountCache({ getAllKeys: async () => keys, multiRemove: async (names) => { removed = names; } }, 'project', owner, deckKey);
  assert.deepEqual(removed, keys.slice(0, 3));
});
