const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const Renderer = require('react-test-renderer');
const { transformSync } = require('@babel/core');
const load = require('./helpers/loadLib.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
async function harness(work) {
  const model = await load('passwordChange'), calls = [];
  let failUpdate = false, tree;
  const sdk = {
    getSession: async () => ({ data: { session: { user: { id: 'owner', email: 'owner@example.com' } } } }),
    updateUser: async (data) => { calls.push(['update', data]); return failUpdate ? { error: { message: 'Network failed' } } : {}; },
  };
  const host = (name) => (props) => React.createElement(name, props, props.children);
  const auth = { account: { id: 'owner', email: 'owner@example.com' }, setRecovery: (value) => calls.push(['recovery', value]) };
  const mocks = {
    react: React, 'react-native': { Text: 'text', View: 'view' },
    '../state/AuthProvider': { useAuth: () => auth },
    '../state/ThemeProvider': { useTheme: () => ({ colors: { red: '#f00' }, s: {} }) },
    '../lib/supabase': { supabase: { auth: sdk } }, '../lib/passwordChange': model,
    './controls': { Button: host('button') },
    './PasswordField': { PasswordField: host('password') },
  };
  const code = transformSync(fs.readFileSync(path.join(__dirname, '../src/components/PasswordChange.js'), 'utf8'), { configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)((name) => name in mocks ? mocks[name] : require(name), mod, mod.exports);
  const original = console.error, errors = [];
  console.error = (...args) => { if (!String(args[0]).startsWith('react-test-renderer is deprecated')) errors.push(args.map(String).join(' ')); };
  try {
    await Renderer.act(async () => { tree = Renderer.create(React.createElement(mod.exports.PasswordChange, { onBusy: (value) => calls.push(['busy', value]), onBack: () => calls.push('back') })); });
    const click = async (title) => Renderer.act(async () => tree.root.findAllByType('button').find((node) => node.props.title === title).props.onPress());
    const fill = async (type, label, value) => Renderer.act(async () => tree.root.findAllByType(type).find((node) => node.props.label === label).props.onChangeText(value));
    await work({ tree, calls, click, fill, failUpdate: (value) => { failUpdate = value; } });
    assert.deepEqual(errors, []);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); console.error = original; }
}

test('password form offers only current-password verification and retains entries after a failed save', async () => harness(async ({ tree, calls, click, fill, failUpdate }) => {
  assert.deepEqual(tree.root.findAllByType('password').map((node) => node.props.label), ['Senha atual', 'Nova senha', 'Confirmar nova senha']);
  assert.deepEqual(tree.root.findAllByType('button').map((node) => node.props.title), ['Alterar senha', 'Voltar']);
  await fill('password', 'Senha atual', 'old password');
  await fill('password', 'Nova senha', 'new password');
  await fill('password', 'Confirmar nova senha', 'mismatch');
  await click('Alterar senha');
  assert.equal(calls.filter((x) => Array.isArray(x) && x[0] === 'update').length, 0);
  await fill('password', 'Confirmar nova senha', 'new password');
  failUpdate(true); await click('Alterar senha');
  assert.equal(tree.root.findAllByType('password').length, 3);
  assert.equal(tree.root.findAllByType('password')[0].props.value, 'old password');
  failUpdate(false); await click('Alterar senha');
  assert.equal(tree.root.findAllByType('password').length, 0);
  assert.ok(tree.root.findAllByType('text').some((node) => node.children.includes('Senha alterada!')));
  assert.deepEqual(calls.find((x) => Array.isArray(x) && x[0] === 'update'), ['update', { password: 'new password', current_password: 'old password' }]);
}));
