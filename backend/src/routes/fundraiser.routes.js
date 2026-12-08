/**
 * Fundraiser Routes — Community support fundraiser & Razorpay donation endpoints.
 */

const { Router } = require('express');
const multer = require('multer');
const FundraiserController = require('../controllers/fundraiser.controller');
const { authenticate, optionalAuthenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  createFundraiserRules,
  createOrderRules,
  completeTestPaymentRules,
  verifyPaymentRules,
  recoverPaymentRules,
} = require('../validators/fundraiser.validator');
const env = require('../config/env');

const router = Router();

// Multer config — memory storage for Supabase upload
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxFileSizeMB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} not allowed`), false);
    }
  },
});

// Public & user-history routes (declared before /:id)
router.get('/', FundraiserController.list);
router.get('/total-raised', FundraiserController.getTotalRaised);
router.get('/my-donations', authenticate, FundraiserController.myDonations);
router.get('/my-requests', authenticate, FundraiserController.myRequests);
router.get('/:id', FundraiserController.getById);

// Authenticated campaign creation & media upload
router.post('/', authenticate, validate(createFundraiserRules), FundraiserController.create);
router.post('/:id/upload-image', authenticate, upload.single('image'), FundraiserController.uploadImage);

// Razorpay verified checkout flow
router.post('/:id/razorpay/order', optionalAuthenticate, validate(createOrderRules), FundraiserController.createRazorpayOrder);
router.post('/:id/razorpay/verify', optionalAuthenticate, validate(verifyPaymentRules), FundraiserController.verifyRazorpayPayment);

router.post('/:id/razorpay/recover', optionalAuthenticate, validate(recoverPaymentRules), FundraiserController.recoverRazorpayPayment);

router.post('/:id/razorpay/test-complete', optionalAuthenticate, validate(completeTestPaymentRules), FundraiserController.completeTestPayment);

// Legacy unverified donation endpoint disabled (returns 410)
router.post('/:id/donate', FundraiserController.donate);

module.exports = router;
