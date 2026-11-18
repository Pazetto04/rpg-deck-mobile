const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const Renderer = require('react-test-renderer');
const { transformSync } = require('@babel/core');
const load = require('./helpers/loadLib.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function component(file, mocks) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const code = transformSync(source, { configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'] }).code;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)((name) => name in mocks ? mocks[name] : require(name), module, module.exports);
  return module.exports;
}
async function withRenderErrors(work) {
  const original = console.error;
  const errors = [];
  console.error = (...args) => { if (!String(args[0]).startsWith('react-test-renderer is deprecated')) errors.push(args.map(String).join(' ')); };
  try { await work(); assert.deepEqual(errors, [], 'React should not report update-depth or lifecycle errors'); }
  finally { console.error = original; }
}
const freshAuth = () => ({ ready: true, welcomeReady: true, needsWelcome: true, welcomeCompleted: false, account: null, recovery: false, session: null });

test('welcome redirects once and settles on login despite repeated context renders', async () => withRenderErrors(async () => {
  const Context = React.createContext(null);
  const { welcomeDestination } = await load('welcomeNavigation');
  let value = { auth: freshAuth(), path: '/', key: 'root' }, tree;
  const calls = [];
  const screen = () => React.createElement(Context.Provider, { value }, React.createElement(Guard));
  const { WelcomeNavigation: Guard } = component('components/WelcomeNavigation.js', {
    '../state/AuthProvider': { useAuth: () => React.useContext(Context).auth },
    '../lib/welcomeNavigation': { welcomeDestination },
    'expo-router': {
      usePathname: () => React.useContext(Context).path,
      useRootNavigationState: () => ({ key: React.useContext(Context).key }),
      router: { replace(destination) { calls.push(destination); value = { ...value, path: destination }; tree.update(screen()); } },
    },
  });
  try {
    await Renderer.act(async () => { tree = Renderer.create(screen()); });
    assert.deepEqual(calls, ['/auth/login']);
    for (let i = 0; i < 60; i++) await Renderer.act(async () => { value = { ...value, auth: { ...value.auth } }; tree.update(screen()); });
    assert.equal(calls.length, 1);
    await Renderer.act(async () => { value = { ...value, auth: { ...value.auth, needsWelcome: false, welcomeCompleted: true } }; tree.update(screen()); });
    assert.deepEqual(calls, ['/auth/login', '/']);
    for (let i = 0; i < 60; i++) await Renderer.act(async () => { value = { ...value, auth: { ...value.auth } }; tree.update(screen()); });
    assert.equal(calls.length, 2);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));

test('welcome guard waits for navigation readiness and never repeats an uncommitted replace', async () => withRenderErrors(async () => {
  const Context = React.createContext(null);
  const { welcomeDestination } = await load('welcomeNavigation');
  let value = { auth: freshAuth(), path: '/', key: null }, tree;
  const calls = [];
  const { WelcomeNavigation: Guard } = component('components/WelcomeNavigation.js', {
    '../state/AuthProvider': { useAuth: () => React.useContext(Context).auth },
    '../lib/welcomeNavigation': { welcomeDestination },
    'expo-router': { usePathname: () => React.useContext(Context).path, useRootNavigationState: () => ({ key: React.useContext(Context).key }), router: { replace: (destination) => calls.push(destination) } },
  });
  const screen = () => React.createElement(Context.Provider, { value }, React.createElement(Guard));
  try {
    await Renderer.act(async () => { tree = Renderer.create(screen()); }); assert.equal(calls.length, 0);
    await Renderer.act(async () => { value = { ...value, key: 'ready-root' }; tree.update(screen()); });
    for (let i = 0; i < 60; i++) await Renderer.act(async () => { value = { ...value, auth: { ...value.auth } }; tree.update(screen()); });
    assert.deepEqual(calls, ['/auth/login']);
    await Renderer.act(async () => { value = { ...value, path: '/auth/callback' }; tree.update(screen()); });
    assert.equal(calls.length, 1);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));

test('loading a deck, selecting characters and switching accounts do not remount navigation', async () => withRenderErrors(async () => {
  const Context = React.createContext(null);
  const stores = [];
  class Store {
    constructor(storage, key, owner) {
      this.key = key; this.owner = owner; this.ready = false; this.writable = false; this.listeners = new Set();
      this.state = { deck: { characters: [], presets: [], activeCharacterId: null }, conflicts: [] }; this.pending = 0;
      stores.push(this);
    }
    subscribe(fn) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
    async load() {
      await Promise.resolve();
      this.ready = true; this.writable = true;
      this.state = { ...this.state, deck: { characters: [{ id: 'hero-a' }, { id: 'hero-b' }], activeCharacterId: 'hero-a', presets: [] } };
      this.listeners.forEach((fn) => fn());
    }
    edit(updater) { this.state = { ...this.state, deck: updater(this.state.deck) }; this.listeners.forEach((fn) => fn()); }
  }
  const { DeckProvider, useDeck } = component('state/DeckProvider.js', {
    './AuthProvider': { useAuth: () => React.useContext(Context) },
    'react-native': { AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    '@react-native-async-storage/async-storage': {},
    '../lib/deleteAccount': { requestAccountDeletion: async () => {}, clearAccountCache: async () => {} },
    '../lib/refreshDeck': { refreshDeck: async () => ({ kind: 'success', message: 'Atualizado' }) },
    '../lib/cloudStore': { CloudStore: Store, guestKey: 'guest', accountKey: (project, owner) => `${project}/${owner}` },
    '../lib/characters': { builtinPresets: () => [], emptyCharacters: () => {}, clearCustomPresets: () => {}, updateCharacter: () => {} },
    '../lib/cloudTransport': { createTransport: () => ({}) },
    '../lib/supabase': { cloudProject: 'test' },
  });
  let mounts = 0, unmounts = 0, api, tree;
  function Navigator() {
    const deck = useDeck();
    React.useEffect(() => { mounts++; return () => { unmounts++; }; }, []);
    React.useEffect(() => { api = deck; }, [deck]);
    return React.createElement('navigator', null, deck.data?.id || 'loading');
  }
  let auth = freshAuth();
  const screen = () => React.createElement(Context.Provider, { value: auth }, React.createElement(DeckProvider, null, React.createElement(Navigator)));
  try {
    await Renderer.act(async () => { tree = Renderer.create(screen()); });
    assert.equal(mounts, 1); assert.equal(api.data.id, 'hero-a');
    await Renderer.act(async () => { api.updateDeck((deck) => ({ ...deck, activeCharacterId: 'hero-b' })); });
    assert.equal(api.data.id, 'hero-b'); assert.equal(mounts, 1); assert.equal(unmounts, 0);
    await Renderer.act(async () => { auth = { ...auth, account: { id: 'account-b', email: 'b@example.com' } }; tree.update(screen()); });
    assert.equal(stores.at(-1).owner, 'account-b'); assert.equal(api.account.id, 'account-b');
    assert.equal(mounts, 1); assert.equal(unmounts, 0);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));


