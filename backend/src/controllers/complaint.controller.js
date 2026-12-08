/**
 * Complaint Controller — Handlers for complaint CRUD operations.
 */

const ComplaintService = require('../services/complaint.service');
const ComplaintModel = require('../models/complaint.model');
const ComplaintCommentModel = require('../models/complaintComment.model');
const UploadService = require('../services/upload.service');
const AppError = require('../utils/AppError');
const { COMPLAINT_STATUS } = require('../config/constants');
const { sendSuccess, sendPaginated } = require('../utils/response');

function isPublicComplaint(complaint) {
  if (complaint?.status !== COMPLAINT_STATUS.VERIFIED) return false;

  const summary = complaint.ai_summary;
  if (typeof summary !== 'string' || !summary.startsWith('{')) return true;
  try {
    return JSON.parse(summary)?.decision !== 'rejected';
  } catch {
    return true;
  }
}

const ComplaintController = {
  async create(req, res, next) {
    try {
      const complaint = await ComplaintService.createComplaint(req.body, req.user.id);
      return sendSuccess(res, complaint, 'Complaint submitted successfully', 201);
    } catch (err) {
      next(err);
    }
  },

  async createAnonymous(req, res, next) {
    try {
      const data = { ...req.body, anonymous: true };
      const complaint = await ComplaintService.createComplaint(data, null);
      return sendSuccess(res, complaint, 'Anonymous complaint submitted successfully', 201);
    } catch (err) {
      next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const complaint = await ComplaintService.getComplaint(req.params.id, req.user);
      return sendSuccess(res, complaint, 'Complaint retrieved');
    } catch (err) {
      next(err);
    }
  },

  async trackByCode(req, res, next) {
    try {
      const { code } = req.params;
      const { pin } = req.query;
      const result = await ComplaintService.trackComplaint(code, pin);
      return sendSuccess(res, result, 'Complaint tracked successfully');
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    try {
      const complaint = await ComplaintService.updateComplaint(req.params.id, req.body, req.user);
      return sendSuccess(res, complaint, 'Complaint updated');
    } catch (err) {
      next(err);
    }
  },

  async list(req, res, next) {
    try {
      const { status, category, priority, page, limit } = req.query;
      const filters = {};
      if (status) filters.status = status;
      if (category) filters.category = category;
      if (priority) filters.priority = priority;

      const result = await ComplaintService.listComplaints(filters, page, limit, req.user);
      // Attach comment counts per complaint cleanly (non-blocking)
      try {
        const ids = result.data.map((c) => c.id).filter(Boolean);
        const commentCounts = await ComplaintCommentModel.countByComplaintIds(ids);
        result.data = result.data.map((c) => ({
          ...c,
          comments_count: commentCounts[c.id] || 0,
        }));
      } catch {
        // Non-blocking fallback
      }

      return sendPaginated(res, result.data, result.page, result.limit, result.count);
    } catch (err) {
      next(err);
    }
  },

  async listComments(req, res, next) {
    try {
      const complaint = await ComplaintModel.findById(req.params.id);
      if (!isPublicComplaint(complaint)) {
        throw AppError.notFound('Complaint not found');
      }
      const comments = await ComplaintCommentModel.listByComplaintId(req.params.id);
      return sendSuccess(res, comments, 'Comments retrieved');
    } catch (err) {
      next(err);
    }
  },

  async addComment(req, res, next) {
    try {
      const complaint = await ComplaintModel.findById(req.params.id);
      if (!isPublicComplaint(complaint)) {
        throw AppError.notFound('Complaint not found');
      }
      const comment = await ComplaintCommentModel.create({
        complaint_id: req.params.id,
        user_id: req.user.id,
        author_name: req.user.name || 'Citizen',
        author_role: req.user.role || 'citizen',
        content: req.body.content,
      });
      return sendSuccess(res, comment, 'Comment posted', 201);
    } catch (err) {
      next(err);
    }
  },

  async publicList(req, res, next) {
    try {
      const { category, priority, page, limit } = req.query;
      const filters = {};
      // PUBLIC FEED: Only show verified (auto-published) complaints
      // This excludes: rejected (spam), pending_review (needs admin), and newly submitted
      filters.status = COMPLAINT_STATUS.VERIFIED;
      if (category) filters.category = category;
      if (priority) filters.priority = priority;

      const result = await ComplaintService.listComplaints(filters, page || 1, limit || 50, null);

      result.data = result.data.filter(isPublicComplaint);

      // Attach comment counts per complaint cleanly (non-blocking)
      try {
        const ids = result.data.map((c) => c.id).filter(Boolean);
        const commentCounts = await ComplaintCommentModel.countByComplaintIds(ids);
        result.data = result.data.map((c) => ({
          ...c,
          comments_count: commentCounts[c.id] || 0,
        }));
      } catch {
        // Non-blocking fallback
      }

      return sendPaginated(res, result.data, result.page, result.limit, result.count);
    } catch (err) {
      next(err);
    }
  },

  async uploadProof(req, res, next) {
    try {
      if (!req.files || req.files.length === 0) {
        return sendSuccess(res, null, 'No files uploaded', 400);
      }

      const urls = await UploadService.uploadMultiple(req.files);
      const complaint = await ComplaintService.uploadProof(req.params.id, urls, req.user.id);
      return sendSuccess(res, complaint, 'Files uploaded successfully');
    } catch (err) {
      next(err);
    }
  },
};

module.exports = ComplaintController;
