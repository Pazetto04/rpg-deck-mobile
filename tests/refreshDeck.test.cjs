const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/loadLib.cjs');
const storage = () => { const items = new Map(); return { getItem: async (key) => items.get(key) || null, setItem: async (key,value) => { items.set(key,value); } }; };
function fixture(owner = 'account-a') {
  const calls = [];
  const store = { ready: true, writable: true, owner, syncError: '', flush: async () => calls.push('flush'), sync: async () => calls.push('sync') };
  return { calls, store, refreshProfile: async () => calls.push('profile'), transport: {} };
}
test('manual refresh persists local edits before requesting cloud data and profile updates', async () => {
  const { refreshDeck } = await load('refreshDeck'), f = fixture();
  const result = await refreshDeck(f);
  assert.deepEqual(f.calls, ['flush','profile','sync']);
  assert.equal(result.kind, 'success');
});
test('guest refresh remains local and does not call cloud services', async () => {
  const { refreshDeck } = await load('refreshDeck'), f = fixture(null);
  const result = await refreshDeck(f);
  assert.equal(result.kind, 'local'); assert.deepEqual(f.calls, ['flush']);
});
test('failed profile fetch still attempts deck sync and reports partial failure without claiming complete success', async () => {
  const { refreshDeck } = await load('refreshDeck'), f = fixture();
  f.refreshProfile = async () => { throw Error('Network unavailable'); };
  await assert.rejects(refreshDeck(f), /fichas foram sincronizadas.*perfil/);
  assert.deepEqual(f.calls, ['flush','sync']);
});
test('offline, expired-session and local-save failures stop the indicator with actionable errors', async () => {
  const { refreshDeck } = await load('refreshDeck');
  const offline = fixture(); offline.store.sync = async () => { offline.store.syncError = 'Network failed'; };
  await assert.rejects(refreshDeck(offline), /alterações locais foram mantidas/);
  const expired = fixture(); expired.refreshProfile = async () => { throw { status: 401, message: 'Invalid JWT' }; };
  await assert.rejects(refreshDeck(expired), /Entre novamente/);
  const local = fixture(); local.store.flush = async () => { throw Error('Local storage failed'); };
  await assert.rejects(refreshDeck(local), /Local storage failed/); assert.deepEqual(local.calls, []);
});
test('concurrent background and user sync requests await the same actual CloudStore operation', async () => {
  const { CloudStore } = await load('cloudStore');
  const store = new CloudStore(storage(), 'isolated-account', 'account-a'); await store.load();
  let release, requests = 0;
  const wait = new Promise((resolve) => { release = resolve; });
  const transport = { list: async (kind) => { requests++; if (kind === 'presets') await wait; return []; } };
  const first = store.sync(transport), second = store.sync(transport);
  assert.equal(first, second); assert.equal(store.syncing, true);
  release(); await Promise.all([first,second]);
  assert.equal(requests, 2); assert.equal(store.syncing, false); assert.ok(store.lastSync);
  assert.equal(store.syncTask, null);
});
