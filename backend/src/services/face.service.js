const { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const UserModel = require('../models/user.model');
const FaceModel = require('../models/admin-face.model');
const worker = require('./face-worker');
const RecoveryEmail = require('./recovery-email.service');
const AppError = require('../utils/AppError');

const authAudience = 'vishwas-admin-face';
const sessionMs = 5 * 60_000;
const challengeMs = 90_000;
const replayMs = 5 * 60_000;
const frameLimit = 45;
const strictFailureLimit = 8;
const minHoldMs = 200;
const recoveryEmailLifetimeMs = 10 * 60_000;
const recoveryEmailCooldownMs = 60_000;
const recoveryEmailRequests = new Map();
const sessions = new Map();
const recentFrames = new Map();
const threshold = Number(process.env.FACE_SIMILARITY_THRESHOLD ?? 0.363);

function tempSecret() {
  return createHmac('sha256', env.jwtSecret).update(authAudience).digest();
}

function templateKey() {
  const key = Buffer.from(process.env.FACE_ENCRYPTION_KEY || '', 'base64');
  if (key.length !== 32) throw new AppError('Face verification server unavailable. Use a recovery code.', 503);
  return key;
}

function encrypt(userId, vector) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', templateKey(), iv);
  cipher.setAAD(Buffer.from('sface-int8-v1:' + userId));
  const raw = Buffer.alloc(128 * 4);
  vector.forEach((value, index) => raw.writeFloatLE(value, index * 4));
  const encrypted = Buffer.concat([cipher.update(raw), cipher.final()]);
  return ['sface-int8-v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url')].join('.');
}

function decrypt(userId, stored) {
  try {
    const [model, iv, tag, encrypted] = stored.split('.');
    if (model !== 'sface-int8-v1') throw new Error('Incompatible embedding');
    const cipher = createDecipheriv('aes-256-gcm', templateKey(), Buffer.from(iv, 'base64url'));
    cipher.setAAD(Buffer.from(model + ':' + userId));
    cipher.setAuthTag(Buffer.from(tag, 'base64url'));
    const raw = Buffer.concat([cipher.update(Buffer.from(encrypted, 'base64url')), cipher.final()]);
    if (raw.length !== 512) throw new Error('Invalid embedding length');
    return Array.from({ length: 128 }, (_, index) => raw.readFloatLE(index * 4));
  } catch {
    throw new AppError('Face enrollment is unavailable. Use a recovery code.', 503);
  }
}

function matches(left, right) {
  if (!Number.isFinite(threshold) || threshold < 0.363 || threshold > 1) {
    throw new AppError('Face verification server unavailable. Use a recovery code.', 503);
  }
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== 128 || right.length !== 128 ||
      !left.every(Number.isFinite) || !right.every(Number.isFinite)) {
    throw new AppError('Face verification server unavailable. Use a recovery code.', 503);
  }
  const dot = left.reduce((sum, value, i) => sum + value * right[i], 0);
  return dot / (Math.hypot(...left) * Math.hypot(...right)) >= threshold;
}

function prune(map) {
  const now = Date.now();
  for (const [key, value] of map) {
    if (value.expires <= now) map.delete(key);
  }
}

setInterval(() => {
  prune(sessions);
  prune(recentFrames);
  prune(recoveryEmailRequests);
  const now = Date.now();
  for (const session of sessions.values()) {
    if (session.challenge?.expires <= now) session.challenge = undefined;
  }
}, 30_000).unref();

function issueSession(user) {
  if (user.role !== 'admin') throw AppError.forbidden();
  prune(sessions);
  if (sessions.size >= 256) throw AppError.tooManyRequests('Too many active admin login attempts. Try again later.');
  const id = randomUUID();
  const token = jwt.sign({}, tempSecret(), {
    subject: user.id, jwtid: id, audience: authAudience, expiresIn: sessionMs / 1000, algorithm: 'HS256',
  });
  sessions.set(id, { userId: user.id, expires: Date.now() + sessionMs, frames: 0, strictFailures: 0, codeAttempts: 0 });
  return token;
}

async function withSession(token, fn) {
  let claims;
  try {
    claims = jwt.verify(token, tempSecret(), { audience: authAudience, algorithms: ['HS256'] });
  } catch {
    throw AppError.unauthorized('Admin sign-in expired. Sign in again.');
  }
  const session = sessions.get(claims.jti);
  const assertActive = () => {
    if (!session || sessions.get(claims.jti) !== session ||
        session.expires <= Date.now() || session.userId !== claims.sub) {
      throw AppError.unauthorized('Admin sign-in expired. Sign in again.');
    }
  };
  assertActive();
  if (session.busy) throw AppError.conflict('Another admin verification request is in progress.');
  session.busy = true;
  try {
    const user = await UserModel.findById(session.userId);
    assertActive();
    if (user?.role !== 'admin') throw AppError.forbidden('Administrator access is required.');
    const consume = () => sessions.delete(claims.jti);
    return await fn(session, user, consume, assertActive);
  } finally {
    session.busy = false;
  }
}

function challengeFor(session, id) {
  const challenge = session.challenge;
  if (!challenge || challenge.id !== id || challenge.expires <= Date.now()) {
    throw AppError.badRequest('Face challenge expired or incomplete. Start a new capture.');
  }
  return challenge;
}

const envCodeFile = path.resolve(__dirname, '../../.env.admin-enrollment.local');

function configuredAdminCode() {
  if (process.env.NODE_ENV === 'production') return null;
  if (process.env.NODE_ENV === 'test' && !process.env.ADMIN_FACE_TEST_CODE) return null;
  if (process.env.ADMIN_FACE_TEST_CODE && /^\d{10}$/.test(process.env.ADMIN_FACE_TEST_CODE)) {
    return process.env.ADMIN_FACE_TEST_CODE;
  }
  try {
    if (!fs.existsSync(envCodeFile)) return null;
    const line = fs.readFileSync(envCodeFile, 'utf8')
      .split(/\r?\n/)
      .find((entry) => entry.startsWith('ADMIN_FACE_ENROLLMENT_CODE='));
    if (!line) return null;
    const code = line.slice('ADMIN_FACE_ENROLLMENT_CODE='.length).trim();
    return /^\d{10}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

function matchesConfiguredCode(code) {
  const expected = configuredAdminCode();
  if (!expected || typeof code !== 'string' || code.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(code, 'utf8'), Buffer.from(expected, 'utf8'));
}

function codeDigest(code, userId, purpose) {
  if (typeof code !== 'string' || !/^\d{10}$/.test(code)) {
    throw AppError.forbidden('Invalid or used admin code.');
  }
  return createHmac('sha256', env.jwtSecret)
    .update(JSON.stringify(['admin-face-code-v1', userId, purpose, code]))
    .digest('hex');
}

async function redeem(session, code, purpose, template, expectedVersion) {
  if (++session.codeAttempts > 5) throw AppError.tooManyRequests('Too many code attempts. Sign in again.');
  const digest = codeDigest(code, session.userId, purpose);
  if (matchesConfiguredCode(code)) {
    const options = { expires_at: new Date(Date.now() + 10 * 60_000).toISOString() };
    if (purpose === 'replace' && expectedVersion) options.factor_version = expectedVersion;
    await FaceModel.ensureCode(session.userId, digest, purpose, options);
  }
  const version = purpose === 'replace'
    ? await FaceModel.replaceFace(session.userId, digest, template, expectedVersion)
    : await FaceModel.useCode(session.userId, digest, purpose, template);
  if (!version) throw AppError.forbidden('Invalid or used admin code for this action.');
  return version;
}

async function issueCode(user, purpose, lifetimeMs = 24 * 60 * 60_000) {
  if (!['enroll', 'replace', 'login', 'delete'].includes(purpose)) {
    throw AppError.badRequest('Invalid admin code purpose.');
  }
  if (user?.role !== 'admin') throw AppError.forbidden('Administrator account is required.');
  const numeric = purpose === 'enroll' || purpose === 'replace';
  const options = { expires_at: new Date(Date.now() + lifetimeMs).toISOString() };
  if (numeric || purpose === 'delete') {
    const factor = await FaceModel.getFactor(user.id);
    if (purpose === 'enroll' && factor?.enrolled_at) {
      throw AppError.conflict('This administrator already has an enrolled face. Use a replacement code.');
    }
    if (purpose !== 'enroll' && !factor?.enrolled_at) {
      throw AppError.conflict('No enrolled face found. Enroll a face first.');
    }
    if (purpose === 'replace') options.factor_version = factor.version;
  }
  const code = String(randomInt(10_000_000_000)).padStart(10, '0');
  await FaceModel.addCode(user.id, codeDigest(code, user.id, purpose), purpose, options);
  return { code, purpose, expiresAt: options.expires_at };
}

async function getStatus(userId) {
  const factor = await FaceModel.getFactor(userId);
  return {
    enrolled: Boolean(factor?.enrolled_at),
    enrolledAt: factor?.enrolled_at || null,
  };
}

async function verifyCode(token, purpose, code) {
  if (!['enroll', 'replace'].includes(purpose)) {
    throw AppError.badRequest('Invalid code verification purpose.');
  }
  return withSession(token, async (session, _user, _consume, assertActive) => {
    const factor = await FaceModel.getFactor(session.userId);
    if (purpose === 'enroll' && factor?.enrolled_at) throw AppError.conflict('A face is already registered.');
    if (purpose === 'replace' && !factor?.enrolled_at) throw AppError.conflict('Register your face or use a recovery code.');
    if (++session.codeAttempts > 5) throw AppError.tooManyRequests('Too many code attempts. Sign in again.');
    const digest = codeDigest(code, session.userId, purpose);
    const valid = matchesConfiguredCode(code) || await FaceModel.hasValidCode(session.userId, digest, purpose, factor?.version);
    assertActive();
    if (!valid) {
      throw AppError.forbidden(
        purpose === 'replace'
          ? 'Invalid or expired replacement code. Generate a new 10-digit code from Admin Dashboard → Face Security.'
          : 'Invalid or used enrollment code.'
      );
    }
    return { verified: true };
  });
}

async function begin(token, purpose, consent, code) {
  if (!['enroll', 'verify', 'replace'].includes(purpose)) throw AppError.badRequest('Invalid face challenge purpose.');
  if (purpose !== 'verify' && consent !== true) throw AppError.badRequest('Biometric consent is required.');
  return withSession(token, async (session, _user, _consume, assertActive) => {
    const factor = await FaceModel.getFactor(session.userId);
    if (purpose === 'enroll' && factor?.enrolled_at) throw AppError.conflict('A face is already registered.');
    if (purpose !== 'enroll' && !factor?.enrolled_at) throw AppError.conflict('Register your face or use a recovery code.');
    if (purpose !== 'verify' && code !== undefined) {
      if (++session.codeAttempts > 5) throw AppError.tooManyRequests('Too many code attempts. Sign in again.');
      const digest = codeDigest(code, session.userId, purpose);
      const valid = matchesConfiguredCode(code) || await FaceModel.hasValidCode(session.userId, digest, purpose, factor?.version);
      assertActive();
      if (!valid) {
        throw AppError.forbidden(
          purpose === 'replace'
            ? 'Invalid or expired replacement code. Generate a new 10-digit replacement code from Admin Dashboard → Face Security or CLI.'
            : 'Invalid or used admin code for this action.'
        );
      }
    }
    templateKey();
    await worker.startWorker();
    assertActive();
    const turns = randomInt(2) === 0 ? ['left', 'right'] : ['right', 'left'];
    const steps = purpose === 'verify' ? ['center'] : ['center', ...turns];
    const id = randomUUID();
    session.challenge = {
      id, purpose, version: factor?.version, expires: Math.min(Date.now() + challengeMs, session.expires),
      steps, captures: [], issuedAt: Date.now(),
    };
    return {
      challengeId: id,
      direction: 'center',
      completed: false,
      step: 0,
      totalSteps: steps.length,
    };
  });
}

function parseFrame(faceImage) {
  const prefix = 'data:image/jpeg;base64,';
  if (typeof faceImage !== 'string' || faceImage.length > 273_092 || !faceImage.startsWith(prefix)) {
    throw AppError.badRequest('Capture a valid JPEG from the camera.');
  }
  const jpeg = faceImage.slice(prefix.length);
  if (jpeg.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(jpeg)) {
    throw AppError.badRequest('Capture a valid JPEG from the camera.');
  }
  return jpeg;
}

const posePrompts = {
  center: 'Look straight at the camera.',
  left: 'Turn your head slightly to your left.',
  right: 'Turn your head slightly to your right.',
};

function recordStrictFailure(session) {
  if (++session.strictFailures > strictFailureLimit) {
    throw AppError.tooManyRequests('Too many failed face checks. Sign in again.');
  }
}

async function addFrame(token, challengeId, faceImage) {
  const jpeg = parseFrame(faceImage);
  return withSession(token, async (session, _user, _consume, assertActive) => {
    const challenge = challengeFor(session, challengeId);
    const index = challenge.captures.length;
    const direction = challenge.steps[index];
    if (!direction) throw AppError.conflict('Face capture is already complete.');
    if (Date.now() - challenge.issuedAt < minHoldMs) {
      throw AppError.badRequest('Hold the requested pose briefly before capturing.');
    }
    if (++session.frames > frameLimit) throw AppError.tooManyRequests('Too many face captures. Sign in again.');

    const digest = createHash('sha256').update(Buffer.from(jpeg, 'base64')).digest('hex');
    prune(recentFrames);
    const frameKey = session.userId + ':jpeg:' + digest;
    if (recentFrames.has(frameKey)) {
      recordStrictFailure(session);
      throw AppError.conflict('A previous capture was replayed. Take a new photo.');
    }
    if (recentFrames.size > 2046) throw AppError.tooManyRequests('Face verification is busy. Try again later.');
    let result;
    try {
      result = await worker.inspect(jpeg);
    } catch (error) {
      if (error?.data?.code === 'liveness') recordStrictFailure(session);
      throw error;
    }
    assertActive();
    challengeFor(session, challengeId);
    if (typeof result.digest !== 'string' || !/^[0-9a-f]{64}$/.test(result.digest)) {
      throw new AppError('Face verification server unavailable. Use a recovery code.', 503);
    }
    const pixelKey = session.userId + ':pixels:' + result.digest;
    if (recentFrames.has(pixelKey)) {
      recordStrictFailure(session);
      throw AppError.conflict('A previous capture was replayed. Take a new photo.');
    }
    const replayRecord = { expires: Date.now() + replayMs };
    recentFrames.set(frameKey, replayRecord);
    recentFrames.set(pixelKey, replayRecord);
    const center = challenge.captures[0];
    const yaw = result.yaw;
    const centered = direction === 'center' && Math.abs(yaw) <= 0.25;
    const turnDelta = center ? (direction === 'left' ? yaw - center.yaw : center.yaw - yaw) : 0;
    const turning = center && Math.abs(yaw) <= 0.70 && turnDelta >= 0.08;
    if (!Number.isFinite(yaw) || (!centered && !turning)) {
      if (center && direction !== 'center' && turnDelta <= -0.05) {
        const opposite = direction === 'left'
          ? 'You turned right — turn slightly to your left.'
          : 'You turned left — turn slightly to your right.';
        throw new AppError(opposite, 422, { code: 'pose' });
      }
      throw new AppError(posePrompts[direction], 422, { code: 'pose' });
    }
    if (center && !matches(center.embedding, result.embedding)) {
      recordStrictFailure(session);
      throw new AppError('The face changed during the challenge. Start a new capture.', 422, { code: 'face_mismatch' });
    }
    challenge.captures.push(result);
    challenge.issuedAt = Date.now();
    const next = challenge.steps[index + 1];
    return {
      challengeId,
      direction: next ?? null,
      completed: !next,
      step: challenge.captures.length,
      totalSteps: challenge.steps.length,
    };
  });
}

async function enroll(token, id, consent, code) {
  if (consent !== true) throw AppError.badRequest('Biometric consent is required.');
  return withSession(token, async (session, user, consume, assertActive) => {
    const challenge = challengeFor(session, id);
    if (challenge.purpose === 'verify' || challenge.captures.length !== 3) {
      throw AppError.badRequest('Complete your enrollment captures first.');
    }
    const template = encrypt(user.id, challenge.captures[0].embedding);
    const version = await redeem(session, code, challenge.purpose, template, challenge.version);
    assertActive();
    consume();
    return { user, version, method: 'face' };
  });
}

async function verify(token, id) {
  return withSession(token, async (session, user, consume, assertActive) => {
    const challenge = challengeFor(session, id);
    if (challenge.purpose !== 'verify' || challenge.captures.length !== challenge.steps.length) {
      throw AppError.badRequest('Complete the face challenge first.');
    }
    session.challenge = undefined;
    const factor = await FaceModel.getFactor(user.id, true);
    assertActive();
    if (challenge.expires <= Date.now()) throw AppError.badRequest('Face challenge expired. Start a new capture.');
    if (!factor?.template || factor.version !== challenge.version) {
      throw AppError.conflict('Face enrollment changed. Sign in again.');
    }
    const enrolled = decrypt(user.id, factor.template);
    if (!challenge.captures.every(({ embedding }) => matches(enrolled, embedding))) {
      throw new AppError('Face does not match the enrolled administrator.', 422, { code: 'face_mismatch' });
    }
    consume();
    return { user, version: factor.version, method: 'face' };
  });
}

function emailRecoveryCode(token) {
  return withSession(token, async (_session, user, _consume, assertActive) => {
    if (user.email?.toLowerCase() !== env.adminEmail.toLowerCase() ||
        !env.adminRecoveryEmail || !env.resendApiKey) {
      throw new AppError('Email recovery is unavailable. Use your camera or an existing recovery code.', 503);
    }

    const now = Date.now();
    if (recoveryEmailRequests.get(user.id)?.expires > now) {
      throw AppError.tooManyRequests('Wait one minute before requesting another email.');
    }
    recoveryEmailRequests.set(user.id, { expires: now + recoveryEmailCooldownMs });

    const { code } = await issueCode(user, 'login', recoveryEmailLifetimeMs);
    try {
      assertActive();
      await RecoveryEmail.send(code);
    } catch (error) {
      await FaceModel.removeCode(user.id, codeDigest(code, user.id, 'login'), 'login');
      throw error;
    }
    return { sent: true };
  });
}

function recover(token, code) {
  return withSession(token, async (session, user, consume, assertActive) => {
    const version = await redeem(session, code, 'login');
    assertActive();
    consume();
    return { user, version, method: 'recovery' };
  });
}

function deleteEnrollment(token, code) {
  return withSession(token, async (session) => {
    await redeem(session, code, 'delete');
    // Remove outstanding in-process frames and pending tokens for this administrator.
    for (const [id, pending] of sessions) {
      if (pending.userId === session.userId) sessions.delete(id);
    }
    for (const key of recentFrames.keys()) {
      if (key.startsWith(session.userId + ':')) recentFrames.delete(key);
    }
  });
}

module.exports = { issueSession, issueCode, getStatus, verifyCode, begin, addFrame, enroll, verify, recover, emailRecoveryCode, deleteEnrollment, codeDigest };
