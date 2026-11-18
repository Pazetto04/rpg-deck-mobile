const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const Renderer = require('react-test-renderer');
const { transformSync } = require('@babel/core');
const load = require('./helpers/loadLib.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const owner = '11111111-1111-4111-8111-111111111111';
const another = '22222222-2222-4222-8222-222222222222';
async function harness(work) {
  const identity = await load('signupFlow'), flow = await load('authFlow');
  const items = new Map([['@rpg-deck/welcome/v1','done']]), photos = [];
  let session = { access_token: 'user-token', user: { id: owner, email: 'owner@example.com', user_metadata: { display_name: 'Before' } } }, listener, fetchUser = async () => ({ data: { user: session.user } }), api, tree;
  const client = { auth: {
    getSession: async () => ({ data: { session } }), refreshSession: async () => {
      const result = await fetchUser();
      if (result.data?.user && result.data.user.id === session?.user.id) {
        session = { ...session, user: result.data.user };
        listener('TOKEN_REFRESHED',session);
      }
      return { ...result, data: { ...result.data, session: result.data?.user ? { ...session, user: result.data.user } : null } };
    },
    onAuthStateChange: (fn) => { listener = fn; return { data: { subscription: { unsubscribe() {} } } }; }, startAutoRefresh() {}, stopAutoRefresh() {},
  } };
  const mocks = {
    react: React,
    'react-native': { Platform: { OS: 'ios' }, AppState: { currentState: 'inactive', addEventListener: () => ({ remove() {} }) } },
    '@react-native-async-storage/async-storage': { getItem: async (key) => items.get(key) || null, setItem: async (key,value) => items.set(key,value) },
    'expo-linking': { addEventListener: () => ({ remove() {} }) },
    '../lib/signupFlow': identity, '../lib/authFlow': flow,
    '../lib/userProfile': { guestProfileKey: 'guest-profile', loadAccountPhoto: async (args) => { photos.push(args); } },
    '../lib/supabase': { cloudConfigured: true, cloudProject: 'test', supabase: client },
  };
  const code = transformSync(fs.readFileSync(path.join(__dirname, '../src/state/AuthProvider.js'), 'utf8'), { configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  new Function('require','module','exports',code)((name) => name in mocks ? mocks[name] : require(name),mod,mod.exports);
  function Probe() { const value = mod.exports.useAuth(); React.useEffect(() => { api = value; },[value]); return null; }
  const original = console.error, errors = [];
  console.error = (...args) => { if (!String(args[0]).startsWith('react-test-renderer is deprecated')) errors.push(args.map(String).join(' ')); };
  try {
    await Renderer.act(async () => { tree = Renderer.create(React.createElement(mod.exports.AuthProvider,null,React.createElement(Probe))); });
    await work({ api: () => api, photos, items, focus: async () => Renderer.act(async () => listener('SIGNED_IN',session)), setFetch: (fn) => { fetchUser = fn; }, switchAccount: async (id) => Renderer.act(async () => { session = { access_token: 'new-token', user: { id, email: 'another@example.com', user_metadata: { display_name: 'Another Player' } } }; listener('SIGNED_IN',session); }) });
    assert.deepEqual(errors,[]);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); console.error = original; }
}
test('refresh reads live profile metadata, caches the new photo and persists the new display name', async () => harness(async ({ api, photos, items, setFetch, focus }) => {
  const avatar = { token: 'new-avatar-token', width: 500, height: 500, crop: { zoom: 1, x: .5, y: .5 } };
  setFetch(async () => ({ data: { user: { id: owner, email: 'owner@example.com', user_metadata: { display_name: 'After', rpg_deck_avatar: avatar } } } }));
  await Renderer.act(async () => api().refreshAccount(owner));
  assert.equal(api().account.displayName,'After'); assert.deepEqual(api().account.avatar,avatar);
  assert.equal(photos.length,1); assert.equal(photos[0].owner,owner); assert.deepEqual(photos[0].avatar,avatar);
  assert.equal(JSON.parse(items.get('@rpg-deck/account/test')).displayName,'After');
  assert.equal(api().session.user.user_metadata.display_name,'After');
  await focus(); assert.equal(api().account.displayName,'After');
}));
test('a late profile response from account A cannot replace account B after a switch', async () => harness(async ({ api, setFetch, switchAccount, items }) => {
  let release;
  setFetch(() => new Promise((resolve) => { release = resolve; }));
  let pending;
  await Renderer.act(async () => { pending = api().refreshAccount(owner); });
  await switchAccount(another);
  await Renderer.act(async () => {
    release({ data: { user: { id: owner, email: 'owner@example.com', user_metadata: { display_name: 'Stale Player' } } } });
    await assert.rejects(pending,/sessão mudou/);
  });
  assert.equal(api().account.id,another); assert.equal(api().account.displayName,'Another Player');
  assert.equal(JSON.parse(items.get('@rpg-deck/account/test')).id,another);
}));

