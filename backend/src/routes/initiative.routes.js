/**
 * Initiative Routes — Community service events, peaceful civic campaigns,
 * volunteering, updates, issue linking, and citizen reporting.
 */

const { Router } = require('express');
const multer = require('multer');
const { param } = require('express-validator');
const InitiativeController = require('../controllers/initiative.controller');
const { authenticate, optionalAuthenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { publicLimiter } = require('../middleware/rateLimiter');
const {
  createInitiativeRules,
  updateInitiativeRules,
  uuidIdRule,
  participateRules,
  createUpdateRules,
  completeInitiativeRules,
  reportInitiativeRules,
} = require('../validators/initiative.validator');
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

// Public & optional-auth browse routes
router.get('/', publicLimiter, optionalAuthenticate, InitiativeController.list);
router.get(
  '/by-complaint/:complaintId',
  publicLimiter,
  optionalAuthenticate,
  validate([param('complaintId').isUUID().withMessage('Invalid complaint ID')]),
  InitiativeController.listByComplaint
);

// Authenticated citizen/NGO routes (must precede /:id)
router.get('/my-participation', authenticate, InitiativeController.myParticipation);
router.get('/my-initiatives', authenticate, InitiativeController.listMine);

// Single detail route
router.get('/:id', publicLimiter, optionalAuthenticate, validate(uuidIdRule), InitiativeController.getById);

// NGO/Admin authoring routes (further verified inside service)
router.post('/', authenticate, authorize('ngo', 'admin'), validate(createInitiativeRules), InitiativeController.create);
router.put('/:id', authenticate, authorize('ngo', 'admin'), validate(updateInitiativeRules), InitiativeController.update);
router.post('/:id/publish', authenticate, authorize('ngo', 'admin'), validate(uuidIdRule), InitiativeController.publish);
router.post('/:id/upload-media', authenticate, authorize('ngo', 'admin'), validate(uuidIdRule), upload.array('files', 5), InitiativeController.uploadMedia);
router.post('/:id/updates', authenticate, authorize('ngo', 'admin'), validate(createUpdateRules), InitiativeController.postUpdate);
router.post('/:id/complete', authenticate, authorize('ngo', 'admin'), validate(completeInitiativeRules), InitiativeController.complete);

// Citizen participation & safety reporting routes
router.post('/:id/participate', authenticate, validate(participateRules), InitiativeController.participate);
router.delete('/:id/participate', authenticate, validate(uuidIdRule), InitiativeController.withdraw);
router.post('/:id/report', publicLimiter, optionalAuthenticate, validate(reportInitiativeRules), InitiativeController.report);

module.exports = router;
