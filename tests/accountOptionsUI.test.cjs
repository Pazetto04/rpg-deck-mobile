const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const Renderer = require('react-test-renderer');
const { transformSync } = require('@babel/core');
const load = require('./helpers/loadLib.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const host = (name) => (props) => React.createElement(name, props, props.children);
function component(file, mocks) {
  const code = transformSync(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)((name) => name in mocks ? mocks[name] : require(name), mod, mod.exports);
  return mod.exports;
}
async function checked(work) {
  const original = console.error, errors = [];
  console.error = (...args) => { if (!String(args[0]).startsWith('react-test-renderer is deprecated')) errors.push(args.map(String).join(' ')); };
  try { await work(); assert.deepEqual(errors, []); } finally { console.error = original; }
}
test('Ficha greets the account by name or guests as adventurers and hides save/account status lines', async () => checked(async () => {
  const characters = await load('characters'), game = await load('game');
  let auth = { account: { id: 'owner', displayName: 'Aurora' }, guestDisplayName: 'Local Player' }, data = characters.initialState().characters[0], tree;
  const { default: Dashboard } = component('app/(tabs)/index.js', {
    react: React, 'react-native': { Text: 'text', View: 'view', Keyboard: { dismiss() {} } }, 'expo-router': { router: {} },
    '../../state/AuthProvider': { useAuth: () => auth },
    '../../state/DeckProvider': { useDeck: () => ({ account: auth.account, data, update() {} }) },
    '../../state/ThemeProvider': { useTheme: () => ({ colors: {}, s: {} }) },
    '../../components/ui': { Page: host('page'), Button: host('button'), Card: host('card'), Editor: host('editor'), Field: host('field') },
    '../../components/DeckVisuals': { AttributeSeal: host('attribute'), QuickRollCard: () => null, ResourcePips: () => null, ThemeDivider: () => null },
    '../../components/UserProfile': { UserProfile: () => null },
    '../../components/DashboardBlocks': { DashboardBlocks: () => null },
    '../../components/SystemPresets': { SystemPresets: () => null },
    '../../components/Portrait': { Portrait: () => null },
    '../../components/PortraitEditor': { PortraitEditor: () => null },
    '../../components/CropEditor': { CropEditor: () => null },
    '../../lib/portraits': { storePortrait() {} }, '../../lib/characters': characters, '../../lib/game': game,
  });
  const render = () => React.createElement(Dashboard);
  try {
    await Renderer.act(async () => { tree = Renderer.create(render()); });
    for (const expected of ['Aurora', 'aventureiro(a)', 'aventureiro(a)']) {
      await Renderer.act(async () => tree.update(render()));
      const page = tree.root.findByType('page');
      assert.equal(page.props.title, `Saudações, ${expected}!`);
      assert.equal(page.props.subtitle, 'Onde suas escolhas nos levarão hoje?');
      assert.equal(page.props.showSaveStatus, false);
      if (expected === 'Aurora') { auth = { account: null, guestDisplayName: 'Local Player' }; data = null; }
      else auth = { account: null, guestDisplayName: 'Updated Local' };
    }
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));
test('account deletion requires explicit confirmation, preserves failed requests and clears canceled passwords', async () => checked(async () => {
  let calls = 0, tree;
  const { DeleteAccount } = component('components/DeleteAccount.js', {
    react: React, 'react-native': { Text: 'text' },
    '../state/AuthProvider': { useAuth: () => ({ account: { id: 'owner', email: 'owner@example.com' } }) },
    '../state/DeckProvider': { useDeck: () => ({ pending: 2, deleteAccount: async () => { calls++; throw Error('Backend unavailable'); } }) },
    '../state/ThemeProvider': { useTheme: () => ({ colors: {}, s: {} }) },
    './SettingsAction': { SettingsAction: host('settings-action') },
    './controls': { Button: host('button'), Field: host('field'), Editor: host('editor') },
    './PasswordField': { PasswordField: host('password') },
  });
  const button = (title) => tree.root.findAllByType('button').find((node) => node.props.title === title);
  try {
    await Renderer.act(async () => { tree = Renderer.create(React.createElement(DeleteAccount)); });
    await Renderer.act(async () => tree.root.findByType('settings-action').props.onPress());
    assert.equal(button('Excluir conta permanentemente').props.disabled, true);
    await Renderer.act(async () => tree.root.findByType('password').props.onChangeText('current password'));
    assert.equal(button('Excluir conta permanentemente').props.disabled, true);
    await Renderer.act(async () => tree.root.findByType('field').props.onChangeText('EXCLUIR'));
    assert.equal(button('Excluir conta permanentemente').props.disabled, false);
    await Renderer.act(async () => button('Excluir conta permanentemente').props.onPress());
    assert.equal(calls, 1); assert.equal(tree.root.findByType('editor').props.visible, true);
    assert.ok(tree.root.findAllByType('text').some((node) => node.children.includes('Backend unavailable')));
    await Renderer.act(async () => button('Manter minha conta').props.onPress());
    assert.equal(tree.root.findByType('password').props.value, '');
    assert.equal(tree.root.findByType('field').props.value, '');
    assert.equal(tree.root.findByType('editor').props.visible, false);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));
test('failed account deletion keeps the local deck; confirmed deletion clears only its cache before logout', async () => checked(async () => {
  const { CloudStore, accountKey, guestKey } = await load('cloudStore');
  const model = await load('deleteAccount'), characters = await load('characters');
  const owner = '11111111-1111-4111-8111-111111111111', key = accountKey('test', owner);
  const items = new Map([[guestKey, 'untouched guest data']]), calls = [];
  const storage = { getItem: async (name) => items.get(name) || null, setItem: async (name, value) => { items.set(name, value); }, getAllKeys: async () => [...items.keys()], multiRemove: async (names) => { names.forEach((name) => items.delete(name)); calls.push('clear'); } };
  let fail = true, api, tree;
  const auth = { account: { id: owner }, ready: true, forgetDeletedAccount: async () => calls.push('logout'), setFeedback: (value) => calls.push(value.title) };
  const { DeckProvider, useDeck } = component('state/DeckProvider.js', {
    react: React, 'react-native': { AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    '@react-native-async-storage/async-storage': storage,
    './AuthProvider': { useAuth: () => auth },
    '../lib/refreshDeck': { refreshDeck: async () => ({ kind: 'success', message: 'Atualizado' }) },
    '../lib/cloudStore': { CloudStore, accountKey, guestKey }, '../lib/characters': characters,
    '../lib/supabase': { cloudProject: 'test', supabase: {} }, '../lib/cloudTransport': { createTransport() {} },
    '../lib/deleteAccount': { clearAccountCache: model.clearAccountCache, requestAccountDeletion: async () => { calls.push('request'); if (fail) throw Error('No backend'); } },
  });
  function Read() { const value = useDeck(); React.useEffect(() => { api = value; }, [value]); return null; }
  try {
    await Renderer.act(async () => { tree = Renderer.create(React.createElement(DeckProvider, null, React.createElement(Read))); });
    await Renderer.act(async () => { await assert.rejects(api.deleteAccount('password', 'EXCLUIR'), /No backend/); });
    assert.equal(api.writable, true); assert.equal(items.has(key), true); assert.deepEqual(calls, ['request']);
    fail = false;
    await Renderer.act(async () => api.deleteAccount('password', 'EXCLUIR'));
    assert.equal(items.has(key), false); assert.equal(items.get(guestKey), 'untouched guest data');
    assert.deepEqual(calls.slice(-4), ['request', 'clear', 'logout', 'Conta excluída']);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));


