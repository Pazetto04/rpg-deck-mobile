const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/loadLib.cjs');
const fields = { displayName: '  Mago da Lua 🌙  ', email: ' player@example.com ', password: 'eight-or-more', confirm: 'eight-or-more' };

test('signup sends the chosen display name as profile metadata with the correct confirmation redirect', async () => {
  const { registerAccount } = await load('signupFlow');
  let request;
  const auth = { async signUp(value) { request = value; return { data: { user: { id: 'test-user' }, session: null }, error: null }; } };
  const feedback = await registerAccount(auth, fields, 'rpgdeck://auth/callback');
  assert.equal(request.options.data.display_name, 'Mago da Lua 🌙');
  assert.equal(request.email, 'player@example.com');
  assert.equal(request.password, fields.password);
  assert.equal(request.options.emailRedirectTo, 'rpgdeck://auth/callback');
  assert.equal(feedback.title, 'Verifique seu e-mail');
  assert.match(feedback.message, /player@example.com/);
  assert.doesNotMatch(JSON.stringify(feedback), /eight-or-more/);
});

test('mismatched confirmations and invalid signup fields prevent the network request', async () => {
  const { registerAccount } = await load('signupFlow');
  let calls = 0;
  const auth = { async signUp() { calls++; assert.fail('Invalid signup must not be sent'); } };
  for (const override of [{ confirm: 'different' }, { confirm: 'eight-or-more ' }, { password: 'short', confirm: 'short' }, { displayName: '   ' }, { displayName: 'x'.repeat(61) }, { email: 'not-an-email' }])
    await assert.rejects(registerAccount(auth, { ...fields, ...override }, 'rpgdeck://auth/callback'));
  assert.equal(calls, 0);
});

test('signup failures never return successful email feedback', async () => {
  const { registerAccount } = await load('signupFlow');
  const error = Error('Email service failed');
  await assert.rejects(registerAccount({ signUp: async () => ({ data: null, error }) }, fields, 'rpgdeck://auth/callback'), (received) => received === error);
  await assert.rejects(registerAccount({ signUp: async () => { throw Error('Offline'); } }, fields, 'rpgdeck://auth/callback'), /Offline/);
});

test('automatic confirmation reports account creation without claiming an email was sent', async () => {
  const { registerAccount } = await load('signupFlow');
  const feedback = await registerAccount({ signUp: async () => ({ data: { session: { user: { id: 'test' } } }, error: null }) }, fields, 'rpgdeck://auth/callback');
  assert.equal(feedback.title, 'Conta criada');
  assert.doesNotMatch(feedback.message, /e-mail|link de confirmação/);
});

test('first-launch login waits for local readiness and preserves returning offline users', async () => {
  const { needsWelcome } = await load('signupFlow');
  const first = { ready: true, welcomeReady: true, welcomeCompleted: false, account: null };
  assert.equal(needsWelcome(first), true);
  assert.equal(needsWelcome({ ...first, ready: false }), false);
  assert.equal(needsWelcome({ ...first, welcomeReady: false }), false);
  assert.equal(needsWelcome({ ...first, welcomeCompleted: true }), false);
  assert.equal(needsWelcome({ ...first, account: { id: 'cached-account', email: 'offline@example.com' } }), false);
});

test('display names personalize the account without changing its ownership ID', async () => {
  const { accountIdentity } = await load('signupFlow');
  assert.deepEqual(accountIdentity({ id: 'actual-owner', email: 'player@example.com', user_metadata: { display_name: '  Any Name ✨ ', user_id: 'forged-owner', role: 'admin' } }), { id: 'actual-owner', email: 'player@example.com', displayName: 'Any Name ✨' });
  assert.equal(accountIdentity({ id: 'old-account', email: 'old@example.com' }).displayName, '');
  assert.equal(accountIdentity({ id: 'odd-metadata', user_metadata: { display_name: { text: 'not a string' } } }).displayName, '');
});
