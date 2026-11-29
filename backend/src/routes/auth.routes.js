/**
 * Auth Routes
 */

const { Router } = require('express');
const AuthController = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const { signupRules, loginRules } = require('../validators/auth.validator');
const { publicLimiter, strictLimiter, faceLimiter } = require('../middleware/rateLimiter');

const router = Router();

router.post('/signup', publicLimiter, validate(signupRules), AuthController.signup);
router.post('/login', strictLimiter, validate(loginRules), AuthController.login);
router.post('/google', strictLimiter, AuthController.googleLogin);
router.post('/admin-login', strictLimiter, validate(loginRules), AuthController.adminLogin);

// Two-step admin authentication
router.post('/admin-login-step1', strictLimiter, validate(loginRules), AuthController.adminLoginStep1);
router.post('/admin-face-verify-code', faceLimiter, AuthController.verifyAdminFaceCode);
router.post('/admin-face-challenge', faceLimiter, AuthController.beginFaceChallenge);
router.post('/admin-face-frame', faceLimiter, AuthController.addFaceFrame);
router.post('/admin-login-step2', faceLimiter, AuthController.adminLoginStep2);
router.post('/admin-register-face', faceLimiter, AuthController.registerAdminFace);
router.post('/admin-recovery-email', faceLimiter, AuthController.emailAdminRecoveryCode);
router.post('/admin-recovery-login', faceLimiter, AuthController.recoverAdmin);
router.delete('/admin-face', faceLimiter, AuthController.deleteAdminFace);

module.exports = router;

