/**
 * Application Constants
 * Single source of truth for enums, thresholds, and defaults.
 */

/** Complaint status flow — ordered by lifecycle progression */
const COMPLAINT_STATUS = {
  SUBMITTED: 'submitted',
  VERIFIED: 'verified',
  ASSIGNED: 'assigned',
  UNDER_REVIEW: 'under_review',
  ACTION_TAKEN: 'action_taken',
  RESOLVED: 'resolved',
  ESCALATED: 'escalated',
  REJECTED: 'rejected',
};

/** Valid status values as array (for validation) */
const VALID_STATUSES = Object.values(COMPLAINT_STATUS);

/** Allowed status transitions — maps current status to array of valid next statuses */
const STATUS_TRANSITIONS = {
  [COMPLAINT_STATUS.SUBMITTED]: [COMPLAINT_STATUS.VERIFIED, COMPLAINT_STATUS.ESCALATED, COMPLAINT_STATUS.REJECTED],
  [COMPLAINT_STATUS.VERIFIED]: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.ESCALATED],
  [COMPLAINT_STATUS.ASSIGNED]: [COMPLAINT_STATUS.UNDER_REVIEW, COMPLAINT_STATUS.ESCALATED],
  [COMPLAINT_STATUS.UNDER_REVIEW]: [COMPLAINT_STATUS.ACTION_TAKEN, COMPLAINT_STATUS.ESCALATED],
  [COMPLAINT_STATUS.ACTION_TAKEN]: [COMPLAINT_STATUS.RESOLVED, COMPLAINT_STATUS.ESCALATED],
  [COMPLAINT_STATUS.RESOLVED]: [],
  [COMPLAINT_STATUS.ESCALATED]: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.UNDER_REVIEW],
  [COMPLAINT_STATUS.REJECTED]: [COMPLAINT_STATUS.SUBMITTED], // Allow resubmission
};

/** User roles */
const ROLES = {
  CITIZEN: 'citizen',
  ADMIN: 'admin',
  NGO: 'ngo',
  VALIDATOR: 'validator',
};

const VALID_ROLES = Object.values(ROLES);

/** Complaint categories */
const CATEGORIES = [
  'water',
  'roads',
  'sanitation',
  'harassment',
  'corruption',
  'ration',
  'safety',
  'abuse',
  'other',
];

/** Complaint priorities */
const PRIORITIES = ['low', 'medium', 'high', 'critical'];

/** AI Publish decisions */
const PUBLISH_DECISIONS = {
  AUTO_PUBLISH: 'auto_publish',
  PENDING_REVIEW: 'pending_review',
  REJECTED: 'rejected',
  DUPLICATE: 'duplicate',
};

/** Department routing map */
const DEPARTMENTS = {
  water: 'Municipal Water Board',
  roads: 'Roads & Transport Department',
  sanitation: 'Sanitation & Public Health',
  harassment: 'Women & Child Welfare / Police',
  corruption: 'Anti-Corruption Bureau',
  ration: 'Food & Civil Supplies',
  safety: 'Police / Emergency Services',
  abuse: 'Women & Child Welfare',
  other: 'District Administration',
};

/** Safety keywords — trigger critical priority + pending_review */
const SAFETY_KEYWORDS = [
  'assault', 'kidnapping', 'kidnap', 'domestic violence', 'theft', 'rape',
  'child abuse', 'murder', 'riot', 'fire', 'arson', 'bomb', 'explosion',
  'stabbing', 'shooting', 'acid attack', 'molestation', 'trafficking',
  'suicide', 'hostage', 'armed', 'weapon', 'gun', 'knife attack',
  'gang', 'extortion', 'blackmail', 'death threat', 'missing child',
  'missing person', 'drowning', 'collapsed building', 'gas leak',
];

/** Validation types */
const VALIDATION_TYPES = {
  SUPPORT_VOTE: 'support_vote',
  TRUSTED_VERIFY: 'trusted_verify',
};

const VALID_VALIDATION_TYPES = Object.values(VALIDATION_TYPES);

/** Pagination defaults */
const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
};

/** Audit log actions */
const AUDIT_ACTIONS = {
  COMPLAINT_CREATED: 'complaint_created',
  COMPLAINT_UPDATED: 'complaint_updated',
  COMPLAINT_ESCALATED: 'complaint_escalated',
  STATUS_CHANGED: 'status_changed',
  COMPLAINT_ASSIGNED: 'complaint_assigned',
  COMPLAINT_RESOLVED: 'complaint_resolved',
  COMPLAINT_REJECTED: 'complaint_rejected',
  COMPLAINT_APPROVED: 'complaint_approved',
  VOTE_ADDED: 'vote_added',
  VERIFICATION_ADDED: 'verification_added',
  PROOF_UPLOADED: 'proof_uploaded',
  AI_PROCESSED: 'ai_processed',
  AI_MODERATED: 'ai_moderated',
  TIMELINE_ENTRY_ADDED: 'timeline_entry_added',
  NGO_APPLIED: 'ngo_applied',
  NGO_REVIEWED: 'ngo_reviewed',
  INITIATIVE_CREATED: 'initiative_created',
  INITIATIVE_PUBLISHED: 'initiative_published',
  INITIATIVE_MODERATED: 'initiative_moderated',
  INITIATIVE_COMPLETED: 'initiative_completed',
  INITIATIVE_REPORTED: 'initiative_reported',
  INITIATIVE_PARTICIPANT_REVIEWED: 'initiative_participant_reviewed',
  FUNDRAISER_CREATED: 'fundraiser_created',
  FUNDRAISER_REVIEWED: 'fundraiser_reviewed',
  FUNDRAISER_COLLECTED: 'fundraiser_collected',
  FUNDRAISER_VISIBILITY_CHANGED: 'fundraiser_visibility_changed',
  DONATION_VERIFIED: 'donation_verified',
};

/** Fundraiser / Charity campaign statuses */
const FUNDRAISER_STATUS = {
  PENDING_APPROVAL: 'pending_approval',
  ACTIVE: 'active',
  GOAL_REACHED: 'goal_reached',
  COLLECTED: 'collected',
  COMPLETED: 'completed',
  REJECTED: 'rejected',
  CLOSED: 'closed',
};

/** Community initiatives & NGO verification enums */
const NGO_VERIFICATION_STATUS = {
  PENDING: 'pending',
  VERIFIED: 'verified',
  REJECTED: 'rejected',
  SUSPENDED: 'suspended',
};

const INITIATIVE_TYPES = ['event', 'campaign'];

const INITIATIVE_ACTION_TYPES = [
  // Community Service Events
  'cleaning_drive',
  'waste_management',
  'drainage_cleanup',
  'tree_plantation',
  'neighborhood_improvement',
  'awareness_drive',
  // Peaceful Civic Campaigns & Public Actions
  'peaceful_protest',
  'candlelight_vigil',
  'solidarity_gathering',
  'petition_drive',
  'peaceful_march',
  'public_meeting',
];

const INITIATIVE_CATEGORIES = [
  'sanitation',
  'environment',
  'water',
  'roads',
  'safety',
  'accountability',
  'rights',
  'health',
  'education',
  'community',
  'other',
];

const INITIATIVE_STATUS = {
  DRAFT: 'draft',
  PENDING_REVIEW: 'pending_review',
  APPROVED: 'approved',
  FLAGGED: 'flagged',
  REJECTED: 'rejected',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

const PARTICIPATION_TYPES = ['volunteer', 'supporter'];

/** Disallowed violent / vigilante / doxxing phrases for civic safety */
const UNSAFE_INITIATIVE_PATTERNS = [
  /\b(kill|lynch|murder|bomb|arson|burn down|riot|attack with|bring weapons|vigilante)\b/i,
  /\b(hack|doxx|leak home address|target family|destroy property)\b/i,
];

/** Genuineness score weights */
const GENUINENESS_WEIGHTS = {
  SUPPORT_VOTE: 1,
  TRUSTED_VERIFY: 5,
};

module.exports = {
  COMPLAINT_STATUS,
  VALID_STATUSES,
  STATUS_TRANSITIONS,
  ROLES,
  VALID_ROLES,
  CATEGORIES,
  PRIORITIES,
  PUBLISH_DECISIONS,
  DEPARTMENTS,
  SAFETY_KEYWORDS,
  VALIDATION_TYPES,
  VALID_VALIDATION_TYPES,
  PAGINATION,
  AUDIT_ACTIONS,
  GENUINENESS_WEIGHTS,
  NGO_VERIFICATION_STATUS,
  INITIATIVE_TYPES,
  INITIATIVE_ACTION_TYPES,
  INITIATIVE_CATEGORIES,
  INITIATIVE_STATUS,
  PARTICIPATION_TYPES,
  UNSAFE_INITIATIVE_PATTERNS,
  FUNDRAISER_STATUS,
};

