/**
 * Fundraiser Service — Business logic for community support fundraisers and Razorpay charity payments.
 */

const jwt = require('jsonwebtoken');
const { createHmac } = require('node:crypto');
const FundraiserModel = require('../models/fundraiser.model');
const DonationModel = require('../models/donation.model');
const AuditLogModel = require('../models/auditLog.model');
const RazorpayService = require('./razorpay.service');
const env = require('../config/env');
const { FUNDRAISER_STATUS, AUDIT_ACTIONS } = require('../config/constants');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const PUBLIC_FUNDRAISER_STATUSES = [
  FUNDRAISER_STATUS.ACTIVE,
  FUNDRAISER_STATUS.GOAL_REACHED,
  FUNDRAISER_STATUS.COLLECTED,
  FUNDRAISER_STATUS.COMPLETED,
];

const recoveryAudience = 'vishwas-razorpay-order-recovery';
const recoverySigningKey = () => createHmac('sha256', env.jwtSecret).update(recoveryAudience).digest();

function validateRazorpayOrder(order, orderId, fundraiserId, user) {
  if (order.id !== orderId || order.notes?.fundraiser_id !== fundraiserId ||
      (order.notes?.donor_id || null) !== (user?.id ?? null) ||
      order.currency !== 'INR' || !Number.isSafeInteger(order.amount) ||
      order.amount < 100 || order.amount % 100 !== 0) {
    throw AppError.badRequest('Razorpay order does not match this donation');
  }
}

async function withDemoTotals(result) {
  if (!env.razorpayKeyId.startsWith('rzp_test_') || !result.data.length) return result;

  const totals = await DonationModel.getTestTotals(result.data.map(campaign => campaign.id));
  return {
    ...result,
    data: result.data.map(campaign => ({
      ...campaign,
      demo_raised_amount: totals.get(campaign.id)?.amount ?? 0,
      demo_donor_count: totals.get(campaign.id)?.count ?? 0,
    })),
  };
}

const FundraiserService = {
  /**
   * Create a new fundraiser request (starts in pending_approval until admin approves).
   */
  async create(data, userId) {
    const goalAmount = parseInt(data.goal_amount, 10);
    if (!goalAmount || goalAmount < 1) {
      throw AppError.badRequest('Goal amount must be at least ₹1');
    }

    const fundraiser = await FundraiserModel.create({
      title: String(data.title || '').trim(),
      description: String(data.description || '').trim(),
      category: data.category || 'other',
      goal_amount: goalAmount,
      raised_amount: 0,
      creator_id: userId || null,
      creator_name: data.creator_name || 'Anonymous',
      creator_email: data.creator_email || null,
      creator_phone: data.creator_phone || null,
      upi_id: null,
      status: FUNDRAISER_STATUS.PENDING_APPROVAL,
      donor_count: 0,
    });

    await AuditLogModel.create({
      action: AUDIT_ACTIONS.FUNDRAISER_CREATED,
      actor: userId || null,
      metadata: { fundraiser_id: fundraiser.id, title: fundraiser.title, goal_amount: goalAmount },
    });

    logger.info(`Fundraiser request created (pending approval): ${fundraiser.id} by ${data.creator_name}`);
    return fundraiser;
  },

  /**
   * Upload image to fundraiser.
   */
  async uploadImage(id, url, userId) {
    const fundraiser = await FundraiserModel.findById(id);
    if (!fundraiser) throw AppError.notFound('Fundraiser not found');

    if (fundraiser.creator_id && fundraiser.creator_id !== userId) {
      throw AppError.forbidden('You can only modify your own fundraisers');
    }

    const updated = await FundraiserModel.update(id, { image_url: url });
    logger.info(`Fundraiser image updated: ${id}`);
    return updated;
  },

  /**
   * List public fundraisers (only admin-approved campaigns unless explicit status passed).
   */
  async list(filters = {}, page = 1, limit = 20) {
    const queryFilters = { ...filters, publicOnly: true };
    if (!queryFilters.status || queryFilters.status === 'public') {
      delete queryFilters.status;
      queryFilters.statuses = PUBLIC_FUNDRAISER_STATUSES;
    } else if (queryFilters.status === 'active') {
      // Show active campaigns plus goal_reached/collected so completed targets remain visible
      delete queryFilters.status;
      queryFilters.statuses = [
        FUNDRAISER_STATUS.ACTIVE,
        FUNDRAISER_STATUS.GOAL_REACHED,
        FUNDRAISER_STATUS.COLLECTED,
      ];
    }
    return withDemoTotals(await FundraiserModel.list(queryFilters, page, limit));
  },

  /**
   * List all fundraisers created by a user (including pending/rejected).
   */
  async listMyRequests(userId) {
    if (!userId) throw AppError.unauthorized('Authentication required');
    const result = await FundraiserModel.list({ creator_id: userId }, 1, 100);
    return result.data || [];
  },

  /**
   * List verified donations made by a user + total donated summary.
   */
  async listMyDonations(userId) {
    if (!userId) throw AppError.unauthorized('Authentication required');
    const includeTest = env.razorpayKeyId.startsWith('rzp_test_');
    const donations = await DonationModel.findByDonorId(userId, includeTest);
    const verified = (donations || []).filter(d => d.payment_status === 'verified');
    const totalDonated = verified.reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
    return {
      total_donated: totalDonated,
      total_count: verified.length,
      donations: includeTest ? (donations || []) : verified,
    };
  },

  async completeTestPayment(fundraiserId, input, user = null) {
    if (!RazorpayService.isConfigured() || !env.razorpayKeyId.startsWith('rzp_test_')) {
      throw AppError.forbidden('Simulated checkout requires Razorpay test mode');
    }

    const amount = Number(input.amount);
    const donorId = user?.id ?? null;
    const receipt = (row) => {
      if (row.fundraiser_id !== fundraiserId || row.donor_id !== donorId ||
          row.payment_status !== 'test_verified' || row.razorpay_payment_id ||
          Number(row.amount) !== amount) {
        throw AppError.conflict('This checkout reference was already used');
      }
      return { id: row.id, amount: row.amount, currency: row.currency, completed_at: row.created_at };
    };

    const existing = await DonationModel.findById(input.request_id);
    if (existing) return receipt(existing);
    const fundraiser = await this.getById(fundraiserId);
    if (fundraiser.status !== FUNDRAISER_STATUS.ACTIVE) {
      throw AppError.badRequest('This fundraiser is no longer accepting donations');
    }

    try {
      const row = await DonationModel.create({
        id: input.request_id,
        fundraiser_id: fundraiserId,
        donor_id: donorId,
        donor_name: input.donor_name || user?.name || 'Anonymous',
        amount,
        currency: 'INR',
        payment_status: 'test_verified',
      });
      return receipt(row);
    } catch (err) {
      if (err.code !== '23505') throw err;
      const previous = await DonationModel.findById(input.request_id);
      if (!previous) throw err;
      return receipt(previous);
    }
  },

  /**
   * Get a single fundraiser by ID.
   */
  async getById(id) {
    const fundraiser = await FundraiserModel.findById(id);
    if (!fundraiser || fundraiser.hidden_from_public) throw AppError.notFound('Fundraiser not found');
    return fundraiser;
  },

  /**
   * Create a Razorpay order for an approved active fundraiser (minimum ₹1).
   */
  async createRazorpayOrder(fundraiserId, data, user = null) {
    const fundraiser = await this.getById(fundraiserId);

    if (fundraiser.status !== FUNDRAISER_STATUS.ACTIVE) {
      throw AppError.badRequest(
        fundraiser.status === FUNDRAISER_STATUS.PENDING_APPROVAL
          ? 'This fundraiser is awaiting admin approval'
          : 'This fundraiser is no longer accepting donations'
      );
    }

    const amountRupees = Number(data?.amount);
    if (!Number.isInteger(amountRupees) || amountRupees < 1) {
      throw AppError.badRequest('Minimum donation amount is ₹1 (whole rupees)');
    }

    const amountPaise = amountRupees * 100;
    const receipt = `vsh_${fundraiserId.slice(0, 8)}_${Date.now()}`;
    const order = await RazorpayService.createOrder({
      amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        fundraiser_id: fundraiserId,
        donor_id: user?.id || '',
        donor_name: String(data?.donor_name || user?.name || 'Anonymous').slice(0, 80),
      },
    });

    return {
      order_id: order.id,
      recovery_token: jwt.sign({ orderId: order.id, fundraiserId, donorId: user?.id ?? null }, recoverySigningKey(), {
        algorithm: 'HS256',
        audience: recoveryAudience,
        expiresIn: '7d',
      }),
      amount: order.amount,
      amount_rupees: amountRupees,
      currency: order.currency || 'INR',
      key_id: env.razorpayKeyId,
      fundraiser: {
        id: fundraiser.id,
        title: fundraiser.title,
      },
    };
  },

  /**
   * Verify a Razorpay checkout payment cryptographically and record it idempotently.
   */
  async verifyRazorpayPayment(fundraiserId, payload, user = null) {
    const {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
      donor_name: rawDonorName,
    } = payload || {};

    if (!orderId || !paymentId || !signature) {
      throw AppError.badRequest('Missing Razorpay payment verification details');
    }

    const isSignatureValid = RazorpayService.verifyCheckoutSignature({
      orderId,
      paymentId,
      signature,
    });
    if (!isSignatureValid) {
      throw AppError.badRequest('Invalid Razorpay payment signature');
    }

    return this.recordRazorpayPayment(fundraiserId, orderId, paymentId, user, { rawDonorName });
  },

  async recoverRazorpayPayment(fundraiserId, recoveryToken, user = null) {
    let checkout;
    try {
      checkout = jwt.verify(recoveryToken, recoverySigningKey(), { algorithms: ['HS256'], audience: recoveryAudience });
    } catch {
      throw AppError.badRequest('This checkout reference is invalid or expired.');
    }
    if (checkout.fundraiserId !== fundraiserId || checkout.donorId !== (user?.id ?? null)) {
      throw AppError.forbidden('This checkout belongs to a different fundraiser or account.');
    }

    const { orderId } = checkout;
    const order = await RazorpayService.fetchOrder(orderId);
    validateRazorpayOrder(order, orderId, fundraiserId, user);
    const payments = await RazorpayService.fetchOrderPayments(orderId);
    const payment = payments.find(item => item.status === 'captured' &&
      item.order_id === orderId && item.currency === order.currency && item.amount === order.amount);
    if (!payment) {
      throw AppError.conflict('Razorpay has not confirmed the payment yet. Check again before making another payment.');
    }

    return this.recordRazorpayPayment(fundraiserId, orderId, payment.id, user, { confirmed: { order, payment } });
  },

  async recordRazorpayPayment(fundraiserId, orderId, paymentId, user, { confirmed, rawDonorName }) {
    const fundraiser = await FundraiserModel.findById(fundraiserId);
    if (!fundraiser) throw AppError.notFound('Fundraiser not found');

    const testMode = env.razorpayKeyId.startsWith('rzp_test_');
    const receipt = async (row, duplicate) => {
      if (row.fundraiser_id !== fundraiserId || row.razorpay_order_id !== orderId ||
          (row.donor_id ?? null) !== (user?.id ?? null)) {
        throw AppError.badRequest('Payment does not belong to this fundraiser or donor');
      }
      const updated = await FundraiserModel.findById(fundraiserId);
      return {
        donation: {
          id: row.id,
          amount: row.amount,
          razorpay_payment_id: row.razorpay_payment_id,
          payment_status: row.payment_status,
        },
        duplicate,
        new_total: updated.raised_amount,
        fundraiser: updated,
      };
    };

    // Idempotency check before contacting Razorpay or inserting
    const existing = await DonationModel.findByRazorpayPaymentId(paymentId);
    if (existing) return receipt(existing, true);

    const [order, initialPayment] = confirmed ? [confirmed.order, confirmed.payment] : await Promise.all([
      RazorpayService.fetchOrder(orderId),
      RazorpayService.fetchPayment(paymentId),
    ]);
    let payment = initialPayment;
    validateRazorpayOrder(order, orderId, fundraiserId, user);
    if (order.amount !== payment.amount) {
      throw AppError.badRequest('Razorpay order does not match this donation');
    }
    if (payment.order_id !== orderId) {
      throw AppError.badRequest('Razorpay payment does not match order');
    }
    if (payment.currency && payment.currency !== 'INR') {
      throw AppError.badRequest('Only INR donations are supported');
    }
    if (!confirmed && payment.status === 'authorized') {
      payment = await RazorpayService.capturePayment(paymentId, payment.amount, payment.currency || 'INR');
    }
    if (payment.status !== 'captured' || payment.id !== paymentId || payment.order_id !== orderId ||
        payment.currency !== 'INR' || payment.amount !== order.amount) {
      throw AppError.badRequest('Razorpay payment capture could not be confirmed');
    }

    const amountRupees = order.amount / 100;

    const donorName = String(rawDonorName || user?.name || order.notes?.donor_name || 'Anonymous').trim() || 'Anonymous';

    let donation;
    try {
      donation = await DonationModel.create({
        fundraiser_id: fundraiserId,
        donor_id: user?.id || null,
        donor_name: donorName,
        donor_email: user?.email || payment.email || null,
        amount: amountRupees,
        currency: 'INR',
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        payment_status: testMode ? 'test_verified' : 'verified',
        verified_at: new Date().toISOString(),
      });
    } catch (err) {
      if (err.code === '23505') {
        const duplicateRow = await DonationModel.findByRazorpayPaymentId(paymentId);
        if (duplicateRow) return receipt(duplicateRow, true);
      }
      throw err;
    }

    await AuditLogModel.create({
      action: AUDIT_ACTIONS.DONATION_VERIFIED,
      actor: user?.id || null,
      metadata: {
        fundraiser_id: fundraiserId,
        donation_id: donation.id,
        razorpay_payment_id: paymentId,
        razorpay_order_id: orderId,
        amount: amountRupees,
        test_mode: testMode,
      },
    });

    logger.info(`Verified Razorpay donation of ₹${amountRupees} (${paymentId}) to fundraiser ${fundraiserId}`);

    return receipt(donation, false);
  },

  /**
   * Legacy unverified direct donation endpoint disabled.
   */
  async donate() {
    const err = AppError.badRequest('Unverified donations are disabled. Complete payment via Razorpay.');
    err.statusCode = 410;
    throw err;
  },

  /**
   * Admin: list all fundraisers across all statuses for the Charity Funds queue.
   */
  async adminList(filters = {}) {
    return withDemoTotals(await FundraiserModel.list(filters, 1, 100));
  },

  /**
   * Admin: list all verified Razorpay donations.
   */
  async adminListDonations(limit = 100, mode = 'live') {
    if (mode === 'test' && !env.razorpayKeyId.startsWith('rzp_test_')) return [];
    return DonationModel.listAllVerified(limit, mode);
  },

  /**
   * Admin: approve or reject a funding request.
   */
  async adminReview(fundraiserId, decision, rejectionReason, adminId) {
    const fundraiser = await FundraiserModel.findById(fundraiserId);
    if (!fundraiser) throw AppError.notFound('Fundraiser not found');

    if (!['approved', 'rejected'].includes(decision)) {
      throw AppError.badRequest('Decision must be approved or rejected');
    }

    if (decision === 'rejected') {
      const reason = String(rejectionReason || '').trim();
      if (reason.length < 3) {
        throw AppError.badRequest('Rejection reason must be at least 3 characters');
      }
      const updated = await FundraiserModel.update(fundraiserId, {
        status: FUNDRAISER_STATUS.REJECTED,
        rejection_reason: reason,
        approved_by: adminId,
        approved_at: new Date().toISOString(),
      });
      await AuditLogModel.create({
        action: AUDIT_ACTIONS.FUNDRAISER_REVIEWED,
        actor: adminId,
        metadata: { fundraiser_id: fundraiserId, decision, reason },
      });
      return updated;
    }

    if (![FUNDRAISER_STATUS.PENDING_APPROVAL, FUNDRAISER_STATUS.REJECTED].includes(fundraiser.status)) {
      throw AppError.badRequest(`Cannot approve fundraiser in status: ${fundraiser.status}`);
    }

    const updated = await FundraiserModel.update(fundraiserId, {
      status: FUNDRAISER_STATUS.ACTIVE,
      approved_by: adminId,
      approved_at: new Date().toISOString(),
      rejection_reason: null,
    });

    await AuditLogModel.create({
      action: AUDIT_ACTIONS.FUNDRAISER_REVIEWED,
      actor: adminId,
      metadata: { fundraiser_id: fundraiserId, decision },
    });

    logger.info(`Fundraiser ${fundraiserId} approved by admin ${adminId}`);
    return updated;
  },

  /**
   * Admin: tick/mark a goal-reached fundraiser as collected.
   */
  async adminMarkCollected(fundraiserId, note, adminId) {
    const fundraiser = await FundraiserModel.findById(fundraiserId);
    if (!fundraiser) throw AppError.notFound('Fundraiser not found');

    if (fundraiser.status === FUNDRAISER_STATUS.COLLECTED) {
      return fundraiser;
    }

    const isTargetMet =
      fundraiser.status === FUNDRAISER_STATUS.GOAL_REACHED ||
      fundraiser.status === FUNDRAISER_STATUS.COMPLETED ||
      (fundraiser.goal_amount > 0 && (fundraiser.raised_amount || 0) >= fundraiser.goal_amount);

    if (!isTargetMet) {
      throw AppError.badRequest('Cannot mark as collected until the expected goal amount has been raised');
    }

    const updated = await FundraiserModel.update(fundraiserId, {
      status: FUNDRAISER_STATUS.COLLECTED,
      collected_by: adminId,
      collected_at: new Date().toISOString(),
      collection_note: note ? String(note).trim() : null,
    });

    await AuditLogModel.create({
      action: AUDIT_ACTIONS.FUNDRAISER_COLLECTED,
      actor: adminId,
      metadata: {
        fundraiser_id: fundraiserId,
        raised_amount: fundraiser.raised_amount,
        goal_amount: fundraiser.goal_amount,
        note: note || null,
      },
    });

    logger.info(`Fundraiser ${fundraiserId} marked collected by admin ${adminId}`);
    return updated;
  },

  async setPublicVisibility(fundraiserId, visible, adminId) {
    const fundraiser = await FundraiserModel.findById(fundraiserId);
    if (!fundraiser) throw AppError.notFound('Fundraiser not found');
    if (Boolean(fundraiser.hidden_from_public) === !visible) return fundraiser;

    if (!visible) {
      const goalReached = [FUNDRAISER_STATUS.GOAL_REACHED, FUNDRAISER_STATUS.COLLECTED, FUNDRAISER_STATUS.COMPLETED]
        .includes(fundraiser.status);
      const activeWithGoal = fundraiser.status === FUNDRAISER_STATUS.ACTIVE && fundraiser.goal_amount > 0;
      let eligible = goalReached || (activeWithGoal && fundraiser.raised_amount >= fundraiser.goal_amount);
      if (!eligible && activeWithGoal && env.razorpayKeyId.startsWith('rzp_test_')) {
        const totals = await DonationModel.getTestTotals([fundraiserId]);
        eligible = (totals.get(fundraiserId)?.amount ?? 0) >= fundraiser.goal_amount;
      }
      if (!eligible) throw AppError.badRequest('Only fundraisers that have reached their goal can be hidden.');
    }

    const updated = await FundraiserModel.update(fundraiserId, { hidden_from_public: !visible });
    await AuditLogModel.create({
      action: AUDIT_ACTIONS.FUNDRAISER_VISIBILITY_CHANGED,
      actor: adminId,
      metadata: { fundraiser_id: fundraiserId, visible },
    });
    return updated;
  },

  /**
   * Get total raised across all approved fundraisers (for admin dashboard).
   */
  async getTotalRaised() {
    return FundraiserModel.getTotalRaised();
  },
};

module.exports = FundraiserService;
