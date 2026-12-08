/**
 * Admin Controller — Dashboard, AI queues, assignment, and resolution handlers.
 */

const AdminService = require('../services/admin.service');
const NgoService = require('../services/ngo.service');
const InitiativeService = require('../services/initiative.service');
const FundraiserService = require('../services/fundraiser.service');
const FaceService = require('../services/face.service');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

const AdminController = {
  async getDashboardStats(req, res, next) {
    try {
      const stats = await AdminService.getDashboardStats();
      return sendSuccess(res, stats, 'Dashboard stats retrieved');
    } catch (err) {
      next(err);
    }
  },

  async getAssignees(req, res, next) {
    try {
      const assignees = await AdminService.getAssignees();
      return sendSuccess(res, assignees, 'Assignees retrieved');
    } catch (err) {
      next(err);
    }
  },

  async getQueues(req, res, next) {
    try {
      const { status, category, priority } = req.query;
      const filters = {};
      if (status) filters.status = status;
      if (category) filters.category = category;
      if (priority) filters.priority = priority;

      const result = await AdminService.getQueues(filters);
      return sendSuccess(res, result, 'Queues retrieved');
    } catch (err) {
      next(err);
    }
  },

  async getPendingVerification(req, res, next) {
    try {
      const data = await AdminService.getPendingVerification();
      return sendSuccess(res, data, 'Pending verification queue retrieved');
    } catch (err) {
      next(err);
    }
  },

  async getCriticalAlerts(req, res, next) {
    try {
      const data = await AdminService.getCriticalAlerts();
      return sendSuccess(res, data, 'Critical alerts retrieved');
    } catch (err) {
      next(err);
    }
  },

  async getSpamRejected(req, res, next) {
    try {
      const data = await AdminService.getSpamRejected();
      return sendSuccess(res, data, 'Spam/rejected complaints retrieved');
    } catch (err) {
      next(err);
    }
  },

  async approveComplaint(req, res, next) {
    try {
      const { id } = req.params;
      const result = await AdminService.approveComplaint(id, req.user.id);
      return sendSuccess(res, result, 'Complaint approved');
    } catch (err) {
      next(err);
    }
  },

  async rejectComplaint(req, res, next) {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const result = await AdminService.rejectComplaint(id, reason, req.user.id);
      return sendSuccess(res, result, 'Complaint rejected');
    } catch (err) {
      next(err);
    }
  },

  async assignComplaint(req, res, next) {
    try {
      const { complaintId } = req.params;
      const { assigned_to, assigned_role } = req.body;
      const result = await AdminService.assignComplaint(complaintId, assigned_to, assigned_role, req.user.id);
      return sendSuccess(res, result, 'Complaint assigned successfully');
    } catch (err) {
      next(err);
    }
  },

  async resolveComplaint(req, res, next) {
    try {
      const { complaintId } = req.params;
      const { resolution_note } = req.body;
      const result = await AdminService.resolveComplaint(complaintId, resolution_note, req.user.id);
      return sendSuccess(res, result, 'Complaint resolved successfully');
    } catch (err) {
      next(err);
    }
  },

  async getFaceStatus(req, res, next) {
    try {
      const status = await FaceService.getStatus(req.user.id);
      return sendSuccess(res, status, 'Admin face status retrieved');
    } catch (err) {
      next(err);
    }
  },

  async issueFaceCode(req, res, next) {
    try {
      const { purpose } = req.body;
      if (!['replace', 'login', 'delete'].includes(purpose)) {
        throw AppError.badRequest('Purpose must be replace, login, or delete.');
      }
      const issued = await FaceService.issueCode(req.user, purpose);
      const data = purpose === 'replace'
        ? { ...issued, tempToken: FaceService.issueSession(req.user) }
        : issued;
      return sendSuccess(res, data, 'Admin face code generated', 201);
    } catch (err) {
      next(err);
    }
  },

  async listNgos(req, res, next) {
    try {
      const orgs = await NgoService.adminListOrganizations(req.query.status);
      return sendSuccess(res, orgs, 'NGO verification queue retrieved');
    } catch (err) {
      next(err);
    }
  },

  async reviewNgo(req, res, next) {
    try {
      const { decision, rejection_reason } = req.body;
      const org = await NgoService.adminReviewOrganization(
        req.params.id,
        decision,
        rejection_reason,
        req.user.id
      );
      return sendSuccess(res, org, `NGO application ${decision}`);
    } catch (err) {
      next(err);
    }
  },

  async listInitiatives(req, res, next) {
    try {
      const items = await InitiativeService.adminListModerationQueue(req.query.status || null);
      return sendSuccess(res, items, 'Initiatives moderation queue retrieved');
    } catch (err) {
      next(err);
    }
  },

  async moderateInitiative(req, res, next) {
    try {
      const { decision, moderation_note } = req.body;
      const item = await InitiativeService.adminModerateInitiative(
        req.params.id,
        decision,
        moderation_note,
        req.user.id
      );
      return sendSuccess(res, item, `Initiative ${decision}`);
    } catch (err) {
      next(err);
    }
  },

  async reviewInitiativeParticipant(req, res, next) {
    try {
      const { decision, note } = req.body;
      const result = await InitiativeService.adminReviewParticipant(
        req.params.id,
        req.params.participantId,
        decision,
        note,
        req.user.id
      );
      return sendSuccess(res, result, `Applicant ${decision}`);
    } catch (err) {
      next(err);
    }
  },

  async listFundraisers(req, res, next) {
    try {
      const filters = {};
      if (req.query.status) filters.status = req.query.status;
      const result = await FundraiserService.adminList(filters);
      return sendSuccess(res, result.data || [], 'Charity fundraisers retrieved');
    } catch (err) {
      next(err);
    }
  },

  async listDonations(req, res, next) {
    try {
      const limit = Math.max(1, Math.min(100, parseInt(req.query.limit, 10) || 100));
      const mode = req.query.mode === 'test' ? 'test' : 'live';
      const donations = await FundraiserService.adminListDonations(limit, mode);
      return sendSuccess(res, donations, 'Donation receipts retrieved');
    } catch (err) {
      next(err);
    }
  },

  async reviewFundraiser(req, res, next) {
    try {
      const { decision, rejection_reason } = req.body;
      const fundraiser = await FundraiserService.adminReview(
        req.params.id,
        decision,
        rejection_reason,
        req.user.id
      );
      return sendSuccess(res, fundraiser, `Fundraiser ${decision}`);
    } catch (err) {
      next(err);
    }
  },

  async setFundraiserVisibility(req, res, next) {
    try {
      const fundraiser = await FundraiserService.setPublicVisibility(req.params.id, req.body.visible, req.user.id);
      return sendSuccess(res, fundraiser, req.body.visible ? 'Fundraiser restored to the public list' : 'Fundraiser hidden from the public list');
    } catch (err) {
      next(err);
    }
  },

  async markFundraiserCollected(req, res, next) {
    try {
      const { collection_note } = req.body || {};
      const fundraiser = await FundraiserService.adminMarkCollected(
        req.params.id,
        collection_note,
        req.user.id
      );
      return sendSuccess(res, fundraiser, 'Fundraiser marked as collected');
    } catch (err) {
      next(err);
    }
  },
};

module.exports = AdminController;
