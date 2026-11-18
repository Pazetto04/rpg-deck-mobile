const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/loadLib.cjs');
test('new password feedback follows the 8–200 policy with field-specific confirmation errors', async () => {
  const { passwordIssue, validatePassword } = await load('passwordRules');
  assert.match(passwordIssue(''), /Crie uma senha/);
  assert.match(passwordIssue('1234567'), /pelo menos 8/);
  assert.match(passwordIssue('x'.repeat(201)), /máximo 200/);
  for (const password of ['12345678', 'x'.repeat(200), '  password  ']) assert.equal(validatePassword(password, password), password);
  assert.throws(() => validatePassword('12345678', ''), (e) => e.field === 'confirm' && /Confirme/.test(e.message));
  assert.throws(() => validatePassword('12345678', '12345679'), (e) => e.field === 'confirm' && /iguais/.test(e.message));
});
test('signup and password changes share the same requirements and messages', async () => {
  const { validateSignup } = await load('signupFlow');
  const { validateNewPassword } = await load('passwordChange');
  for (const password of ['', 'short', 'x'.repeat(201)]) {
    let signup, change;
    try { validateSignup({ displayName: 'Player', email: 'a@example.com', password, confirm: password }); } catch (e) { signup = e; }
    try { validateNewPassword(password, password); } catch (e) { change = e; }
    assert.equal(signup.message, change.message);
    assert.equal(signup.field, 'password');
  }
});
test('login only requires a password and lets Auth verify existing shorter passwords without trimming them', async () => {
  const { loginAccount } = await load('authFeedback');
  const calls = [], auth = { signInWithPassword: async (values) => { calls.push(values); return { data: { user: { id: 'old-user' } } }; } };
  await assert.rejects(loginAccount(auth, { email: 'a@example.com', password: '' }), /Informe sua senha/);
  assert.equal(calls.length, 0);
  for (const password of ['six123', ' password ']) await loginAccount(auth, { email: ' a@example.com ', password });
  assert.deepEqual(calls.map((x) => x.password), ['six123', ' password ']);
  assert.ok(calls.every((x) => x.email === 'a@example.com'));
});
test('Auth feedback handles wrong credentials, unconfirmed email and throttling without claiming which credential failed', async () => {
  const { authErrorMessage } = await load('authFeedback');
  const message = authErrorMessage({ code: 'invalid_credentials', message: 'Private server details' });
  assert.match(message, /E-mail ou senha incorretos/); assert.match(message, /maiúsculas/); assert.match(message, /Esqueci minha senha/);
  assert.doesNotMatch(message, /Private|senha atual|não existe/);
  assert.match(authErrorMessage({ code: 'email_not_confirmed' }), /Confirme seu e-mail/);
  assert.match(authErrorMessage({ status: 429 }), /Aguarde/);
  assert.match(authErrorMessage({ message: 'Network fetch failed' }), /Sem conexão/);
});
test('weak password feedback uses the server reasons without inventing character rules locally', async () => {
  const { authErrorMessage } = await load('authFeedback');
  assert.match(authErrorMessage({ code: 'weak_password', reasons: ['pwned'] }, 'signup'), /vazamentos/);
  assert.match(authErrorMessage({ code: 'weak_password', reasons: ['characters'] }, 'signup'), /exigidos pelo serviço/);
  assert.match(authErrorMessage({ code: 'weak_password', reasons: ['length'] }, 'signup'), /8 a 200/);
  assert.match(authErrorMessage({ code: 'weak_password' }, 'signup'), /8 a 200/);
});
