const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = require('./helpers/loadLib.cjs');
function fixture() {
  const calls = [];
  const auth = {
    getSession: async () => ({ data: { session: { user: { id: 'owner' } } } }),
    updateUser: async (data) => { calls.push(data); return { data: { user: { id: 'owner' } } }; },
  };
  return { auth, calls };
}
test('current password is verified with the new password in a single server request', async () => {
  const { changeWithCurrentPassword } = await load('passwordChange');
  const { auth, calls } = fixture();
  await changeWithCurrentPassword(auth, 'owner', 'old password', 'new password', 'new password');
  assert.deepEqual(calls, [{ current_password: 'old password', password: 'new password' }]);
  auth.updateUser = async () => ({ error: { code: 'invalid_credentials' } });
  await assert.rejects(changeWithCurrentPassword(auth, 'owner', 'wrong password', 'new password', 'new password'), (e) => e.code === 'invalid_credentials');
});
test('invalid password entries never reach the password endpoint', async () => {
  const { changeWithCurrentPassword } = await load('passwordChange');
  const { auth, calls } = fixture();
  for (const [current, password, confirm] of [['', 'new password', 'new password'], ['current', 'short', 'short'], ['current', 'new password', 'mismatch'], ['same password', 'same password', 'same password'], ['current', 'x'.repeat(201), 'x'.repeat(201)]]) {
    await assert.rejects(changeWithCurrentPassword(auth, 'owner', current, password, confirm));
  }
  assert.deepEqual(calls, []);
});
test('account switch or expired session blocks password changes', async () => {
  const { changeWithCurrentPassword } = await load('passwordChange');
  const { auth, calls } = fixture();
  for (const session of [null, { user: { id: 'other' } }]) {
    auth.getSession = async () => ({ data: { session } });
    await assert.rejects(changeWithCurrentPassword(auth, 'owner', 'old password', 'new password', 'new password'), /sessão/);
  }
  assert.deepEqual(calls, []);
});
test('errors explain credentials, rate limits and connection failures without offering email codes', async () => {
  const { passwordError } = await load('passwordChange');
  assert.match(passwordError({ code: 'invalid_credentials' }), /senha atual/);
  assert.match(passwordError({ status: 429 }), /Aguarde/);
  assert.match(passwordError({ message: 'Network fetch failed' }), /Sem conexão/);
  assert.match(passwordError({ code: 'reauthentication_needed' }), /Entre novamente/);
});
