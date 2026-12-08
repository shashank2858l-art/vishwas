/**
 * Fundraiser Controller — Thin handler layer for fundraiser & Razorpay donation routes.
 */

const FundraiserService = require('../services/fundraiser.service');
const UploadService = require('../services/upload.service');
const { sendSuccess } = require('../utils/response');

const FundraiserController = {
  async uploadImage(req, res, next) {
    try {
      if (!req.file) {
        return sendSuccess(res, null, 'No file uploaded', 400);
      }

      const url = await UploadService.uploadFile(req.file.buffer, req.file.originalname, req.file.mimetype);
      const fundraiser = await FundraiserService.uploadImage(req.params.id, url, req.user.id);

      return sendSuccess(res, fundraiser, 'Image uploaded successfully');
    } catch (err) {
      next(err);
    }
  },

  async create(req, res, next) {
    try {
      const userId = req.user?.id || null;
      const result = await FundraiserService.create(
        {
          ...req.body,
          creator_name: req.user?.name || req.body.creator_name || 'Anonymous',
          creator_email: req.user?.email || req.body.creator_email || null,
        },
        userId
      );
      return sendSuccess(res, result, 'Funding request submitted for admin approval', 201);
    } catch (err) {
      next(err);
    }
  },

  async list(req, res, next) {
    try {
      const { status, category, page = 1, limit = 20 } = req.query;
      const filters = {};
      if (status) filters.status = status;
      if (category) filters.category = category;
      const result = await FundraiserService.list(filters, parseInt(page, 10) || 1, parseInt(limit, 10) || 20);
      return sendSuccess(res, result, 'Fundraisers retrieved');
    } catch (err) {
      next(err);
    }
  },

  async myRequests(req, res, next) {
    try {
      const items = await FundraiserService.listMyRequests(req.user.id);
      return sendSuccess(res, items, 'Your funding requests retrieved');
    } catch (err) {
      next(err);
    }
  },

  async myDonations(req, res, next) {
    try {
      const summary = await FundraiserService.listMyDonations(req.user.id);
      return sendSuccess(res, summary, 'Your verified donations retrieved');
    } catch (err) {
      next(err);
    }
  },

  async getById(req, res, next) {
    try {
      const result = await FundraiserService.getById(req.params.id);
      return sendSuccess(res, result, 'Fundraiser retrieved');
    } catch (err) {
      next(err);
    }
  },

  async createRazorpayOrder(req, res, next) {
    try {
      const result = await FundraiserService.createRazorpayOrder(req.params.id, req.body, req.user || null);
      return sendSuccess(res, result, 'Razorpay order created', 201);
    } catch (err) {
      next(err);
    }
  },

  async verifyRazorpayPayment(req, res, next) {
    try {
      const result = await FundraiserService.verifyRazorpayPayment(req.params.id, req.body, req.user || null);
      const message = result.duplicate
        ? 'Payment already verified and recorded'
        : 'Payment verified and donation recorded';
      return sendSuccess(res, result, message);
    } catch (err) {
      next(err);
    }
  },

  async completeTestPayment(req, res, next) {
    try {
      const receipt = await FundraiserService.completeTestPayment(req.params.id, req.body, req.user || null);
      return sendSuccess(res, receipt, 'Test payment completed');
    } catch (err) {
      next(err);
    }
  },

  async recoverRazorpayPayment(req, res, next) {
    try {
      const result = await FundraiserService.recoverRazorpayPayment(req.params.id, req.body.recovery_token, req.user || null);
      return sendSuccess(res, result, 'Payment verified and donation recorded');
    } catch (err) {
      next(err);
    }
  },

  async donate(req, res, next) {
    try {
      await FundraiserService.donate();
    } catch (err) {
      next(err);
    }
  },

  async getTotalRaised(req, res, next) {
    try {
      const total = await FundraiserService.getTotalRaised();
      return sendSuccess(res, { total }, 'Total raised retrieved');
    } catch (err) {
      next(err);
    }
  },
};

module.exports = FundraiserController;
