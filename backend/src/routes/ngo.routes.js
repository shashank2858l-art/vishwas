/**
 * NGO Routes — Verification application & verified NGO directory endpoints.
 */

const { Router } = require('express');
const multer = require('multer');
const NgoController = require('../controllers/ngo.controller');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { publicLimiter } = require('../middleware/rateLimiter');
const { applyNgoRules } = require('../validators/initiative.validator');
const env = require('../config/env');

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxFileSizeMB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} not allowed`), false);
    }
  },
});

router.get('/verified', publicLimiter, NgoController.listVerified);
router.get('/me', authenticate, NgoController.getMe);
router.post('/apply', authenticate, validate(applyNgoRules), NgoController.apply);
router.post('/upload-proof', authenticate, upload.single('document'), NgoController.uploadProof);

module.exports = router;
