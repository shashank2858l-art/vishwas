/**
 * Auth Controller — Thin handler layer for authentication routes.
 */

const AuthService = require('../services/auth.service');
const FaceService = require('../services/face.service');
const { sendSuccess } = require('../utils/response');

const AuthController = {
  async signup(req, res, next) {
    try {
      const result = await AuthService.signup(req.body);
      return sendSuccess(res, result, 'Account created successfully', 201);
    } catch (err) {
      next(err);
    }
  },

  async login(req, res, next) {
    try {
      const { email, password } = req.body;
      const result = await AuthService.login(email, password);
      return sendSuccess(res, result, 'Login successful');
    } catch (err) {
      next(err);
    }
  },

  async googleLogin(req, res, next) {
    try {
      const { token } = req.body;
      if (!token) {
        return res.status(400).json({ status: 'error', message: 'Token is required' });
      }
      const result = await AuthService.googleLogin(token);
      return sendSuccess(res, result, 'Google login successful');
    } catch (err) {
      next(err);
    }
  },

  async adminLogin(req, res, next) {
    try {
      const { email, password } = req.body;
      const result = await AuthService.adminLogin(email, password);
      return sendSuccess(res, result, 'Admin login successful');
    } catch (err) {
      next(err);
    }
  },

  /** Step 1: Validate admin credentials, return temp token */
  async adminLoginStep1(req, res, next) {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ success: false, message: 'Email and password are required' });
      }
      const result = await AuthService.adminLoginStep1(email, password);
      return sendSuccess(res, result, 'Step 1 passed. Proceed to face verification.');
    } catch (err) {
      next(err);
    }
  },

  async adminLoginStep2(req, res, next) {
    try {
      const { tempToken, challengeId } = req.body;
      const result = await AuthService.adminLoginStep2(tempToken, challengeId);
      return sendSuccess(res, result, 'Face verified. Admin login complete.');
    } catch (err) {
      next(err);
    }
  },

  async verifyAdminFaceCode(req, res, next) {
    try {
      const { tempToken, purpose, code } = req.body;
      return sendSuccess(res, await FaceService.verifyCode(tempToken, purpose, code), 'Code verified.');
    } catch (err) {
      next(err);
    }
  },

  async beginFaceChallenge(req, res, next) {
    try {
      const { tempToken, purpose, consent, code } = req.body;
      return sendSuccess(res, await FaceService.begin(tempToken, purpose, consent, code));
    } catch (err) {
      next(err);
    }
  },

  async addFaceFrame(req, res, next) {
    try {
      const { tempToken, challengeId, faceImage } = req.body;
      return sendSuccess(res, await FaceService.addFrame(tempToken, challengeId, faceImage), 'Face detected.');
    } catch (err) {
      next(err);
    }
  },

  async registerAdminFace(req, res, next) {
    try {
      const { tempToken, challengeId, consent, code } = req.body;
      const result = await AuthService.registerAdminFace(tempToken, challengeId, consent, code);
      return sendSuccess(res, result, 'Face registered successfully');
    } catch (err) {
      next(err);
    }
  },

  async emailAdminRecoveryCode(req, res, next) {
    try {
      const { tempToken } = req.body;
      const result = await FaceService.emailRecoveryCode(tempToken);
      return sendSuccess(res, result, 'Recovery code sent.');
    } catch (err) {
      next(err);
    }
  },

  async recoverAdmin(req, res, next) {
    try {
      const { tempToken, code } = req.body;
      return sendSuccess(res, await AuthService.recoverAdmin(tempToken, code), 'Admin recovery sign-in complete.');
    } catch (err) {
      next(err);
    }
  },

  async deleteAdminFace(req, res, next) {
    try {
      const { tempToken, code } = req.body;
      await FaceService.deleteEnrollment(tempToken, code);
      return sendSuccess(res, null, 'Face enrollment deleted. Sign in again.');
    } catch (err) {
      next(err);
    }
  },
};

module.exports = AuthController;
