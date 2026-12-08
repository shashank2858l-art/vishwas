/**
 * Complaint Comment Model — Persistent Instagram-style public comments on complaints.
 *
 * Uses `complaint_comments` table when migrated, with seamless fallback to `audit_logs`
 * (`action = 'complaint_comment'`) so commenting works immediately across environments.
 */

const { supabaseAdmin } = require('../config/supabase');
const AppError = require('../utils/AppError');

const COMMENTS_TABLE = 'complaint_comments';
const FALLBACK_AUDIT_TABLE = 'audit_logs';
const FALLBACK_ACTION = 'complaint_comment';

function isMissingCommentsTableError(error) {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('complaint_comments') && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('not find'))
  );
}

function formatPublicComment(row) {
  return {
    id: row.id,
    complaint_id: row.complaint_id,
    author_name: row.author_name || row.metadata?.author_name || 'Citizen',
    author_role: row.author_role || row.metadata?.author_role || 'citizen',
    content: row.content ?? row.metadata?.content ?? '',
    created_at: row.created_at,
  };
}

const ComplaintCommentModel = {
  /**
   * Create a comment by a logged-in user on a complaint.
   */
  async create({ complaint_id, user_id, author_name, author_role, content }) {
    const cleanContent = String(content || '').trim();
    const safeName = String(author_name || 'Citizen').trim() || 'Citizen';
    const safeRole = String(author_role || 'citizen').trim() || 'citizen';

    const { data, error } = await supabaseAdmin
      .from(COMMENTS_TABLE)
      .insert({
        complaint_id,
        user_id,
        author_name: safeName,
        author_role: safeRole,
        content: cleanContent,
      })
      .select('id, complaint_id, author_name, author_role, content, created_at')
      .single();

    if (!error && data) {
      return formatPublicComment(data);
    }

    if (isMissingCommentsTableError(error)) {
      const { data: fallbackRow, error: fbError } = await supabaseAdmin
        .from(FALLBACK_AUDIT_TABLE)
        .insert({
          complaint_id,
          action: FALLBACK_ACTION,
          actor: user_id,
          metadata: {
            author_name: safeName,
            author_role: safeRole,
            content: cleanContent,
          },
        })
        .select('id, complaint_id, metadata, created_at')
        .single();

      if (fbError) {
        throw AppError.internal(`Database error: ${fbError.message}`);
      }
      return formatPublicComment(fallbackRow);
    }

    throw AppError.internal(`Database error: ${error.message}`);
  },

  /**
   * List all public comments for a complaint chronologically (oldest first, Instagram style).
   */
  async listByComplaintId(complaintId) {
    const { data, error } = await supabaseAdmin
      .from(COMMENTS_TABLE)
      .select('id, complaint_id, author_name, author_role, content, created_at')
      .eq('complaint_id', complaintId)
      .order('created_at', { ascending: true });

    if (!error) {
      return (data || []).map(formatPublicComment);
    }

    if (isMissingCommentsTableError(error)) {
      const { data: fbRows, error: fbError } = await supabaseAdmin
        .from(FALLBACK_AUDIT_TABLE)
        .select('id, complaint_id, metadata, created_at')
        .eq('complaint_id', complaintId)
        .eq('action', FALLBACK_ACTION)
        .order('created_at', { ascending: true });

      if (fbError) {
        throw AppError.internal(`Database error: ${fbError.message}`);
      }
      return (fbRows || []).map(formatPublicComment);
    }

    throw AppError.internal(`Database error: ${error.message}`);
  },

  /**
   * Batch count comments per complaint ID for the community feed.
   */
  async countByComplaintIds(complaintIds) {
    if (!Array.isArray(complaintIds) || complaintIds.length === 0) return {};

    const { data, error } = await supabaseAdmin
      .from(COMMENTS_TABLE)
      .select('complaint_id')
      .in('complaint_id', complaintIds);

    if (!error) {
      const counts = {};
      for (const row of data || []) {
        counts[row.complaint_id] = (counts[row.complaint_id] || 0) + 1;
      }
      return counts;
    }

    if (isMissingCommentsTableError(error)) {
      const { data: fbRows, error: fbError } = await supabaseAdmin
        .from(FALLBACK_AUDIT_TABLE)
        .select('complaint_id')
        .in('complaint_id', complaintIds)
        .eq('action', FALLBACK_ACTION);

      if (fbError) {
        return {};
      }
      const counts = {};
      for (const row of fbRows || []) {
        counts[row.complaint_id] = (counts[row.complaint_id] || 0) + 1;
      }
      return counts;
    }

    return {};
  },
};

module.exports = ComplaintCommentModel;
