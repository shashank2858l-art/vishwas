/**
 * Donation Model — Data access layer for donations table.
 */

const { supabaseAdmin } = require('../config/supabase');
const AppError = require('../utils/AppError');

const TABLE = 'donations';

const DonationModel = {
  /**
   * Create a donation record.
   * @param {Object} data
   * @returns {Promise<Object>}
   */
  async create(data) {
    const { data: donation, error } = await supabaseAdmin
      .from(TABLE)
      .insert(data)
      .select('*')
      .single();

    if (error) {
      const err = AppError.internal(`Database error: ${error.message}`);
      if (error.code === '23505') {
        err.code = '23505';
      }
      throw err;
    }

    return donation;
  },

  /**
   * Find a donation by Razorpay payment ID for duplicate/idempotency prevention.
   * @param {string} paymentId
   * @returns {Promise<Object|null>}
   */
  async findByRazorpayPaymentId(paymentId) {
    if (!paymentId) return null;
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*')
      .eq('razorpay_payment_id', paymentId)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || null;
  },

  /**
   * Get donations for a fundraiser.
   * @param {string} fundraiserId - UUID
   * @returns {Promise<Array>}
   */
  async findByFundraiserId(fundraiserId) {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*')
      .eq('fundraiser_id', fundraiserId)
      .order('created_at', { ascending: false });

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * Get verified donations made by a specific user.
   * @param {string} donorId - UUID
   * @returns {Promise<Array>}
   */
  async getTestTotals(fundraiserIds) {
    const totals = new Map();
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabaseAdmin.from(TABLE).select('fundraiser_id, amount')
        .eq('payment_status', 'test_verified')
        .in('fundraiser_id', fundraiserIds)
        .order('id')
        .range(offset, offset + pageSize - 1);
      if (error) throw AppError.internal('Could not load test donation totals');

      for (const row of data) {
        const total = totals.get(row.fundraiser_id) || { amount: 0, count: 0 };
        total.amount += Number(row.amount);
        total.count += 1;
        totals.set(row.fundraiser_id, total);
      }
      if (data.length < pageSize) return totals;
    }
  },

  async findById(id) {
    const { data, error } = await supabaseAdmin.from(TABLE).select('*').eq('id', id).maybeSingle();
    if (error) throw AppError.internal('Could not retrieve the donation receipt');
    return data;
  },

  async findByDonorId(donorId, includeTest = false) {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*, fundraiser:fundraisers(id, title, category, status, goal_amount, raised_amount)')
      .eq('donor_id', donorId)
      .in('payment_status', includeTest ? ['verified', 'test_verified'] : ['verified'])
      .order('created_at', { ascending: false });

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * List all verified Razorpay donations for admin ledger.
   * @param {number} limit
   * @returns {Promise<Array>}
   */
  async listAllVerified(limit = 100, mode = 'live') {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*, fundraiser:fundraisers(id, title, category, status, goal_amount, raised_amount)')
      .eq('payment_status', mode === 'test' ? 'test_verified' : 'verified')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },
};

module.exports = DonationModel;
