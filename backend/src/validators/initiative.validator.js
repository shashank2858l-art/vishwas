/**
 * Validation Rules for NGO Verification & Community Initiatives
 */

const { body, param } = require('express-validator');
const {
  INITIATIVE_TYPES,
  INITIATIVE_ACTION_TYPES,
  INITIATIVE_CATEGORIES,
  PARTICIPATION_TYPES,
  NGO_VERIFICATION_STATUS,
  INITIATIVE_STATUS,
} = require('../config/constants');

const applyNgoRules = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 150 }).withMessage('Organization name must be 2-150 characters'),
  body('registration_number')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 100 }).withMessage('Registration number must be at most 100 characters'),
  body('description')
    .trim()
    .isLength({ min: 15, max: 2000 }).withMessage('Description must be 15-2000 characters'),
  body('contact_email')
    .trim()
    .isEmail().withMessage('Valid organization email is required'),
  body('contact_phone')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ min: 7, max: 20 }).withMessage('Contact phone must be 7-20 characters'),
  body('city_state')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ min: 2, max: 120 }).withMessage('City/State must be 2-120 characters'),
  body('website')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isURL({ require_protocol: false }).withMessage('Website must be a valid URL'),
  body('focus_areas')
    .optional()
    .isArray({ max: 10 }).withMessage('Focus areas must be an array of at most 10 items'),
  body('proof_document_url')
    .optional({ nullable: true, checkFalsy: true })
    .isString().isLength({ max: 500 }),
];

const reviewNgoRules = [
  param('id').isUUID().withMessage('Invalid organization ID'),
  body('decision')
    .isIn([
      NGO_VERIFICATION_STATUS.VERIFIED,
      NGO_VERIFICATION_STATUS.REJECTED,
      NGO_VERIFICATION_STATUS.SUSPENDED,
    ])
    .withMessage('Decision must be verified, rejected, or suspended'),
  body('rejection_reason')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ max: 500 }).withMessage('Rejection reason must be at most 500 characters'),
];

function buildInitiativeRules(isOptional) {
  const isCreatePublish = (req) => Boolean(req?.body?.publish);

  return [
    body('title')
      .if((_, { req }) => !isOptional || req.body?.title !== undefined)
      .trim()
      .isLength({ min: 2, max: 180 }).withMessage('Title must be at least 2 characters')
      .custom((val, { req }) => {
        if ((!isOptional && isCreatePublish(req)) || (isOptional && isCreatePublish(req))) {
          if (String(val || '').trim().length < 5) {
            throw new Error('Title must be 5-180 characters when publishing');
          }
        }
        return true;
      }),
    isOptional
      ? body('type')
          .optional({ nullable: true })
          .isIn(INITIATIVE_TYPES).withMessage(`Type must be one of: ${INITIATIVE_TYPES.join(', ')}`)
      : body('type')
          .isIn(INITIATIVE_TYPES).withMessage(`Type must be one of: ${INITIATIVE_TYPES.join(', ')}`),
    body('action_type')
      .optional({ nullable: true, checkFalsy: true })
      .isIn(INITIATIVE_ACTION_TYPES)
      .withMessage(`Action type must be one of: ${INITIATIVE_ACTION_TYPES.join(', ')}`),
    isOptional
      ? body('category')
          .optional({ nullable: true })
          .isIn(INITIATIVE_CATEGORIES)
          .withMessage(`Category must be one of: ${INITIATIVE_CATEGORIES.join(', ')}`)
      : body('category')
          .isIn(INITIATIVE_CATEGORIES)
          .withMessage(`Category must be one of: ${INITIATIVE_CATEGORIES.join(', ')}`),
    body('description')
      .if((_, { req }) =>
        isCreatePublish(req)
          ? !isOptional || req.body?.description !== undefined
          : isOptional && req.body?.publish !== false && req.body?.description !== undefined && req.body?.description !== ''
      )
      .trim()
      .isLength({ min: 20, max: 5000 }).withMessage('Description must be 20-5000 characters'),
    body('objective')
      .if((_, { req }) =>
        isCreatePublish(req)
          ? !isOptional || req.body?.objective !== undefined
          : isOptional && req.body?.publish !== false && req.body?.objective !== undefined && req.body?.objective !== ''
      )
      .trim()
      .isLength({ min: 10, max: 1000 }).withMessage('Objective must be 10-1000 characters'),
    body('organization_name')
      .optional({ nullable: true, checkFalsy: true })
      .trim()
      .isLength({ min: 2, max: 150 }),
    body('location')
      .if((_, { req }) =>
        isCreatePublish(req)
          ? !isOptional || req.body?.location !== undefined
          : isOptional && req.body?.publish !== false && req.body?.location !== undefined && req.body?.location !== ''
      )
      .trim()
      .isLength({ min: 3, max: 300 }).withMessage('Location must be 3-300 characters'),
    body('latitude')
      .optional({ nullable: true, checkFalsy: true })
      .isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
    body('longitude')
      .optional({ nullable: true, checkFalsy: true })
      .isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
    body('starts_at')
      .if((_, { req }) => (isCreatePublish(req) ? !isOptional || Boolean(req.body?.starts_at) : Boolean(req.body?.starts_at)))
      .isISO8601().withMessage('Valid start date & time (ISO8601) is required'),
    body('expected_duration')
      .optional({ nullable: true, checkFalsy: true })
      .trim()
      .isLength({ max: 100 }),
    body('registration_deadline')
      .optional({ nullable: true, checkFalsy: true })
      .isISO8601().withMessage('Registration deadline must be a valid date'),
    body('volunteer_requirements')
      .optional({ nullable: true, checkFalsy: true })
      .trim()
      .isLength({ max: 1000 }),
    body('max_volunteers')
      .optional({ nullable: true, checkFalsy: true })
      .isInt({ min: 1, max: 100000 }).withMessage('Max volunteers must be a positive integer'),
    body('contact_info')
      .optional({ nullable: true, checkFalsy: true })
      .trim()
      .isLength({ max: 300 }),
    body('participation_instructions')
      .optional({ nullable: true, checkFalsy: true })
      .trim()
      .isLength({ max: 2000 }),
    body('related_complaint_id')
      .optional({ nullable: true, checkFalsy: true })
      .isUUID().withMessage('Related complaint ID must be a valid UUID'),
    body('publish')
      .optional()
      .isBoolean().withMessage('publish must be boolean'),
    body('media_urls')
      .optional()
      .isArray({ max: 6 }),
  ];
}

const createInitiativeRules = buildInitiativeRules(false);

const updateInitiativeRules = [
  param('id').isUUID().withMessage('Invalid initiative ID'),
  ...buildInitiativeRules(true),
];

const uuidIdRule = [param('id').isUUID().withMessage('Invalid initiative ID')];

const participateRules = [
  param('id').isUUID().withMessage('Invalid initiative ID'),
  body('participation_type')
    .optional()
    .isIn(PARTICIPATION_TYPES).withMessage('Participation type must be volunteer or supporter'),
  body('mobile_number')
    .customSanitizer((v) => String(v || '').replace(/[\s-]/g, '').replace(/^\+91/, ''))
    .matches(/^\d{10}$/).withMessage('Valid 10-digit mobile number is required'),
  body('share_name_publicly')
    .optional()
    .isBoolean().withMessage('share_name_publicly must be true or false'),
  body('note')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ max: 300 }),
];

const reviewParticipantRules = [
  param('id').isUUID().withMessage('Invalid initiative ID'),
  param('participantId').isUUID().withMessage('Invalid applicant ID'),
  body('decision')
    .isIn(['approved', 'rejected'])
    .withMessage('Decision must be approved or rejected'),
  body('note')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ max: 500 }).withMessage('Note must be at most 500 characters'),
];

const createUpdateRules = [
  param('id').isUUID().withMessage('Invalid initiative ID'),
  body('update_type')
    .optional()
    .isIn(['update', 'reminder', 'outcome']).withMessage('Invalid update_type'),
  body('title')
    .trim()
    .isLength({ min: 3, max: 160 }).withMessage('Update title must be 3-160 characters'),
  body('content')
    .trim()
    .isLength({ min: 5, max: 3000 }).withMessage('Update content must be 5-3000 characters'),
  body('media_urls').optional().isArray({ max: 6 }),
];

const completeInitiativeRules = [
  param('id').isUUID().withMessage('Invalid initiative ID'),
  body('outcome_summary')
    .trim()
    .isLength({ min: 10, max: 3000 }).withMessage('Outcome summary must be 10-3000 characters'),
  body('outcome_media_urls').optional().isArray({ max: 6 }),
];

const reportInitiativeRules = [
  param('id').isUUID().withMessage('Invalid initiative ID'),
  body('reason')
    .trim()
    .isLength({ min: 3, max: 200 }).withMessage('Reason must be 3-200 characters'),
  body('details')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ max: 1000 }),
];

const moderateInitiativeRules = [
  param('id').isUUID().withMessage('Invalid initiative ID'),
  body('decision')
    .isIn([
      INITIATIVE_STATUS.APPROVED,
      INITIATIVE_STATUS.REJECTED,
      INITIATIVE_STATUS.FLAGGED,
    ])
    .withMessage('Decision must be approved, rejected, or flagged'),
  body('moderation_note')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ max: 500 }),
];

module.exports = {
  applyNgoRules,
  reviewNgoRules,
  createInitiativeRules,
  updateInitiativeRules,
  uuidIdRule,
  participateRules,
  reviewParticipantRules,
  createUpdateRules,
  completeInitiativeRules,
  reportInitiativeRules,
  moderateInitiativeRules,
};
