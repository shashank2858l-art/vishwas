/**
 * NGO Organization Model — Data access layer for ngo_organizations table.
 */

const { supabaseAdmin } = require('../config/supabase');
const AppError = require('../utils/AppError');

const TABLE = 'ngo_organizations';

const NgoOrganizationModel = {
  /**
   * Create a new NGO verification profile.
   * @param {Object} data
   * @returns {Promise<Object>}
   */
  async create(data) {
    const { data: org, error } = await supabaseAdmin
      .from(TABLE)
      .insert(data)
      .select('*')
      .single();

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return org;
  },

  /**
   * Find organization by ID.
   * @param {string} id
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

    return data || null;
  },

  /**
   * Find organization by owning user ID.
   * @param {string} userId
   * @returns {Promise<Object|null>}
   */
  async findByUserId(userId) {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || null;
  },

  /**
   * Batch find organizations by IDs.
   * @param {string[]} ids
   * @returns {Promise<Object[]>}
   */
  async findByIds(ids) {
    if (!ids || ids.length === 0) return [];
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*')
      .in('id', ids);

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * List organizations with optional verification_status filter.
   * @param {Object} filters - { verification_status }
   * @returns {Promise<Object[]>}
   */
  async list(filters = {}) {
    let query = supabaseAdmin
      .from(TABLE)
      .select('*')
      .order('created_at', { ascending: false });

    if (filters.verification_status) {
      query = query.eq('verification_status', filters.verification_status);
    }

    const { data, error } = await query;

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * Update organization record.
   * @param {string} id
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
};

module.exports = NgoOrganizationModel;
