const assert = require('node:assert/strict');
const { test } = require('node:test');

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_ANON_KEY = 'test-publishable-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
process.env.JWT_SECRET = 'test-only-recovery-key';
process.env.ADMIN_EMAIL = 'admin@example.invalid';
process.env.ADMIN_RECOVERY_EMAIL = 'recovery@example.invalid';
process.env.ADMIN_RECOVERY_FROM = 'Vishwas <from@example.invalid>';
process.env.RESEND_API_KEY = 'test-resend-only';

const env = require('../src/config/env');
const UserModel = require('../src/models/user.model');
const FaceModel = require('../src/models/admin-face.model');
const FaceService = require('../src/services/face.service');

test('email recovery sends only to the configured inbox and uses the existing single-use login flow', async (t) => {
  const admin = { id: 'email-recovery-admin', role: 'admin', email: process.env.ADMIN_EMAIL };
  const records = new Map();
  const sent = [];
  t.mock.method(UserModel, 'findById', async () => admin);
  t.mock.method(FaceModel, 'addCode', async (id, digest, purpose, options) => {
    assert.equal(id, admin.id);
    assert.equal(purpose, 'login');
    assert.ok(Date.parse(options.expires_at) - Date.now() <= 600_000);
    records.set(digest, options);
  });
  t.mock.method(FaceModel, 'useCode', async (id, digest, purpose) => {
    assert.equal(id, admin.id);
    assert.equal(purpose, 'login');
    return records.delete(digest) ? 'admin-version' : null;
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(options.headers.Authorization, 'Bearer test-resend-only');
    const email = JSON.parse(options.body);
    assert.deepEqual(email.to, ['recovery@example.invalid']);
    assert.equal(email.from, 'Vishwas <from@example.invalid>');
    sent.push(email.text.match(/\b\d{10}\b/)[0]);
    return new Response('{"id":"message"}', { status: 200 });
  });

  await assert.rejects(FaceService.emailRecoveryCode('invalid-token'), { statusCode: 401 });
  assert.equal(records.size, 0);
  assert.equal(sent.length, 0);
  const token = FaceService.issueSession(admin);
  assert.deepEqual(await FaceService.emailRecoveryCode(token), { sent: true });
  assert.equal(records.size, 1);
  assert.equal(sent.length, 1);
  await assert.rejects(FaceService.emailRecoveryCode(FaceService.issueSession(admin)), { statusCode: 429 });
  const result = await FaceService.recover(token, sent[0]);
  assert.equal(result.method, 'recovery');
  await assert.rejects(FaceService.recover(FaceService.issueSession(admin), sent[0]), { statusCode: 403 });
});

test('email recovery fails closed when mail is disabled or unavailable', async (t) => {
  const admin = { id: 'email-failure-admin', role: 'admin', email: process.env.ADMIN_EMAIL };
  t.mock.method(UserModel, 'findById', async () => admin);
  const addCode = t.mock.method(FaceModel, 'addCode', async () => {});
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('delivery failed', { status: 403 }));
  const token = FaceService.issueSession(admin);
  const apiKey = env.resendApiKey;
  t.after(() => { env.resendApiKey = apiKey; });
  env.resendApiKey = undefined;
  await assert.rejects(FaceService.emailRecoveryCode(token), { statusCode: 503 });
  assert.equal(addCode.mock.callCount(), 0);
  assert.equal(fetch.mock.callCount(), 0);

  env.resendApiKey = apiKey;
  const removeCode = t.mock.method(FaceModel, 'removeCode', async () => {});
  await assert.rejects(FaceService.emailRecoveryCode(token), { statusCode: 503 });
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(removeCode.mock.calls[0].arguments, addCode.mock.calls[0].arguments.slice(0, 3));
});
