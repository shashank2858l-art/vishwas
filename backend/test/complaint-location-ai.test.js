const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomBytes } = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_ANON_KEY = 'test-publishable-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
process.env.JWT_SECRET = randomBytes(32).toString('base64');

const { validationResult } = require('express-validator');
const AIService = require('../src/services/ai.service');
const { createComplaintRules } = require('../src/validators/complaint.validator');

test('AI rejects complaints without location and marks them as spam', async () => {
  const missingCases = [undefined, '', '   ', 'na', 'none', 'idk', 'test', 'xyz', 'aaaaa', 'x'];

  for (const loc of missingCases) {
    const res = await AIService.moderateComplaint(
      'Water pipeline has been leaking on our main street for 4 days causing flooding and sewage mix.',
      'water',
      loc
    );
    assert.equal(res.publish_decision, 'rejected', `Expected rejection for location=${String(loc)}`);
    assert.equal(res.is_spam, true, `Expected is_spam=true for location=${String(loc)}`);
    assert.ok(res.spam_score >= 90, `Expected high spam_score for location=${String(loc)}`);
    assert.ok(res.authenticity_score <= 15, `Expected low authenticity_score for location=${String(loc)}`);
    assert.match(res.rejection_reason || '', /location/i);
  }
});

test('AI accepts valid civic complaints that include an authentic location', async () => {
  const validLocations = [
    'MG Road near Ward 14 Bus Stop, Bengaluru',
    'GPS: 15.32313, 75.12452',
    'Sector 5 Colony Main Road',
  ];

  for (const loc of validLocations) {
    const res = await AIService.moderateComplaint(
      'Severe drinking water contamination and broken pipeline near Ward 14 main street affecting 50 residents since 3 days. Please help urgently.',
      'water',
      loc
    );
    assert.notEqual(res.publish_decision, 'rejected', `Expected valid complaint accepted for location=${loc}`);
    assert.equal(res.is_spam, false);
  }
});

test('createComplaintRules lets missing/empty location reach AI spam moderation instead of 400', async () => {
  const runRules = async (body) => {
    const req = { body, params: {}, query: {} };
    for (const rule of createComplaintRules) {
      await rule.run(req);
    }
    return validationResult(req);
  };

  const emptyLocResult = await runRules({
    title: 'Broken water pipe',
    raw_text: 'There is a broken water pipe flooding the road.',
    category: 'water',
    location: '',
  });
  assert.equal(emptyLocResult.isEmpty(), true);

  const missingLocResult = await runRules({
    title: 'Broken water pipe',
    raw_text: 'There is a broken water pipe flooding the road.',
    category: 'water',
  });
  assert.equal(missingLocResult.isEmpty(), true);
});
