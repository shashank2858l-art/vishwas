/**
 * NGO Service — Business logic for NGO verification applications & profiles.
 */

const NgoOrganizationModel = require('../models/ngoOrganization.model');
const UserModel = require('../models/user.model');
const AuditLogModel = require('../models/auditLog.model');
const { NGO_VERIFICATION_STATUS, ROLES, AUDIT_ACTIONS } = require('../config/constants');
const AppError = require('../utils/AppError');

const PUBLIC_ORG_FIELDS = (org) => ({
  id: org.id,
  name: org.name,
  description: org.description,
  focus_areas: org.focus_areas || [],
  website: org.website || null,
  city_state: org.city_state || null,
  verification_status: org.verification_status,
  verified_at: org.verified_at || null,
});

const NgoService = {
  /**
   * Apply for NGO verification or update a pending/rejected application.
   * Verified NGOs updating identity fields are re-queued for verification.
   */
  async applyForVerification(user, payload) {
    const existing = await NgoOrganizationModel.findByUserId(user.id);
    const fields = {
      name: payload.name.trim(),
      registration_number: payload.registration_number?.trim() || null,
      description: payload.description.trim(),
      focus_areas: Array.isArray(payload.focus_areas) ? payload.focus_areas.filter(Boolean) : [],
      website: payload.website?.trim() || null,
      contact_email: payload.contact_email.trim(),
      contact_phone: payload.contact_phone?.trim() || null,
      city_state: payload.city_state?.trim() || null,
      proof_document_url: payload.proof_document_url?.trim() || existing?.proof_document_url || null,
    };

    let org;
    if (existing) {
      const identityChanged =
        existing.verification_status === NGO_VERIFICATION_STATUS.VERIFIED &&
        (existing.name !== fields.name ||
          (existing.registration_number || null) !== fields.registration_number);

      const nextStatus =
        existing.verification_status === NGO_VERIFICATION_STATUS.VERIFIED && !identityChanged
          ? NGO_VERIFICATION_STATUS.VERIFIED
          : NGO_VERIFICATION_STATUS.PENDING;

      org = await NgoOrganizationModel.update(existing.id, {
        ...fields,
        verification_status: nextStatus,
        rejection_reason: nextStatus === NGO_VERIFICATION_STATUS.PENDING ? null : existing.rejection_reason,
      });
    } else {
      org = await NgoOrganizationModel.create({
        user_id: user.id,
        ...fields,
        verification_status: NGO_VERIFICATION_STATUS.PENDING,
      });
    }

    await AuditLogModel.create({
      action: AUDIT_ACTIONS.NGO_APPLIED,
      actor: user.id,
      metadata: {
        ngo_id: org.id,
        name: org.name,
        verification_status: org.verification_status,
      },
    });

    return org;
  },

  /**
   * Attach an uploaded proof document URL to the user's NGO application.
   */
  async attachProofDocument(userId, proofUrl) {
    const existing = await NgoOrganizationModel.findByUserId(userId);
    if (!existing) {
      throw AppError.notFound('Submit an NGO verification application before uploading proof documents');
    }

    return NgoOrganizationModel.update(existing.id, {
      proof_document_url: proofUrl,
    });
  },

  /**
   * Return current user's NGO organization profile, if any.
   */
  async getMyOrganization(userId) {
    return NgoOrganizationModel.findByUserId(userId);
  },

  /**
   * Public list of verified NGOs (no private contact details).
   */
  async listVerifiedOrganizations() {
    const orgs = await NgoOrganizationModel.list({
      verification_status: NGO_VERIFICATION_STATUS.VERIFIED,
    });
    return orgs.map(PUBLIC_ORG_FIELDS);
  },

  /**
   * Admin list of NGO applications filtered by optional verification_status.
   */
  async adminListOrganizations(status) {
    const filters = {};
    if (status && Object.values(NGO_VERIFICATION_STATUS).includes(status)) {
      filters.verification_status = status;
    }
    return NgoOrganizationModel.list(filters);
  },

  /**
   * Admin approves, rejects, or suspends an NGO organization application.
   */
  async adminReviewOrganization(orgId, decision, rejectionReason, adminId) {
    const org = await NgoOrganizationModel.findById(orgId);
    if (!org) {
      throw AppError.notFound('NGO organization application not found');
    }

    if (
      (decision === NGO_VERIFICATION_STATUS.REJECTED || decision === NGO_VERIFICATION_STATUS.SUSPENDED) &&
      (!rejectionReason || rejectionReason.trim().length < 5)
    ) {
      throw AppError.badRequest('A reason (at least 5 characters) is required when rejecting or suspending an NGO');
    }

    const updates = {
      verification_status: decision,
      verified_by: adminId,
      verified_at: decision === NGO_VERIFICATION_STATUS.VERIFIED ? new Date().toISOString() : null,
      rejection_reason:
        decision === NGO_VERIFICATION_STATUS.VERIFIED ? null : rejectionReason.trim(),
    };

    const updatedOrg = await NgoOrganizationModel.update(orgId, updates);

    // Keep users.role aligned with NGO verification without overriding admin/validator roles
    const owner = await UserModel.findById(org.user_id);
    if (owner && owner.role !== ROLES.ADMIN && owner.role !== ROLES.VALIDATOR) {
      const targetRole =
        decision === NGO_VERIFICATION_STATUS.VERIFIED ? ROLES.NGO : ROLES.CITIZEN;
      if (owner.role !== targetRole) {
        await UserModel.updateRole(owner.id, targetRole);
      }
    }

    await AuditLogModel.create({
      action: AUDIT_ACTIONS.NGO_REVIEWED,
      actor: adminId,
      metadata: {
        ngo_id: orgId,
        decision,
        rejection_reason: updates.rejection_reason,
      },
    });

    return updatedOrg;
  },
};

module.exports = NgoService;
