const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createHmac, randomBytes } = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_ANON_KEY = 'test-publishable-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
process.env.JWT_SECRET = randomBytes(32).toString('base64');
process.env.RAZORPAY_KEY_ID = 'rzp_live_unit_key';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_unit_secret_123456';

const env = require('../src/config/env');
const RazorpayService = require('../src/services/razorpay.service');
const FundraiserModel = require('../src/models/fundraiser.model');
const DonationModel = require('../src/models/donation.model');
const AuditLogModel = require('../src/models/auditLog.model');
const FundraiserService = require('../src/services/fundraiser.service');

const donorUser = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Riya Donor',
  email: 'riya@example.com',
  role: 'citizen',
};

const adminUser = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Platform Admin',
  email: 'admin@vishwas.com',
  role: 'admin',
};

function signRazorpay(orderId, paymentId, secret = env.razorpayKeySecret) {
  return createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

test('RazorpayService verifies valid HMAC signature and rejects tampered ones', () => {
  const orderId = 'order_Test123';
  const paymentId = 'pay_Test456';
  const validSig = signRazorpay(orderId, paymentId);

  assert.equal(RazorpayService.verifyCheckoutSignature({ orderId, paymentId, signature: validSig }), true);
  assert.equal(RazorpayService.verifyCheckoutSignature({ orderId, paymentId, signature: '0'.repeat(64) }), false);
  assert.equal(RazorpayService.verifyCheckoutSignature({ orderId, paymentId: 'pay_Other', signature: validSig }), false);
});

test('Fundraiser creation requires admin approval before becoming active, and accepts Rs 1 Razorpay donations without duplicates', async (t) => {
  const fundraisers = new Map();
  const donations = [];
  const audits = [];

  t.mock.method(AuditLogModel, 'create', async (entry) => {
    audits.push(entry);
    return entry;
  });
  t.mock.method(FundraiserModel, 'create', async (payload) => {
    const row = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      created_at: new Date().toISOString(),
      ...payload,
    };
    fundraisers.set(row.id, row);
    return row;
  });
  t.mock.method(FundraiserModel, 'findById', async (id) => fundraisers.get(id) || null);
  t.mock.method(FundraiserModel, 'update', async (id, updates) => {
    const existing = fundraisers.get(id);
    if (!existing) return null;
    const updated = { ...existing, ...updates };
    fundraisers.set(id, updated);
    return updated;
  });
  t.mock.method(DonationModel, 'findByRazorpayPaymentId', async (paymentId) => {
    return donations.find((d) => d.razorpay_payment_id === paymentId) || null;
  });
  t.mock.method(DonationModel, 'create', async (payload) => {
    if (donations.some((d) => d.razorpay_payment_id === payload.razorpay_payment_id)) {
      const dupErr = new Error('duplicate key value violates unique constraint');
      dupErr.code = '23505';
      throw dupErr;
    }
    const row = {
      id: `dddddddd-dddd-4ddd-8ddd-${String(donations.length + 1).padStart(12, '0')}`,
      created_at: new Date().toISOString(),
      ...payload,
    };
    donations.push(row);
    const campaign = fundraisers.get(row.fundraiser_id);
    const raised = campaign.raised_amount + row.amount;
    fundraisers.set(campaign.id, {
      ...campaign,
      raised_amount: raised,
      donor_count: campaign.donor_count + 1,
      status: raised >= campaign.goal_amount ? 'goal_reached' : campaign.status,
    });
    return row;
  });
  t.mock.method(DonationModel, 'findByDonorId', async (donorId) => {
    return donations.filter((d) => d.donor_id === donorId);
  });

  // 1. User requests funding without UPI ID -> starts pending_approval
  const created = await FundraiserService.create({
    title: 'Flood Relief Kit Drive',
    description: 'Emergency food and water kits for 10 families.',
    category: 'community',
    goal_amount: 100,
    creator_name: donorUser.name,
    creator_email: donorUser.email,
  }, donorUser.id);

  assert.equal(created.status, 'pending_approval');

  // 2. Pending campaign cannot accept Razorpay orders yet
  await assert.rejects(
    FundraiserService.createRazorpayOrder(created.id, { amount: 1 }, donorUser),
    { statusCode: 400 }
  );

  // 3. Admin approves campaign
  const approved = await FundraiserService.adminReview(created.id, 'approved', null, adminUser.id);
  assert.equal(approved.status, 'active');

  // 4. Rejects donation below Rs 1
  await assert.rejects(
    FundraiserService.createRazorpayOrder(created.id, { amount: 0 }, donorUser),
    { statusCode: 400 }
  );

  // 5. Creates Razorpay order for Rs 1 (100 paise)
  t.mock.method(RazorpayService, 'createOrder', async ({ amountPaise, receipt, notes }) => ({
    id: 'order_Rs1Test001',
    amount: amountPaise,
    currency: 'INR',
    receipt,
    notes,
  }));

  t.mock.method(RazorpayService, 'fetchOrder', async id => ({
    id, amount: id === 'order_Rs1Test001' ? 100 : 9900, currency: 'INR',
    notes: { fundraiser_id: created.id, donor_id: donorUser.id },
  }));

  const order = await FundraiserService.createRazorpayOrder(created.id, {
    amount: 1,
    donor_name: donorUser.name,
  }, donorUser);

  assert.equal(order.order_id, 'order_Rs1Test001');
  assert.equal(order.amount, 100);
  assert.equal(order.amount_rupees, 1);
  assert.equal(order.key_id, env.razorpayKeyId);

  // 6. Rejects tampered signature
  await assert.rejects(
    FundraiserService.verifyRazorpayPayment(created.id, {
      razorpay_order_id: 'order_Rs1Test001',
      razorpay_payment_id: 'pay_Rs1Test001',
      razorpay_signature: 'bad_signature',
    }, donorUser),
    { statusCode: 400 }
  );

  // 7. Verifies Rs 1 Razorpay payment using authoritative payment fetch
  t.mock.method(RazorpayService, 'fetchPayment', async (paymentId) => ({
    id: paymentId,
    order_id: 'order_Rs1Test001',
    amount: 100,
    currency: 'INR',
    status: 'captured',
    notes: { fundraiser_id: created.id },
  }));

  const sig1 = signRazorpay('order_Rs1Test001', 'pay_Rs1Test001');
  const verified1 = await FundraiserService.verifyRazorpayPayment(created.id, {
    razorpay_order_id: 'order_Rs1Test001',
    razorpay_payment_id: 'pay_Rs1Test001',
    razorpay_signature: sig1,
    donor_name: donorUser.name,
  }, donorUser);

  assert.equal(verified1.duplicate, false);
  assert.equal(verified1.donation.amount, 1);
  assert.equal(verified1.donation.payment_status, 'verified');
  assert.equal(verified1.new_total, 1);

  // 8. Replay same payment_id -> idempotent, NO duplicate increment
  const replay = await FundraiserService.verifyRazorpayPayment(created.id, {
    razorpay_order_id: 'order_Rs1Test001',
    razorpay_payment_id: 'pay_Rs1Test001',
    razorpay_signature: sig1,
    donor_name: donorUser.name,
  }, donorUser);

  assert.equal(replay.duplicate, true);
  assert.equal(fundraisers.get(created.id).raised_amount, 1);
  assert.equal(fundraisers.get(created.id).donor_count, 1);
  assert.equal(donations.length, 1);

  // 9. Admin cannot mark collected before goal is reached
  await assert.rejects(
    FundraiserService.adminMarkCollected(created.id, 'Early attempt', adminUser.id),
    { statusCode: 400 }
  );

  // 10. Remaining Rs 99 verified payment reaches goal (100) -> status goal_reached
  t.mock.method(RazorpayService, 'fetchPayment', async (paymentId) => ({
    id: paymentId,
    order_id: 'order_Rs99Test002',
    amount: 9900,
    currency: 'INR',
    status: 'captured',
    notes: { fundraiser_id: created.id },
  }));

  const sig2 = signRazorpay('order_Rs99Test002', 'pay_Rs99Test002');
  const verified2 = await FundraiserService.verifyRazorpayPayment(created.id, {
    razorpay_order_id: 'order_Rs99Test002',
    razorpay_payment_id: 'pay_Rs99Test002',
    razorpay_signature: sig2,
    donor_name: donorUser.name,
  }, donorUser);

  assert.equal(verified2.new_total, 100);
  assert.equal(fundraisers.get(created.id).status, 'goal_reached');

  // 11. Donor history reflects exact Rs 100 across 2 verified donations
  const history = await FundraiserService.listMyDonations(donorUser.id);
  assert.equal(history.total_donated, 100);
  assert.equal(history.total_count, 2);

  // 12. Admin ticks collected once goal is reached
  const collected = await FundraiserService.adminMarkCollected(created.id, 'Settled via Razorpay', adminUser.id);
  assert.equal(collected.status, 'collected');
  assert.equal(collected.collected_by, adminUser.id);
});

test('Public list excludes pending_approval and rejected; legacy donate disabled; concurrent duplicate handled safely', async (t) => {
  let lastFilters = null;
  t.mock.method(FundraiserModel, 'list', async (filters) => {
    lastFilters = filters;
    return { data: [], count: 0 };
  });

  await FundraiserService.list({}, 1, 20);
  assert.deepEqual(lastFilters.statuses, ['active', 'goal_reached', 'collected', 'completed']);

  await assert.rejects(FundraiserService.donate(), { statusCode: 410 });

  // Concurrent unique violation (23505) returns duplicate without incrementing raised_amount
  const activeCampaign = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    title: 'Concurrent Test',
    goal_amount: 500,
    raised_amount: 10,
    donor_count: 1,
    status: 'active',
  };
  let updateCalled = false;
  t.mock.method(FundraiserModel, 'findById', async () => activeCampaign);
  t.mock.method(FundraiserModel, 'update', async () => {
    updateCalled = true;
    return activeCampaign;
  });

  const existingRow = {
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    fundraiser_id: activeCampaign.id,
    amount: 5,
    razorpay_payment_id: 'pay_Race001',
    razorpay_order_id: 'order_Race001',
    donor_id: donorUser.id,
    payment_status: 'verified',
  };
  let lookupCount = 0;
  t.mock.method(DonationModel, 'findByRazorpayPaymentId', async () => {
    lookupCount += 1;
    return lookupCount === 1 ? null : existingRow;
  });
  t.mock.method(DonationModel, 'create', async () => {
    const err = new Error('duplicate key');
    err.code = '23505';
    throw err;
  });
  t.mock.method(RazorpayService, 'fetchPayment', async () => ({
    id: 'pay_Race001',
    order_id: 'order_Race001',
    amount: 500,
    currency: 'INR',
    status: 'captured',
    notes: { fundraiser_id: activeCampaign.id },
  }));

  t.mock.method(RazorpayService, 'fetchOrder', async id => ({
    id, amount: 500, currency: 'INR', notes: { fundraiser_id: activeCampaign.id, donor_id: donorUser.id },
  }));

  const sig = signRazorpay('order_Race001', 'pay_Race001');
  const res = await FundraiserService.verifyRazorpayPayment(activeCampaign.id, {
    razorpay_order_id: 'order_Race001',
    razorpay_payment_id: 'pay_Race001',
    razorpay_signature: sig,
  }, donorUser);

  assert.equal(res.duplicate, true);
  assert.equal(res.donation.id, existingRow.id);
  assert.equal(updateCalled, false);
});



test('rejects a signed payment when the gateway order belongs to another campaign', async (t) => {
  const id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  t.mock.method(FundraiserModel, 'findById', async () => ({ id, status: 'active' }));
  t.mock.method(DonationModel, 'findByRazorpayPaymentId', async () => null);
  t.mock.method(RazorpayService, 'fetchPayment', async () => ({
    id: 'pay_WrongCampaign', order_id: 'order_WrongCampaign', amount: 100, currency: 'INR', status: 'captured',
  }));
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    id: 'order_WrongCampaign', amount: 100, currency: 'INR',
    notes: { fundraiser_id: 'another-campaign', donor_id: donorUser.id },
  })));
  const insert = t.mock.method(DonationModel, 'create', async () => { throw new Error('Unexpected insert'); });
  await assert.rejects(FundraiserService.verifyRazorpayPayment(id, {
    razorpay_order_id: 'order_WrongCampaign',
    razorpay_payment_id: 'pay_WrongCampaign',
    razorpay_signature: signRazorpay('order_WrongCampaign', 'pay_WrongCampaign'),
  }, donorUser), { statusCode: 400 });
  assert.equal(insert.mock.callCount(), 0);
});

test('manual recovery records only captured payments for the original checkout', async (t) => {
  const fundraiser = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', title: 'Test campaign', status: 'active', raised_amount: 0 };
  const order = {
    id: 'order_Manual123', amount: 100, currency: 'INR',
    notes: { fundraiser_id: fundraiser.id, donor_id: donorUser.id, donor_name: donorUser.name },
  };
  t.mock.method(FundraiserModel, 'findById', async () => fundraiser);
  t.mock.method(RazorpayService, 'createOrder', async () => order);
  t.mock.method(RazorpayService, 'fetchOrder', async () => order);
  let payments = [];
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, 'https://api.razorpay.com/v1/orders/order_Manual123/payments');
    return new Response(JSON.stringify({ items: payments }));
  });
  let saved = null;
  t.mock.method(DonationModel, 'findByRazorpayPaymentId', async () => saved);
  const insert = t.mock.method(DonationModel, 'create', async data => {
    saved = { id: 'donation-id', ...data };
    return saved;
  });
  t.mock.method(AuditLogModel, 'create', async () => {});
  const checkout = await FundraiserService.createRazorpayOrder(fundraiser.id, { amount: 1 }, donorUser);
  assert.ok(checkout.recovery_token);
  await assert.rejects(FundraiserService.recoverRazorpayPayment(fundraiser.id, checkout.recovery_token, null), { statusCode: 403 });
  await assert.rejects(FundraiserService.recoverRazorpayPayment(fundraiser.id, checkout.recovery_token, donorUser), { statusCode: 409 });
  payments = [{ id: 'pay_Manual123', order_id: order.id, amount: 100, currency: 'INR', status: 'authorized' }];
  await assert.rejects(FundraiserService.recoverRazorpayPayment(fundraiser.id, checkout.recovery_token, donorUser), { statusCode: 409 });
  assert.equal(insert.mock.callCount(), 0);
  payments[0].status = 'captured';
  const result = await FundraiserService.recoverRazorpayPayment(fundraiser.id, checkout.recovery_token, donorUser);
  assert.equal(result.donation.razorpay_payment_id, 'pay_Manual123');
  const replay = await FundraiserService.recoverRazorpayPayment(fundraiser.id, checkout.recovery_token, donorUser);
  assert.equal(replay.duplicate, true);
  assert.equal(insert.mock.callCount(), 1);
});

test('manual test checkout stores an idempotent demo receipt and excludes it from live totals', async (t) => {
  const campaign = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', status: 'active' };
  const input = { request_id: '77777777-7777-4777-8777-777777777777', amount: 1 };
  t.mock.method(FundraiserModel, 'findById', async () => campaign);
  let receipt = null;
  t.mock.method(DonationModel, 'findById', async () => receipt);
  const insert = t.mock.method(DonationModel, 'create', async (row) => {
    receipt = { ...row, created_at: new Date().toISOString() };
    return receipt;
  });
  await assert.rejects(async () => FundraiserService.completeTestPayment(campaign.id, input, donorUser), { statusCode: 403 });
  const previousKey = env.razorpayKeyId;
  env.razorpayKeyId = 'rzp_test_unit_key';
  t.after(() => { env.razorpayKeyId = previousKey; });
  const first = await FundraiserService.completeTestPayment(campaign.id, input, donorUser);
  const retry = await FundraiserService.completeTestPayment(campaign.id, input, donorUser);
  assert.deepEqual(first, retry);
  assert.equal(insert.mock.callCount(), 1);
  assert.equal(receipt.payment_status, 'test_verified');
  assert.equal(receipt.razorpay_payment_id, undefined);
  assert.equal(first.amount, 1);
  await assert.rejects(FundraiserService.completeTestPayment(campaign.id, input, adminUser), { statusCode: 409 });
  t.mock.method(DonationModel, 'findByDonorId', async () => [receipt]);
  const history = await FundraiserService.listMyDonations(donorUser.id);
  assert.equal(history.total_donated, 0);
  assert.equal(history.total_count, 0);
  assert.equal(history.donations.length, 1);
});

test('test receipts add demo campaign progress without changing real fundraiser fields', async (t) => {
  const campaign = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', raised_amount: 10, donor_count: 1 };
  t.mock.method(FundraiserModel, 'list', async () => ({ data: [campaign], count: 1 }));
  const originalKey = env.razorpayKeyId;
  env.razorpayKeyId = 'rzp_test_unit_key';
  t.after(() => { env.razorpayKeyId = originalKey; });
  t.mock.method(DonationModel, 'getTestTotals', async ids => {
    assert.deepEqual(ids, [campaign.id]);
    return new Map([[campaign.id, { amount: 3, count: 2 }]]);
  });
  const { data } = await FundraiserService.list();
  assert.deepEqual(data[0], { ...campaign, demo_raised_amount: 3, demo_donor_count: 2 });
  env.razorpayKeyId = 'rzp_live_unit_key';
  assert.deepEqual((await FundraiserService.list()).data, [campaign]);
});

test('admin campaign progress matches public demo totals and test receipts stay out of the live ledger', async (t) => {
  const campaign = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', raised_amount: 0, donor_count: 0, status: 'active' };
  const demo = { id: 'demo-receipt', payment_status: 'test_verified' };
  const live = { id: 'live-payment', payment_status: 'verified' };
  const key = env.razorpayKeyId;
  env.razorpayKeyId = 'rzp_test_unit_key';
  t.after(() => { env.razorpayKeyId = key; });
  t.mock.method(FundraiserModel, 'list', async () => ({ data: [campaign], count: 1 }));
  t.mock.method(FundraiserModel, 'findById', async () => campaign);
  t.mock.method(DonationModel, 'getTestTotals', async () => new Map([[campaign.id, { amount: 503, count: 3 }]]));
  t.mock.method(DonationModel, 'listAllVerified', async (limit, mode) => {
    assert.equal(limit, 100);
    return mode === 'test' ? [demo] : [live];
  });
  const admin = await FundraiserService.adminList();
  assert.deepEqual(admin.data, (await FundraiserService.list()).data);
  assert.equal(admin.data[0].demo_raised_amount, 503);
  assert.equal(admin.data[0].raised_amount, 0);
  await assert.rejects(FundraiserService.adminMarkCollected(campaign.id, 'Demo only', adminUser.id), { statusCode: 400 });
  assert.deepEqual(await FundraiserService.adminListDonations(100, 'test'), [demo]);
  assert.deepEqual(await FundraiserService.adminListDonations(), [live]);
  env.razorpayKeyId = 'rzp_live_unit_key';
  assert.deepEqual(await FundraiserService.adminListDonations(100, 'test'), []);
});

test('admins can hide goal-complete fundraisers without losing receipts or collection status', async (t) => {
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  let campaign = { id, title: 'Demo fundraiser', status: 'active', goal_amount: 10, raised_amount: 0, hidden_from_public: false };
  t.mock.method(FundraiserModel, 'findById', async () => campaign);
  t.mock.method(FundraiserModel, 'update', async (_, changes) => (campaign = { ...campaign, ...changes }));
  t.mock.method(FundraiserModel, 'list', async filters => ({
    data: !filters.publicOnly || !campaign.hidden_from_public ? [campaign] : [],
    count: !filters.publicOnly || !campaign.hidden_from_public ? 1 : 0,
  }));
  t.mock.method(AuditLogModel, 'create', async () => {});
  t.mock.method(DonationModel, 'findById', async () => null);
  let amount = 9;
  t.mock.method(DonationModel, 'getTestTotals', async () => new Map([[id, { amount, count: 1 }]]));
  const oldKey = env.razorpayKeyId;
  env.razorpayKeyId = 'rzp_test_unit_key';
  t.after(() => { env.razorpayKeyId = oldKey; });
  await assert.rejects(async () => FundraiserService.setPublicVisibility(id, false, adminUser.id), { statusCode: 400 });
  amount = 10;
  const hidden = await FundraiserService.setPublicVisibility(id, false, adminUser.id);
  assert.equal(hidden.hidden_from_public, true);
  assert.equal(hidden.status, 'active');
  assert.equal(hidden.raised_amount, 0);
  assert.equal((await FundraiserService.list()).data.length, 0);
  assert.equal((await FundraiserService.adminList()).data.length, 1);
  await assert.rejects(FundraiserService.getById(id), { statusCode: 404 });
  await assert.rejects(FundraiserService.createRazorpayOrder(id, { amount: 1 }), { statusCode: 404 });
  await assert.rejects(FundraiserService.completeTestPayment(id, { amount: 1, request_id: '77777777-7777-4777-8777-777777777777' }), { statusCode: 404 });
  assert.equal((await FundraiserService.setPublicVisibility(id, true, adminUser.id)).hidden_from_public, false);
  assert.equal((await FundraiserService.list()).data.length, 1);
});
