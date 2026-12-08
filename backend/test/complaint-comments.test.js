const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomBytes } = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_ANON_KEY = 'test-publishable-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
process.env.JWT_SECRET = randomBytes(32).toString('base64');

const { validationResult } = require('express-validator');
const { supabaseAdmin } = require('../src/config/supabase');
const ComplaintCommentModel = require('../src/models/complaintComment.model');
const ComplaintController = require('../src/controllers/complaint.controller');
const ComplaintModel = require('../src/models/complaint.model');
const { commentRules } = require('../src/validators/complaint.validator');
const complaintRoutes = require('../src/routes/complaint.routes');

test('ComplaintCommentModel falls back seamlessly to audit_logs if complaint_comments table is missing', async (t) => {
  const auditRows = [];
  const complaintId = '11111111-1111-4111-8111-111111111111';

  t.mock.method(supabaseAdmin, 'from', (table) => {
    if (table === 'complaint_comments') {
      const missingErr = { code: 'PGRST205', message: "Could not find the table 'public.complaint_comments' in the schema cache" };
      const errChain = {
        select: () => errChain,
        insert: () => errChain,
        eq: () => errChain,
        in: async () => ({ data: null, error: missingErr }),
        order: async () => ({ data: null, error: missingErr }),
        single: async () => ({ data: null, error: missingErr }),
      };
      return errChain;
    }

    if (table === 'audit_logs') {
      let pendingInsert = null;
      let eqComplaintId = null;
      let eqAction = null;
      let inIds = null;
      const okChain = {
        insert: (payload) => {
          pendingInsert = payload;
          return okChain;
        },
        select: () => okChain,
        eq: (col, val) => {
          if (col === 'complaint_id') eqComplaintId = val;
          if (col === 'action') eqAction = val;
          if (inIds !== null) {
            return Promise.resolve({
              data: auditRows.filter((r) => inIds.includes(r.complaint_id) && (!eqAction || r.action === eqAction)),
              error: null,
            });
          }
          return okChain;
        },
        in: (_col, ids) => {
          inIds = ids;
          return okChain;
        },
        order: async () => ({
          data: auditRows.filter((r) => r.complaint_id === eqComplaintId),
          error: null,
        }),
        single: async () => {
          const row = {
            id: `comment-${auditRows.length + 1}`,
            created_at: new Date().toISOString(),
            ...pendingInsert,
          };
          auditRows.push(row);
          return { data: row, error: null };
        },
      };
      return okChain;
    }

    throw new Error(`Unexpected table ${table}`);
  });

  const created = await ComplaintCommentModel.create({
    complaint_id: complaintId,
    user_id: '22222222-2222-4222-8222-222222222222',
    author_name: 'Asha Citizen',
    author_role: 'citizen',
    content: 'Water has been leaking here since yesterday.',
  });

  assert.equal(created.author_name, 'Asha Citizen');
  assert.equal(created.content, 'Water has been leaking here since yesterday.');

  const list = await ComplaintCommentModel.listByComplaintId(complaintId);
  assert.equal(list.length, 1);
  assert.equal(list[0].content, 'Water has been leaking here since yesterday.');

  const counts = await ComplaintCommentModel.countByComplaintIds([complaintId]);
  assert.equal(counts[complaintId], 1);
});

test('complaint comment routes enforce public read + login-required post + content validation', async (t) => {
  const layerGet = complaintRoutes.stack.find((l) => l.route?.path === '/:id/comments' && l.route.methods.get);
  const layerPost = complaintRoutes.stack.find((l) => l.route?.path === '/:id/comments' && l.route.methods.post);

  assert.ok(layerGet, 'GET /:id/comments route exists');
  assert.ok(layerPost, 'POST /:id/comments route exists');

  const getMiddlewareNames = layerGet.route.stack.map((s) => s.name);
  const postMiddlewareNames = layerPost.route.stack.map((s) => s.name);
  assert.equal(getMiddlewareNames.includes('authenticate'), false, 'Reading comments does not require login');
  assert.equal(postMiddlewareNames.includes('authenticate'), true, 'Posting comments requires login');

  // Empty comment fails validation
  const reqBad = {
    params: { id: '11111111-1111-4111-8111-111111111111' },
    body: { content: '   ' },
  };
  for (const rule of commentRules) {
    await rule.run(reqBad);
  }
  assert.equal(validationResult(reqBad).isEmpty(), false);

  // Controller returns comments publicly
  t.mock.method(ComplaintModel, 'findById', async (id) => ({ id, status: 'verified' }));
  t.mock.method(ComplaintCommentModel, 'listByComplaintId', async () => [
    { id: 'c1', complaint_id: '11111111-1111-4111-8111-111111111111', author_name: 'Ravi', author_role: 'citizen', content: 'Same issue in Block B', created_at: new Date().toISOString() },
  ]);

  let sentStatus = 200;
  let sentBody = null;
  const res = {
    status(code) { sentStatus = code; return this; },
    json(body) { sentBody = body; return this; },
  };
  await ComplaintController.listComments(
    { params: { id: '11111111-1111-4111-8111-111111111111' } },
    res,
    (err) => { throw err; }
  );
  assert.equal(sentStatus, 200);
  assert.equal(sentBody.data.length, 1);
  assert.equal(sentBody.data[0].author_name, 'Ravi');
});

test('comment endpoints hide complaints outside the public feed', async (t) => {
  const complaintId = '11111111-1111-4111-8111-111111111111';
  let complaint = null;
  t.mock.method(ComplaintModel, 'findById', async () => complaint);
  const list = t.mock.method(ComplaintCommentModel, 'listByComplaintId', async () => []);
  const create = t.mock.method(ComplaintCommentModel, 'create', async () => ({}));

  const req = {
    params: { id: complaintId },
    body: { content: 'Comment on a report' },
    user: { id: '22222222-2222-4222-8222-222222222222' },
  };
  const res = { status() { return this; }, json() {} };
  const next = (err) => { throw err; };

  for (const hidden of [
    { id: complaintId, status: 'pending_review' },
    { id: complaintId, status: 'verified', ai_summary: '{"decision":"rejected"}' },
  ]) {
    complaint = hidden;
    await assert.rejects(ComplaintController.listComments(req, res, next), { statusCode: 404 });
    await assert.rejects(ComplaintController.addComment(req, res, next), { statusCode: 404 });
  }
  assert.equal(list.mock.callCount(), 0);
  assert.equal(create.mock.callCount(), 0);
});
