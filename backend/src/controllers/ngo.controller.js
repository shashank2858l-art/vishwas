/**
 * NGO Controller — Handlers for NGO verification & profile routes.
 */

const NgoService = require('../services/ngo.service');
const UploadService = require('../services/upload.service');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

const NgoController = {
  async apply(req, res, next) {
    try {
      const org = await NgoService.applyForVerification(req.user, req.body);
      return sendSuccess(res, org, 'NGO verification application submitted', 201);
    } catch (err) {
      next(err);
    }
  },

  async getMe(req, res, next) {
    try {
      const org = await NgoService.getMyOrganization(req.user.id);
      return sendSuccess(res, org, 'NGO profile retrieved');
    } catch (err) {
      next(err);
    }
  },

  async listVerified(req, res, next) {
    try {
      const orgs = await NgoService.listVerifiedOrganizations();
      return sendSuccess(res, orgs, 'Verified NGOs retrieved');
    } catch (err) {
      next(err);
    }
  },

  async uploadProof(req, res, next) {
    try {
      if (!req.file) {
        throw AppError.badRequest('Proof document file is required');
      }
      const url = await UploadService.uploadFile(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype
      );
      const org = await NgoService.attachProofDocument(req.user.id, url);
      return sendSuccess(res, org, 'Proof document uploaded');
    } catch (err) {
      next(err);
    }
  },
};

module.exports = NgoController;
