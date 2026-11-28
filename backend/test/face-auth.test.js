const assert = require('node:assert/strict');
const { test } = require('node:test');
const bcrypt = require('bcryptjs');
const { randomBytes } = require('node:crypto');
process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_ANON_KEY = 'test-publishable-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
process.env.JWT_SECRET = randomBytes(32).toString('base64');
const UserModel = require('../src/models/user.model');
const FaceModel = require('../src/models/admin-face.model');
const AuthService = require('../src/services/auth.service');
const FaceService = require('../src/services/face.service');
const worker = require('../src/services/face-worker');

const admin = { id: '41ee7de3-6803-4033-af9f-e5144d72a90c', role: 'admin' };
const vectorA = Array.from({ length: 128 }, (_, index) => Number(index === 0));
const vectorB = Array.from({ length: 128 }, (_, index) => Number(index === 1));

test('production ignores the reusable development admin code', async (t) => {
  const oldMode = process.env.NODE_ENV;
  const oldCode = process.env.ADMIN_FACE_TEST_CODE;
  process.env.NODE_ENV = 'production';
  process.env.ADMIN_FACE_TEST_CODE = '0000000027';
  t.after(() => {
    if (oldMode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldMode;
    if (oldCode === undefined) delete process.env.ADMIN_FACE_TEST_CODE;
    else process.env.ADMIN_FACE_TEST_CODE = oldCode;
  });
  t.mock.method(UserModel, 'findById', async () => admin);
  t.mock.method(FaceModel, 'getFactor', async () => ({ version: 'old', enrolled_at: new Date() }));
  t.mock.method(FaceModel, 'hasValidCode', async () => false);
  const token = FaceService.issueSession(admin);
  await assert.rejects(FaceService.verifyCode(token, 'replace', '0000000027'), { statusCode: 403 });
});

function captureFixture(t) {
  process.env.FACE_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString('base64');
  t.mock.method(UserModel, 'findById', async () => admin);
  t.mock.method(worker, 'startWorker', async () => {});
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const result = t.mock.method(worker, 'inspect', async () => ({}));
  return {
    result,
    advance: () => { now += 600; },
    image: () => 'data:image/jpeg;base64,' + randomBytes(12).toString('base64'),
  };
}

async function completeCapture(fixture, token, purpose, embedding) {
  let challenge = await FaceService.begin(token, purpose, purpose !== 'verify');
  while (!challenge.completed) {
    const yaw = { center: 0, left: 0.27, right: -0.27 }[challenge.direction];
    fixture.result.mock.mockImplementation(async () => ({ yaw, embedding, digest: randomBytes(32).toString('hex') }));
    fixture.advance();
    challenge = await FaceService.addFrame(token, challenge.challengeId, fixture.image());
  }
  return challenge.challengeId;
}

test('an admin password alone cannot issue a regular session', async (t) => {
  const password = 'disposable-test-password';
  t.mock.method(UserModel, 'findByEmail', async () => ({
    id: '41ee7de3-6803-4033-af9f-e5144d72a90c',
    role: 'admin',
    password_hash: await bcrypt.hash(password, 4),
  }));
  await assert.rejects(AuthService.login('admin@example.invalid', password), { statusCode: 403 });
  await assert.rejects(AuthService.adminLogin('admin@example.invalid', password), { statusCode: 403 });
});

test('a valid citizen password still issues a session', async (t) => {
  const password = 'disposable-test-password';
  t.mock.method(UserModel, 'findByEmail', async () => ({
    id: '0af4a069-355d-4bf9-b5e2-77cf4e93416f',
    role: 'citizen',
    password_hash: await bcrypt.hash(password, 4),
  }));
  const result = await AuthService.login('citizen@example.invalid', password);
  assert.equal(result.user.role, 'citizen');
  assert.equal(result.user.password_hash, undefined);
  assert.ok(result.token);
});

test('a password-stage token alone cannot finish a face session', async (t) => {
  t.mock.method(UserModel, 'findById', async () => admin);
  const token = FaceService.issueSession(admin);
  await assert.rejects(FaceService.verify(token, 'missing-challenge'), { statusCode: 400 });
});

test('synthetic embeddings go through enrollment and one-to-one verification', async (t) => {
  const fixture = captureFixture(t);
  let row = null;
  t.mock.method(FaceModel, 'getFactor', async () => row);
  t.mock.method(FaceModel, 'useCode', async (id, digest, purpose, template) => {
    assert.equal(id, admin.id);
    assert.equal(purpose, 'enroll');
    assert.match(digest, /^[a-f0-9]{64}$/);
    assert.match(template, /^sface-int8-v1\./);
    assert.notEqual(template, JSON.stringify(vectorA));
    row = { version: 'version-synthetic', enrolled_at: new Date(), template };
    return row.version;
  });
  let token = FaceService.issueSession(admin);
  await assert.rejects(FaceService.begin(token, 'enroll', false), { statusCode: 400 });
  const registration = await completeCapture(fixture, token, 'enroll', vectorA);
  await assert.rejects(FaceService.enroll(token, registration, true, 'a'.repeat(32)), { statusCode: 403 });
  await FaceService.enroll(token, registration, true, '0012345678');
  await assert.rejects(FaceService.enroll(token, registration, true, '0012345678'), { statusCode: 401 });
  token = FaceService.issueSession(admin);
  await assert.rejects(FaceService.begin(token, 'enroll', true), { statusCode: 409 });
  const wrong = await completeCapture(fixture, token, 'verify', vectorB);
  await assert.rejects(FaceService.verify(token, wrong), { statusCode: 422 });
  const rightChallenge = await FaceService.begin(token, 'verify', false);
  assert.equal(rightChallenge.totalSteps, 1);
  assert.equal(rightChallenge.direction, 'center');
  fixture.result.mock.mockImplementation(async () => ({ yaw: 0, embedding: vectorA, digest: randomBytes(32).toString('hex') }));
  fixture.advance();
  const rightDone = await FaceService.addFrame(token, rightChallenge.challengeId, fixture.image());
  assert.equal(rightDone.completed, true);
  assert.equal(rightDone.totalSteps, 1);
  const result = await FaceService.verify(token, rightDone.challengeId);
  assert.equal(result.version, row.version);
  assert.equal(result.method, 'face');
  await assert.rejects(FaceService.verify(token, rightDone.challengeId), { statusCode: 401 });
});

test('face replacement requires consent and an account-bound code for the enrolled version', async (t) => {
  const fixture = captureFixture(t);
  t.mock.method(FaceModel, 'getFactor', async () => ({ version: 'original-version', enrolled_at: new Date() }));
  const replace = t.mock.method(FaceModel, 'replaceFace', async (_id, _digest, _template, _version) => 'replacement-version');
  const token = FaceService.issueSession(admin);
  await assert.rejects(FaceService.begin(token, 'replace', false), { statusCode: 400 });
  const challenge = await completeCapture(fixture, token, 'replace', vectorB);
  await assert.rejects(FaceService.enroll(token, challenge, true, '12345'), { statusCode: 403 });
  const result = await FaceService.enroll(token, challenge, true, '0012345678');
  assert.equal(result.version, 'replacement-version');
  const [id, digest, template, expectedVersion] = replace.mock.calls[0].arguments;
  assert.equal(id, admin.id);
  assert.equal(digest, FaceService.codeDigest('0012345678', admin.id, 'replace'));
  assert.notEqual(digest, FaceService.codeDigest('0012345678', admin.id, 'enroll'));
  assert.notEqual(digest, FaceService.codeDigest('0012345678', 'other-admin', 'replace'));
  assert.match(template, /^sface-int8-v1\./);
  assert.equal(expectedVersion, 'original-version');
  await assert.rejects(FaceService.enroll(token, challenge, true, '0012345678'), { statusCode: 401 });
});

test('reused frames and unavailable models fail closed', async (t) => {
  const fixture = captureFixture(t);
  t.mock.method(FaceModel, 'getFactor', async () => null);
  const token = FaceService.issueSession(admin);
  const challenge = await FaceService.begin(token, 'enroll', true);
  const image = fixture.image();
  fixture.result.mock.mockImplementation(async () => ({ yaw: 0, embedding: vectorA, digest: 'e'.repeat(64) }));
  fixture.advance();
  await FaceService.addFrame(token, challenge.challengeId, image);
  fixture.advance();
  await assert.rejects(FaceService.addFrame(token, challenge.challengeId, image), { statusCode: 409 });
  await assert.rejects(FaceService.addFrame(token, challenge.challengeId, fixture.image()), { statusCode: 409 });
  fixture.result.mock.mockImplementation(async () => { throw Object.assign(new Error('Unavailable'), { statusCode: 503 }); });
  await assert.rejects(FaceService.addFrame(token, challenge.challengeId, fixture.image()), { statusCode: 503 });
  await assert.rejects(FaceService.enroll(token, challenge.challengeId, true, '0012345678'), { statusCode: 400 });
});

test('a session expiring during the user lookup cannot redeem a recovery code', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  t.mock.method(UserModel, 'findById', async () => {
    now += 5 * 60_000;
    return admin;
  });
  const redeem = t.mock.method(FaceModel, 'useCode', async () => 'version-synthetic');
  const token = FaceService.issueSession(admin);
  await assert.rejects(FaceService.recover(token, '0000000000'), { statusCode: 401 });
  assert.equal(redeem.mock.callCount(), 0);
});

test('auto-scan tolerates pose retries but blocks repeated liveness failures', async (t) => {
  const fixture = captureFixture(t);
  t.mock.method(FaceModel, 'getFactor', async () => null);
  const token = FaceService.issueSession(admin);
  const challenge = await FaceService.begin(token, 'enroll', true);

  // Multiple harmless pose adjustments should still allow completing the challenge
  fixture.result.mock.mockImplementation(async () => ({ yaw: 0.45, embedding: vectorA, digest: randomBytes(32).toString('hex') }));
  for (let i = 0; i < 10; i += 1) {
    fixture.advance();
    await assert.rejects(FaceService.addFrame(token, challenge.challengeId, fixture.image()), { statusCode: 422 });
  }
  fixture.result.mock.mockImplementation(async () => ({ yaw: 0, embedding: vectorA, digest: randomBytes(32).toString('hex') }));
  fixture.advance();
  const step1 = await FaceService.addFrame(token, challenge.challengeId, fixture.image());
  assert.equal(step1.step, 1);
  assert.equal(step1.completed, false);

  // Slight head turn (0.12 delta) should pass cleanly
  const turnYaw = step1.direction === 'left' ? 0.12 : -0.12;
  fixture.result.mock.mockImplementation(async () => ({ yaw: turnYaw, embedding: vectorA, digest: randomBytes(32).toString('hex') }));
  fixture.advance();
  const step2 = await FaceService.addFrame(token, challenge.challengeId, fixture.image());
  assert.equal(step2.step, 2);

  // Repeated liveness failures should trip strict failure limit (429)
  fixture.result.mock.mockImplementation(async () => {
    throw Object.assign(new Error('Liveness verification failed.'), { statusCode: 422, data: { code: 'liveness' } });
  });
  for (let i = 0; i < 8; i += 1) {
    fixture.advance();
    await assert.rejects(FaceService.addFrame(token, challenge.challengeId, fixture.image()), { statusCode: 422 });
  }
  fixture.advance();
  await assert.rejects(FaceService.addFrame(token, challenge.challengeId, fixture.image()), { statusCode: 429 });
});

test('begin rejects an invalid enrollment code before face capture starts', async (t) => {
  captureFixture(t);
  t.mock.method(FaceModel, 'getFactor', async () => null);
  t.mock.method(FaceModel, 'hasValidCode', async () => false);
  const token = FaceService.issueSession(admin);
  await assert.rejects(FaceService.begin(token, 'enroll', true, '0000000000'), { statusCode: 403 });
});

test('issueCode generates 10-digit replace codes bound to the enrolled version and 10-digit recovery codes', async (t) => {
  t.mock.method(FaceModel, 'getFactor', async () => ({ version: 'ver-1', enrolled_at: '2026-11-28T00:00:00Z' }));
  const added = [];
  t.mock.method(FaceModel, 'addCode', async (userId, digest, purpose, options) => {
    added.push({ userId, digest, purpose, options });
  });
  const replaceIssued = await FaceService.issueCode(admin, 'replace');
  assert.match(replaceIssued.code, /^\d{10}$/);
  assert.equal(replaceIssued.purpose, 'replace');
  assert.equal(added[0].options.factor_version, 'ver-1');

  const recoveryIssued = await FaceService.issueCode(admin, 'login');
  assert.match(recoveryIssued.code, /^\d{10}$/);
  assert.equal(recoveryIssued.purpose, 'login');

  const status = await FaceService.getStatus(admin.id);
  assert.equal(status.enrolled, true);
  assert.equal(status.enrolledAt, '2026-11-28T00:00:00Z');
});

test('verifyCode checks replacement code before starting face capture without consuming it', async (t) => {
  captureFixture(t);
  t.mock.method(FaceModel, 'getFactor', async () => ({ version: 'ver-1', enrolled_at: new Date() }));
  t.mock.method(FaceModel, 'hasValidCode', async (_id, digest) => (
    digest === FaceService.codeDigest('0012345678', admin.id, 'replace')
  ));
  const token = FaceService.issueSession(admin);
  await assert.rejects(FaceService.verifyCode(token, 'replace', '9999999999'), { statusCode: 403 });
  const verified = await FaceService.verifyCode(token, 'replace', '0012345678');
  assert.equal(verified.verified, true);
});

test('configured 10-digit admin code works for replace verification and backup recovery login', async (t) => {
  captureFixture(t);
  process.env.ADMIN_FACE_TEST_CODE = '1122334455';
  t.after(() => { delete process.env.ADMIN_FACE_TEST_CODE; });
  t.mock.method(FaceModel, 'getFactor', async () => ({ version: 'ver-1', enrolled_at: new Date() }));
  t.mock.method(FaceModel, 'hasValidCode', async () => false);
  const ensured = [];
  t.mock.method(FaceModel, 'ensureCode', async (userId, digest, purpose, options) => {
    ensured.push({ userId, digest, purpose, options });
  });
  t.mock.method(FaceModel, 'useCode', async () => 'ver-1');

  const token = FaceService.issueSession(admin);
  const checked = await FaceService.verifyCode(token, 'replace', '1122334455');
  assert.equal(checked.verified, true);

  const recovered = await FaceService.recover(token, '1122334455');
  assert.equal(recovered.method, 'recovery');
  assert.equal(ensured[0].purpose, 'login');
});
