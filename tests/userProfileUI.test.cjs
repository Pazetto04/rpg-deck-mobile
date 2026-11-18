const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const Renderer = require('react-test-renderer');
const { transformSync } = require('@babel/core');
const load = require('./helpers/loadLib.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
async function harness(run) {
  const model = await load('userProfile'), items = new Map(), calls = [];
  const original = console.error, errors = [];
  console.error = (...args) => { if (!String(args[0]).startsWith('react-test-renderer is deprecated')) errors.push(args.map(String).join(' ')); };
  const Context = React.createContext(null);
  const storage = { getItem: async (key) => items.get(key) || null, setItem: async (key, value) => { items.set(key, value); } };
  let auth = { account: null, logout: async () => { calls.push('logout'); } }, tree;
  const host = (name) => (props) => React.createElement(name, props, props.children);
  const mocks = {
    'react': React,
    'react-native': { Pressable: 'pressable', Text: 'text', View: 'view' },
    '@react-native-async-storage/async-storage': storage,
    'expo-router': { router: { push: (route) => calls.push(route) } },
    '../state/AuthProvider': { useAuth: () => React.useContext(Context) },
    '../state/DeckProvider': { useDeck: () => ({ pending: 2, writable: true, flush: async () => { calls.push('flush'); } }) },
    '../state/ThemeProvider': { useTheme: () => ({ colors: { red: '#f00' }, s: {} }) },
    '../lib/supabase': { cloudProject: 'test', supabase: null },
    '../lib/game': { uid: () => 'test-token' },
    '../lib/userProfile': { ...model, loadAccountPhoto: async () => null },
    './PasswordChange': { PasswordChange: host('password-change') },
    './UserAvatar': { UserAvatar: host('avatar') },
    './PortraitEditor': { PortraitEditor: host('portrait-editor') },
    './CropEditor': { CropEditor: host('crop-editor') },
    './controls': { Button: host('button'), Field: host('field'), Editor: (props) => React.createElement('editor', props, props.children, props.overlay) },
  };
  const code = transformSync(fs.readFileSync(path.join(__dirname, '../src/components/UserProfile.js'), 'utf8'), { configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)((name) => name in mocks ? mocks[name] : require(name), mod, mod.exports);
  const render = () => React.createElement(Context.Provider, { value: auth }, React.createElement(mod.exports.UserProfile));
  try {
    await Renderer.act(async () => { tree = Renderer.create(render()); });
    await run({ tree, items, calls, model, update: async (value) => { auth = value; await Renderer.act(async () => tree.update(render())); } });
    assert.deepEqual(errors, []);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); console.error = original; }
}
const click = async (tree, title) => Renderer.act(async () => tree.root.findAllByType('button').find((node) => node.props.title === title).props.onPress());
test('profile popup supports cropping, saves guest changes and settles across repeated renders', async () => harness(async ({ tree, items, model, update }) => {
  await Renderer.act(async () => tree.root.findByType('pressable').props.onPress());
  assert.equal(tree.root.findByType('editor').props.title, 'Meu perfil');
  await Renderer.act(async () => tree.root.findByType('field').props.onChangeText('My Player'));
  const photo = { source: 'data:image/jpeg;base64,/9j/', uri: 'data:image/jpeg;base64,/9j/', width: 500, height: 500, crop: { zoom: 1, x: 0.5, y: 0.5 } };
  await Renderer.act(async () => tree.root.findByType('portrait-editor').props.onCropRequest(photo));
  assert.equal(tree.root.findAllByType('editor').length, 1);
  await Renderer.act(async () => tree.root.findByType('crop-editor').props.onConfirm(photo));
  await click(tree, 'Salvar perfil');
  assert.equal(tree.root.findAllByType('editor').length, 0);
  assert.deepEqual(JSON.parse(items.get(model.guestProfileKey)), { displayName: 'My Player', portrait: photo });
  assert.equal(tree.root.findByType('avatar').props.uri, photo.uri);
  for (let i = 0; i < 5; i++) await update({ account: null });
  assert.match(tree.root.findByType('pressable').props.accessibilityLabel, /My Player/);
}));
test('account switches close the old profile and logout flushes local changes first', async () => harness(async ({ tree, calls, update }) => {
  await Renderer.act(async () => tree.root.findByType('pressable').props.onPress());
  await Renderer.act(async () => tree.root.findByType('field').props.onChangeText('Unsaved Guest'));
  await update({ account: { id: 'user-A', displayName: 'Account Player', email: 'test@example.com' }, setRecovery: () => {}, logout: async () => { calls.push('logout'); } });
  assert.equal(tree.root.findAllByType('editor').length, 0);
  await Renderer.act(async () => tree.root.findByType('pressable').props.onPress());
  assert.equal(tree.root.findByType('field').props.value, 'Account Player');
  await click(tree, 'Alterar senha');
  assert.equal(tree.root.findAllByType('editor').length, 1);
  assert.equal(tree.root.findByType('editor').props.title, 'Alterar senha');
  await Renderer.act(async () => tree.root.findByType('password-change').props.onBack());
  assert.equal(tree.root.findByType('editor').props.title, 'Meu perfil');
  await click(tree, 'Sair da conta');
  assert.equal(tree.root.findAllByType('editor').length, 1);
  await click(tree, 'Sair e abrir modo local');
  assert.deepEqual(calls, ['flush', 'logout']);
}));


