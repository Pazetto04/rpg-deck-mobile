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
async function harness(work) {
  const rules = await load('passwordRules'), flow = await load('signupFlow'), messages = await load('authFeedback');
  const calls = [], feedback = [];
  let loginError = null, signupError = null, tree;
  const auth = { configured: true, account: null, session: null, finishWelcome: async () => calls.push('welcome'), setFeedback: (value) => feedback.push(value) };
  const sdk = {
    signInWithPassword: async (values) => { calls.push(['login', values]); return loginError ? { error: loginError } : { data: { user: { id: 'test' } } }; },
    signUp: async (values) => { calls.push(['signup', values]); return signupError ? { error: signupError } : { data: { session: null } }; },
  };
  const mocks = {
    react: React, 'react-native': { Text: 'text' }, 'expo-router': { router: { replace() {} } },
    './PasswordField': { PasswordField: host('password') }, './ui': { Page: host('page'), Card: host('card'), Button: host('button'), Field: host('field'), Editor: () => null },
    '../state/AuthProvider': { useAuth: () => auth, authRedirect: () => 'rpgdeck://auth/callback' },
    '../state/DeckProvider': { useDeck: () => ({ conflicts: [], pending: 0, writable: false }) },
    '../state/ThemeProvider': { useTheme: () => ({ colors: { red: '#f00' }, s: {} }) },
    '../lib/supabase': { supabase: { auth: sdk } }, '../lib/passwordRules': rules, '../lib/signupFlow': flow, '../lib/authFeedback': messages,
  };
  const code = transformSync(fs.readFileSync(path.join(__dirname, '../src/components/AccountScreen.js'), 'utf8'), { configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)((name) => name in mocks ? mocks[name] : require(name), mod, mod.exports);
  const original = console.error, errors = [];
  console.error = (...args) => { if (!String(args[0]).startsWith('react-test-renderer is deprecated')) errors.push(args.map(String).join(' ')); };
  try {
    await Renderer.act(async () => { tree = Renderer.create(React.createElement(mod.exports.default, { welcome: true })); });
    const click = async (title) => Renderer.act(async () => tree.root.findAllByType('button').find((node) => node.props.title === title).props.onPress());
    const fill = async (type, label, value) => Renderer.act(async () => tree.root.findAllByType(type).find((node) => node.props.label === label).props.onChangeText(value));
    const alerts = () => tree.root.findAllByType('text').filter((node) => node.props.accessibilityRole === 'alert').map((node) => node.children.join(' '));
    await work({ tree, calls, feedback, click, fill, alerts, failLogin: (value) => { loginError = value; }, failSignup: (value) => { signupError = value; } });
    assert.deepEqual(errors, []);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); console.error = original; }
}
test('signup shows password requirements, blocks short/mismatched passwords and clears errors after success', async () => harness(async ({ tree, calls, feedback, click, fill, alerts, failSignup }) => {
  await click('Não tenho conta');
  assert.ok(tree.root.findAllByType('text').some((node) => node.children.includes('Use de 8 a 200 caracteres.')));
  await fill('field', 'Nome de exibição', 'Player'); await fill('field', 'E-mail', 'a@example.com');
  await fill('password', 'Senha', 'short'); await fill('password', 'Confirmar senha', 'short');
  await click('Criar conta');
  assert.ok(alerts().some((text) => /pelo menos 8/.test(text))); assert.equal(calls.length, 0);
  await fill('password', 'Senha', 'new password'); await click('Criar conta');
  assert.ok(alerts().some((text) => /iguais/.test(text))); assert.equal(calls.length, 0);
  await fill('password', 'Confirmar senha', 'new password');
  failSignup({ code: 'weak_password', reasons: ['pwned'] }); await click('Criar conta');
  assert.ok(alerts().some((text) => /vazamentos/.test(text))); assert.equal(feedback.length, 0);
  failSignup(null); await fill('password', 'Senha', 'safer password'); await fill('password', 'Confirmar senha', 'safer password');
  await click('Criar conta');
  assert.equal(feedback.length, 1); assert.deepEqual(alerts(), []);
}));
test('login reports missing/incorrect password and confirmation/rate errors without blocking older passwords', async () => harness(async ({ calls, click, fill, alerts, failLogin }) => {
  await fill('field', 'E-mail', 'a@example.com'); await click('Entrar');
  assert.ok(alerts().some((text) => /Informe sua senha/.test(text))); assert.equal(calls.length, 0);
  await fill('password', 'Senha', 'six123');
  failLogin({ code: 'invalid_credentials' }); await click('Entrar');
  assert.ok(alerts().some((text) => /E-mail ou senha incorretos/.test(text))); assert.equal(calls.includes('welcome'), false);
  failLogin({ code: 'email_not_confirmed' }); await click('Entrar');
  assert.ok(alerts().some((text) => /Confirme seu e-mail/.test(text)));
  failLogin({ status: 429 }); await click('Entrar');
  assert.ok(alerts().some((text) => /Aguarde/.test(text)));
  failLogin(null); await click('Entrar');
  assert.ok(calls.includes('welcome')); assert.deepEqual(alerts(), []);
}));
