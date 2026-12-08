/**
 * Admin Routes
 */

const { Router } = require('express');
const AdminController = require('../controllers/admin.controller');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { assignRules, resolveRules } = require('../validators/admin.validator');
const { reviewNgoRules, moderateInitiativeRules, reviewParticipantRules } = require('../validators/initiative.validator');
const { reviewFundraiserRules, collectFundraiserRules, fundraiserVisibilityRules } = require('../validators/fundraiser.validator');
const { faceLimiter } = require('../middleware/rateLimiter');

const router = Router();

// All admin routes require admin role
router.use(authenticate, authorize('admin'));

router.get('/dashboard-stats', AdminController.getDashboardStats);
router.get('/assignees', AdminController.getAssignees);
router.get('/queues', AdminController.getQueues);

// AI Moderation Queues
router.get('/pending-verification', AdminController.getPendingVerification);
router.get('/critical-alerts', AdminController.getCriticalAlerts);
router.get('/spam-rejected', AdminController.getSpamRejected);

// Admin Actions
router.post('/approve/:id', AdminController.approveComplaint);
router.post('/reject/:id', AdminController.rejectComplaint);
router.post('/assign/:complaintId', validate(assignRules), AdminController.assignComplaint);
router.post('/resolve/:complaintId', validate(resolveRules), AdminController.resolveComplaint);

// Admin Face Security (requires verified admin session)
router.get('/face-status', AdminController.getFaceStatus);
router.post('/face-code', faceLimiter, AdminController.issueFaceCode);

// NGO Verification & Community Initiative Moderation
router.get('/ngos', AdminController.listNgos);
router.post('/ngos/:id/review', validate(reviewNgoRules), AdminController.reviewNgo);
router.get('/initiatives', AdminController.listInitiatives);
router.post('/initiatives/:id/moderate', validate(moderateInitiativeRules), AdminController.moderateInitiative);
router.post('/initiatives/:id/participants/:participantId/review', validate(reviewParticipantRules), AdminController.reviewInitiativeParticipant);

// Charity Funds & Verified Razorpay Donations
router.get('/fundraisers', AdminController.listFundraisers);
router.post('/fundraisers/:id/review', validate(reviewFundraiserRules), AdminController.reviewFundraiser);
router.post('/fundraisers/:id/collect', validate(collectFundraiserRules), AdminController.markFundraiserCollected);
router.patch('/fundraisers/:id/visibility', validate(fundraiserVisibilityRules), AdminController.setFundraiserVisibility);
router.get('/donations', AdminController.listDonations);

module.exports = router;
