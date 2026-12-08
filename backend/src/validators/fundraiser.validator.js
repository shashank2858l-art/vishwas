/**
 * Validation Rules for Fundraisers & Razorpay Charity Donations
 */

const { body, param } = require('express-validator');

const createFundraiserRules = [
  body('title')
    .trim()
    .isLength({ min: 3, max: 160 }).withMessage('Campaign title must be 3-160 characters'),
  body('description')
    .trim()
    .isLength({ min: 10, max: 3000 }).withMessage('Description must be 10-3000 characters'),
  body('category')
    .optional()
    .isIn(['medical', 'education', 'disaster', 'legal', 'housing', 'community', 'relief', 'loan', 'other'])
    .withMessage('Invalid fundraiser category'),
  body('goal_amount')
    .isInt({ min: 1, max: 100000000 }).withMessage('Goal amount must be at least ₹1'),
];

const createOrderRules = [
  param('id').isUUID().withMessage('Invalid fundraiser ID'),
  body('amount')
    .isInt({ min: 1, max: 10000000 }).withMessage('Donation amount must be at least ₹1'),
  body('donor_name')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 100 }).withMessage('Donor name must be at most 100 characters'),
];

const completeTestPaymentRules = [
  ...createOrderRules,
  body('request_id').isUUID(4).withMessage('Invalid test checkout reference'),
];

const verifyPaymentRules = [
  param('id').isUUID().withMessage('Invalid fundraiser ID'),
  body('razorpay_order_id')
    .trim()
    .notEmpty().withMessage('Razorpay order ID is required'),
  body('razorpay_payment_id')
    .trim()
    .notEmpty().withMessage('Razorpay payment ID is required'),
  body('razorpay_signature')
    .trim()
    .notEmpty().withMessage('Razorpay signature is required'),
  body('donor_name')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 100 }).withMessage('Donor name must be at most 100 characters'),
];

const recoverPaymentRules = [
  param('id').isUUID().withMessage('Invalid fundraiser ID'),
  body('recovery_token').isString().isLength({ min: 1, max: 1024 }).withMessage('Checkout reference is required'),
];

const reviewFundraiserRules = [
  param('id').isUUID().withMessage('Invalid fundraiser ID'),
  body('decision')
    .isIn(['approved', 'rejected']).withMessage('Decision must be approved or rejected'),
  body('rejection_reason')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ min: 3, max: 500 }).withMessage('Rejection reason must be 3-500 characters'),
];

const fundraiserVisibilityRules = [
  param('id').isUUID().withMessage('Invalid fundraiser ID'),
  body('visible').custom(value => typeof value === 'boolean').withMessage('Visible must be true or false'),
];

const collectFundraiserRules = [
  param('id').isUUID().withMessage('Invalid fundraiser ID'),
  body('collection_note')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ max: 500 }).withMessage('Collection note must be at most 500 characters'),
];

module.exports = {
  createFundraiserRules,
  createOrderRules,
  completeTestPaymentRules,
  verifyPaymentRules,
  recoverPaymentRules,
  reviewFundraiserRules,
  collectFundraiserRules,
  fundraiserVisibilityRules,
};
