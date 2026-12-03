/**
 * Initiative Controller — HTTP handlers for community events, peaceful civic
 * campaigns, volunteering, updates, linking, and reporting.
 */

const InitiativeService = require('../services/initiative.service');
const UploadService = require('../services/upload.service');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

const InitiativeController = {
  async list(req, res, next) {
    try {
      const items = await InitiativeService.listPublicInitiatives(req.query, req.user || null);
      return sendSuccess(res, items, 'Initiatives retrieved');
    } catch (err) {
      next(err);
    }
  },

  async listMine(req, res, next) {
    try {
      const items = await InitiativeService.listMyCreatedInitiatives(req.user);
      return sendSuccess(res, items, 'My NGO initiatives retrieved');
    } catch (err) {
      next(err);
    }
  },

  async myParticipation(req, res, next) {
    try {
      const result = await InitiativeService.getMyParticipation(req.user);
      return sendSuccess(res, result, 'Participation history retrieved');
    } catch (err) {
      next(err);
    }
  },

  async listByComplaint(req, res, next) {
    try {
      const items = await InitiativeService.listByComplaintId(req.params.complaintId, req.user || null);
      return sendSuccess(res, items, 'Related initiatives retrieved');
    } catch (err) {
      next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const item = await InitiativeService.getInitiativeDetail(req.params.id, req.user || null);
      return sendSuccess(res, item, 'Initiative retrieved');
    } catch (err) {
      next(err);
    }
  },

  async create(req, res, next) {
    try {
      const item = await InitiativeService.createInitiative(req.user, req.body);
      return sendSuccess(
        res,
        item,
        item.status === 'draft'
          ? 'Initiative saved as draft'
          : 'Initiative submitted for publication review',
        201
      );
    } catch (err) {
      next(err);
    }
  },

  async update(req, res, next) {
    try {
      const item = await InitiativeService.updateInitiative(req.params.id, req.user, req.body);
      return sendSuccess(res, item, 'Initiative updated');
    } catch (err) {
      next(err);
    }
  },

  async publish(req, res, next) {
    try {
      const item = await InitiativeService.publishInitiative(req.params.id, req.user);
      return sendSuccess(res, item, 'Initiative published for review');
    } catch (err) {
      next(err);
    }
  },

  async uploadMedia(req, res, next) {
    try {
      const files = req.files || [];
      if (!files.length) {
        throw AppError.badRequest('At least one file is required');
      }
      const urls = await UploadService.uploadMultiple(files);
      const existing = await InitiativeService.getInitiativeDetail(req.params.id, req.user);
      const updated = await InitiativeService.updateInitiative(req.params.id, req.user, {
        media_urls: [...(existing.media_urls || []), ...urls],
      });
      return sendSuccess(res, { urls, initiative: updated }, 'Media uploaded');
    } catch (err) {
      next(err);
    }
  },

  async participate(req, res, next) {
    try {
      const result = await InitiativeService.participate(req.params.id, req.user, req.body);
      return sendSuccess(res, result, 'Participation confirmed', 201);
    } catch (err) {
      next(err);
    }
  },

  async withdraw(req, res, next) {
    try {
      const result = await InitiativeService.withdrawParticipation(req.params.id, req.user);
      return sendSuccess(res, result, 'Participation withdrawn');
    } catch (err) {
      next(err);
    }
  },

  async postUpdate(req, res, next) {
    try {
      const update = await InitiativeService.postUpdate(req.params.id, req.user, req.body);
      return sendSuccess(res, update, 'Initiative update posted', 201);
    } catch (err) {
      next(err);
    }
  },

  async complete(req, res, next) {
    try {
      const item = await InitiativeService.completeInitiative(req.params.id, req.user, req.body);
      return sendSuccess(res, item, 'Initiative marked completed with outcomes');
    } catch (err) {
      next(err);
    }
  },

  async report(req, res, next) {
    try {
      const result = await InitiativeService.reportInitiative(req.params.id, req.user || null, req.body);
      return sendSuccess(res, result, 'Report submitted for moderation review', 201);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = InitiativeController;
