/**
 * Community Initiative Model — Data access layer for community_initiatives,
 * initiative_participants, initiative_updates, and initiative_reports.
 */

const { supabaseAdmin } = require('../config/supabase');
const AppError = require('../utils/AppError');

const INITIATIVES_TABLE = 'community_initiatives';
const PARTICIPANTS_TABLE = 'initiative_participants';
const UPDATES_TABLE = 'initiative_updates';
const REPORTS_TABLE = 'initiative_reports';

const CommunityInitiativeModel = {
  /**
   * Create a new initiative record.
   * @param {Object} data
   * @returns {Promise<Object>}
   */
  async create(data) {
    const { data: initiative, error } = await supabaseAdmin
      .from(INITIATIVES_TABLE)
      .insert(data)
      .select('*')
      .single();

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return initiative;
  },

  /**
   * Find initiative by ID.
   * @param {string} id
   * @returns {Promise<Object|null>}
   */
  async findById(id) {
    const { data, error } = await supabaseAdmin
      .from(INITIATIVES_TABLE)
      .select('*')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || null;
  },

  /**
   * Update an initiative by ID.
   * @param {string} id
   * @param {Object} updates
   * @returns {Promise<Object>}
   */
  async update(id, updates) {
    const { data, error } = await supabaseAdmin
      .from(INITIATIVES_TABLE)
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
   * List initiatives matching filter criteria.
   * @param {Object} filters
   * @returns {Promise<Object[]>}
   */
  async list(filters = {}) {
    let query = supabaseAdmin
      .from(INITIATIVES_TABLE)
      .select('*')
      .order('starts_at', { ascending: true });

    if (filters.statuses && filters.statuses.length > 0) {
      query = query.in('status', filters.statuses);
    } else if (filters.status) {
      query = query.eq('status', filters.status);
    }

    if (filters.type) query = query.eq('type', filters.type);
    if (filters.category) query = query.eq('category', filters.category);
    if (filters.ngo_id) query = query.eq('ngo_id', filters.ngo_id);
    if (filters.created_by) query = query.eq('created_by', filters.created_by);
    if (filters.related_complaint_id) {
      query = query.eq('related_complaint_id', filters.related_complaint_id);
    }

    const { data, error } = await query;

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * List initiatives linked to any of the provided complaint IDs.
   * @param {string[]} complaintIds
   * @returns {Promise<Object[]>}
   */
  async listByComplaintIds(complaintIds) {
    if (!complaintIds || complaintIds.length === 0) return [];
    const { data, error } = await supabaseAdmin
      .from(INITIATIVES_TABLE)
      .select('*')
      .in('related_complaint_id', complaintIds)
      .in('status', ['approved', 'completed'])
      .order('starts_at', { ascending: true });

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * Upsert a user's participation in an initiative.
   * @param {Object} payload
   * @returns {Promise<Object>}
   */
  async upsertParticipation(payload) {
    const { data, error } = await supabaseAdmin
      .from(PARTICIPANTS_TABLE)
      .upsert(payload, { onConflict: 'initiative_id,user_id' })
      .select('*')
      .single();

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data;
  },

  /**
   * Find a user's participation row for an initiative.
   * @param {string} initiativeId
   * @param {string} userId
   * @returns {Promise<Object|null>}
   */
  async findParticipation(initiativeId, userId) {
    const { data, error } = await supabaseAdmin
      .from(PARTICIPANTS_TABLE)
      .select('*')
      .eq('initiative_id', initiativeId)
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || null;
  },

  async findParticipationById(id) {
    const { data, error } = await supabaseAdmin
      .from(PARTICIPANTS_TABLE)
      .select('*')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || null;
  },

  async updateParticipationById(id, updates) {
    const { data, error } = await supabaseAdmin
      .from(PARTICIPANTS_TABLE)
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
   * List participants for one or more initiatives.
   * Public callers only receive display_name (never mobile or email).
   * @param {string[]} initiativeIds
   * @returns {Promise<Object[]>}
   */
  async listParticipantsByInitiativeIds(initiativeIds) {
    if (!initiativeIds || initiativeIds.length === 0) return [];
    const { data, error } = await supabaseAdmin
      .from(PARTICIPANTS_TABLE)
      .select('id, initiative_id, user_id, participation_type, status, applicant_name, applicant_email, mobile_number, verification_note, reviewed_by, reviewed_at, share_name_publicly, note, created_at')
      .in('initiative_id', initiativeIds)
      .in('status', ['pending_approval', 'approved', 'rejected', 'registered', 'attended'])
      .order('created_at', { ascending: true });

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * List all initiatives joined/supported by a given user.
   * @param {string} userId
   * @returns {Promise<Object[]>}
   */
  async listParticipationsByUser(userId) {
    const { data, error } = await supabaseAdmin
      .from(PARTICIPANTS_TABLE)
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * Create an update, reminder, or post-event outcome on an initiative.
   * @param {Object} data
   * @returns {Promise<Object>}
   */
  async createUpdate(data) {
    const { data: update, error } = await supabaseAdmin
      .from(UPDATES_TABLE)
      .insert(data)
      .select('*')
      .single();

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return update;
  },

  /**
   * List updates for one or more initiatives.
   * @param {string[]} initiativeIds
   * @returns {Promise<Object[]>}
   */
  async listUpdatesByInitiativeIds(initiativeIds) {
    if (!initiativeIds || initiativeIds.length === 0) return [];
    const { data, error } = await supabaseAdmin
      .from(UPDATES_TABLE)
      .select('*')
      .in('initiative_id', initiativeIds)
      .order('created_at', { ascending: false });

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * Create a citizen report/flag on an initiative.
   * @param {Object} data
   * @returns {Promise<Object>}
   */
  async createReport(data) {
    const { data: report, error } = await supabaseAdmin
      .from(REPORTS_TABLE)
      .insert(data)
      .select('*')
      .single();

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return report;
  },

  /**
   * List reports for initiatives.
   * @param {string[]} initiativeIds
   * @returns {Promise<Object[]>}
   */
  async listReportsByInitiativeIds(initiativeIds) {
    if (!initiativeIds || initiativeIds.length === 0) return [];
    const { data, error } = await supabaseAdmin
      .from(REPORTS_TABLE)
      .select('*')
      .in('initiative_id', initiativeIds)
      .order('created_at', { ascending: false });

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }

    return data || [];
  },

  /**
   * Update report statuses for an initiative after admin review.
   * @param {string} initiativeId
   * @param {string} status
   */
  async resolveOpenReports(initiativeId, status = 'reviewed') {
    const { error } = await supabaseAdmin
      .from(REPORTS_TABLE)
      .update({ status })
      .eq('initiative_id', initiativeId)
      .eq('status', 'open');

    if (error) {
      throw AppError.internal(`Database error: ${error.message}`);
    }
  },
};

module.exports = CommunityInitiativeModel;
