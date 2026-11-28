/**
 * Complaint Model — Data access layer for complaints table.
 */

const { supabaseAdmin } = require('../config/supabase');
const AppError = require('../utils/AppError');

const TABLE = 'complaints';

const ComplaintModel = {
  /**
   * Create a new complaint.
   * @param {Object} data
   * @returns {Promise<Object>}
   */
  async create(data) {
    const { data: complaint, error } = await supabaseAdmin
      .from(TABLE)
      .insert(data)
      .select('*')
      .single();

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return complaint;
  },

  /**
   * Find complaint by ID.
   * @param {string} id - UUID
   * @returns {Promise<Object|null>}
   */
  async findById(id) {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data;
  },

  /**
   * Find complaint by tracking code and PIN.
   * @param {string} code - complaint_code
   * @param {string} pin - pin_code
   * @returns {Promise<Object|null>}
   */
  async findByCode(code, pin) {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('id, complaint_code, title, ai_summary, category, priority, urgency_score, location, status, escalation_level, genuineness_score, created_at, updated_at')
      .eq('complaint_code', code.toUpperCase())
      .eq('pin_code', pin)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data;
  },

  /**
   * Find complaint by tracking code only (no PIN required).
   * Returns limited fields for public access.
   * @param {string} code - complaint_code
   * @returns {Promise<Object|null>}
   */
  async findByCodeOnly(code) {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('id, complaint_code, title, ai_summary, category, priority, urgency_score, location, status, escalation_level, genuineness_score, anonymous, created_at, updated_at')
      .eq('complaint_code', code.toUpperCase())
      .single();

    if (error && error.code !== 'PGRST116') {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data;
  },

  /**
   * List complaints with filters and pagination.
   * @param {Object} filters - { status, category, priority, submitted_by }
   * @param {number} page
   * @param {number} limit
   * @returns {Promise<{ data: Array, count: number }>}
   */
  async list(filters = {}, page = 1, limit = 20) {
    let query = supabaseAdmin
      .from(TABLE)
      .select('id, complaint_code, pin_code, title, raw_text, ai_summary, category, priority, urgency_score, location, media_urls, status, escalation_level, genuineness_score, anonymous, submitted_by, created_at, updated_at', { count: 'exact' });

    // Apply filters
    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.category) {
      query = query.eq('category', filters.category);
    }
    if (filters.priority) {
      query = query.eq('priority', filters.priority);
    }
    if (filters.submitted_by) {
      query = query.eq('submitted_by', filters.submitted_by);
    }

    // Pagination
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    query = query
      .order('created_at', { ascending: false })
      .range(from, to);

    const { data, error, count } = await query;

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return { data: data || [], count: count || 0 };
  },

  /**
   * Update a complaint.
   * @param {string} id - UUID
   * @param {Object} updates
   * @returns {Promise<Object>}
   */
  async update(id, updates) {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data;
  },

  /**
   * Find stale complaints for escalation.
   * Returns complaints in actionable statuses with no activity
   * past the threshold.
   * 
   * @param {number} thresholdHours
   * @returns {Promise<Array>}
   */
  async findStale(thresholdHours) {
    const cutoff = new Date(Date.now() - thresholdHours * 60 * 60 * 1000).toISOString();

    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('id, complaint_code, title, status, escalation_level, created_at, updated_at')
      .in('status', ['submitted', 'assigned', 'under_review'])
      .lt('updated_at', cutoff);

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * Get aggregate statistics for dashboard in a single query.
   * @returns {Promise<Object>}
   */
  async getStats() {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('status, priority, category, ai_summary');

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    const rows = data || [];
    const byStatus = {
      submitted: 0,
      verified: 0,
      assigned: 0,
      under_review: 0,
      action_taken: 0,
      resolved: 0,
      escalated: 0,
      rejected: 0,
    };
    const byCategory = {};
    const ai = {
      pending_review: 0,
      auto_published: 0,
      spam_rejected: 0,
      critical_alerts: 0,
    };

    for (const row of rows) {
      if (row.status) {
        byStatus[row.status] = (byStatus[row.status] || 0) + 1;
      }
      if (row.category) {
        byCategory[row.category] = (byCategory[row.category] || 0) + 1;
      }
      if (row.status === 'submitted' && typeof row.ai_summary === 'string' && row.ai_summary.includes('pending_review')) {
        ai.pending_review += 1;
      }
      if (row.status === 'verified') {
        ai.auto_published += 1;
      }
      if (row.status === 'rejected' || (typeof row.ai_summary === 'string' && row.ai_summary.includes('"rejected"'))) {
        ai.spam_rejected += 1;
      }
      if (row.priority === 'critical' && row.status !== 'resolved' && row.status !== 'rejected') {
        ai.critical_alerts += 1;
      }
    }

    return {
      total: rows.length,
      byStatus,
      byCategory,
      ai,
    };
  },
};

module.exports = ComplaintModel;
