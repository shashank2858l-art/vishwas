/**
 * Community Initiative Service — Events, peaceful civic campaigns, volunteer
 * participation, issue linking, updates, reminders, and admin moderation.
 */

const NgoOrganizationModel = require('../models/ngoOrganization.model');
const CommunityInitiativeModel = require('../models/communityInitiative.model');
const ComplaintModel = require('../models/complaint.model');
const AuditLogModel = require('../models/auditLog.model');
const { supabaseAdmin } = require('../config/supabase');
const {
  ROLES,
  NGO_VERIFICATION_STATUS,
  INITIATIVE_STATUS,
  UNSAFE_INITIATIVE_PATTERNS,
  AUDIT_ACTIONS,
} = require('../config/constants');
const AppError = require('../utils/AppError');

const PUBLIC_STATUSES = [INITIATIVE_STATUS.APPROVED, INITIATIVE_STATUS.COMPLETED];
const AUTO_FLAG_REPORT_THRESHOLD = 2;

const LAWFUL_CAMPAIGN_NOTICE =
  'This campaign represents a peaceful, lawful civic gathering organized through VISHWAS. All public actions must follow local safety regulations, avoid harassment or vigilantism, and treat unverified allegations as pending formal due process.';

function assertSafeContent(fields) {
  const combined = [
    fields.title,
    fields.description,
    fields.objective,
    fields.participation_instructions,
  ]
    .filter(Boolean)
    .join('\n');

  if (UNSAFE_INITIATIVE_PATTERNS.some((pattern) => pattern.test(combined))) {
    throw AppError.badRequest(
      'Initiatives must promote peaceful, lawful civic participation and cannot contain threats, violence, or private personal data.'
    );
  }
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Number((earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

function isMissingSchemaError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find the table');
}

function buildComplaintSummary(c) {
  if (!c) return null;
  return {
    id: c.id,
    complaint_code: c.complaint_code,
    title: c.title,
    category: c.category,
    priority: c.priority,
    status: c.status,
    location: c.location || null,
    genuineness_score: c.genuineness_score || 0,
    created_at: c.created_at,
  };
}

async function fetchUserNames(userIds) {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (uniqueIds.length === 0) return {};

  const { data, error } = await supabaseAdmin
    .from('users')
    .select('id, name')
    .in('id', uniqueIds);

  if (error) return {};
  return Object.fromEntries((data || []).map((u) => [u.id, u.name]));
}

async function fetchComplaintSummaries(complaintIds) {
  const uniqueIds = [...new Set(complaintIds.filter(Boolean))];
  if (uniqueIds.length === 0) return {};

  const { data, error } = await supabaseAdmin
    .from('complaints')
    .select('id, complaint_code, title, category, priority, status, location, genuineness_score, created_at')
    .in('id', uniqueIds);

  if (error) return {};
  return Object.fromEntries((data || []).map((c) => [c.id, buildComplaintSummary(c)]));
}

async function resolveVerifiedOrganizationForAuthor(user) {
  let org = await NgoOrganizationModel.findByUserId(user.id);

  if (org && org.verification_status === NGO_VERIFICATION_STATUS.VERIFIED) {
    return org;
  }

  // Verified platform admins can publish civic drives without a separate manual approval loop
  if (user.role === ROLES.ADMIN) {
    if (!org) {
      org = await NgoOrganizationModel.create({
        user_id: user.id,
        name: `${user.name} (VISHWAS Civic Desk)`,
        description: 'Verified platform civic coordination office.',
        focus_areas: ['community', 'sanitation', 'accountability'],
        contact_email: user.email,
        verification_status: NGO_VERIFICATION_STATUS.VERIFIED,
        verified_by: user.id,
        verified_at: new Date().toISOString(),
      });
    } else if (org.verification_status !== NGO_VERIFICATION_STATUS.VERIFIED) {
      org = await NgoOrganizationModel.update(org.id, {
        verification_status: NGO_VERIFICATION_STATUS.VERIFIED,
        verified_by: user.id,
        verified_at: new Date().toISOString(),
      });
    }
    return org;
  }

  throw AppError.forbidden(
    'Only verified NGO organizations can create or publish community initiatives. Apply for verification first.'
  );
}

async function assertRelatedComplaintExists(complaintId) {
  if (!complaintId) return null;
  const complaint = await ComplaintModel.findById(complaintId);
  if (!complaint) {
    throw AppError.badRequest('Linked community complaint was not found');
  }
  return complaint;
}

const ACTIVE_PARTICIPANT_STATUSES = ['registered', 'approved', 'attended'];

function normalizeMobile(raw) {
  return String(raw || '').replace(/[\s-]/g, '').replace(/^\+91/, '');
}

async function enrichInitiatives(initiatives, currentUser = null, options = {}) {
  if (!initiatives || initiatives.length === 0) return [];

  const initiativeIds = initiatives.map((i) => i.id);
  const ngoIds = [...new Set(initiatives.map((i) => i.ngo_id).filter(Boolean))];
  const complaintIds = [...new Set(initiatives.map((i) => i.related_complaint_id).filter(Boolean))];

  const [orgs, participants, updates, complaintsMap] = await Promise.all([
    NgoOrganizationModel.findByIds(ngoIds),
    CommunityInitiativeModel.listParticipantsByInitiativeIds(initiativeIds),
    CommunityInitiativeModel.listUpdatesByInitiativeIds(initiativeIds),
    fetchComplaintSummaries(complaintIds),
  ]);

  const orgsMap = Object.fromEntries(orgs.map((o) => [o.id, o]));
  const reportsMap = options.includeReports
    ? await CommunityInitiativeModel.listReportsByInitiativeIds(initiativeIds).then((rows) => {
        const grouped = {};
        for (const r of rows) {
          grouped[r.initiative_id] = grouped[r.initiative_id] || [];
          grouped[r.initiative_id].push(r);
        }
        return grouped;
      })
    : {};

  const participantUserIds = options.includeParticipants
    ? participants.map((p) => p.user_id)
    : [];
  const namesMap = await fetchUserNames(participantUserIds);

  const userLat = Number.isFinite(options.lat) ? options.lat : null;
  const userLng = Number.isFinite(options.lng) ? options.lng : null;

  return initiatives.map((item) => {
    const org = orgsMap[item.ngo_id] || null;
    const itemParticipants = participants.filter((p) => p.initiative_id === item.id);
    const activeParticipants = itemParticipants.filter((p) => ACTIVE_PARTICIPANT_STATUSES.includes(p.status));
    const volunteersCount = activeParticipants.filter((p) => p.participation_type === 'volunteer').length;
    const supportersCount = activeParticipants.filter((p) => p.participation_type === 'supporter').length;
    const myParticipation = currentUser
      ? itemParticipants.find((p) => p.user_id === currentUser.id) || null
      : null;
    const itemUpdates = updates.filter((u) => u.initiative_id === item.id);
    const isOwnerOrAdmin = Boolean(
      currentUser &&
        (currentUser.role === ROLES.ADMIN ||
          item.created_by === currentUser.id ||
          org?.user_id === currentUser.id)
    );

    const distance_km =
      userLat !== null &&
      userLng !== null &&
      typeof item.latitude === 'number' &&
      typeof item.longitude === 'number'
        ? haversineKm(userLat, userLng, item.latitude, item.longitude)
        : null;

    const result = {
      ...item,
      organization: org
        ? {
            id: org.id,
            name: org.name,
            verified: org.verification_status === NGO_VERIFICATION_STATUS.VERIFIED,
            verification_status: org.verification_status,
            city_state: org.city_state || null,
            website: org.website || null,
          }
        : {
            id: item.ngo_id,
            name: item.organization_name,
            verified: false,
            verification_status: 'pending',
            city_state: null,
            website: null,
          },
      related_complaint: item.related_complaint_id ? complaintsMap[item.related_complaint_id] || null : null,
      volunteer_count: volunteersCount,
      supporter_count: supportersCount,
      participant_count: activeParticipants.length,
      updates_count: itemUpdates.length,
      latest_update: itemUpdates[0] || null,
      my_participation: myParticipation
        ? {
            id: myParticipation.id,
            participation_type: myParticipation.participation_type,
            status: myParticipation.status,
            verification_note: myParticipation.verification_note || null,
            share_name_publicly: myParticipation.share_name_publicly,
            created_at: myParticipation.created_at,
          }
        : null,
      distance_km,
      safety_notice: item.type === 'campaign' ? LAWFUL_CAMPAIGN_NOTICE : null,
      can_manage: isOwnerOrAdmin,
    };

    if (options.includeParticipants) {
      result.participants = activeParticipants.map((p) => {
        const allowName = p.share_name_publicly || isOwnerOrAdmin;
        return {
          id: p.id,
          display_name: allowName
            ? namesMap[p.user_id] || p.applicant_name || (p.participation_type === 'supporter' ? 'Verified Supporter' : 'Verified Volunteer')
            : p.participation_type === 'supporter'
              ? 'Anonymous Supporter'
              : 'Anonymous Volunteer',
          participation_type: p.participation_type,
          status: p.status,
          share_name_publicly: Boolean(p.share_name_publicly),
          joined_at: p.created_at,
        };
      });
      result.updates = itemUpdates;
    }

    if (options.includeApplicantDetails && currentUser?.role === ROLES.ADMIN) {
      result.applicant_details = itemParticipants.map((p) => ({
        id: p.id,
        user_id: p.user_id,
        applicant_name: p.applicant_name || namesMap[p.user_id] || 'Citizen',
        applicant_email: p.applicant_email || null,
        mobile_number: p.mobile_number || null,
        participation_type: p.participation_type,
        status: p.status,
        verification_note: p.verification_note || null,
        note: p.note || null,
        applied_at: p.created_at,
        reviewed_at: p.reviewed_at || null,
      }));
    }

    if (options.includeReports) {
      result.reports = reportsMap[item.id] || [];
    }

    return result;
  });
}

const DRAFT_TEXT_DEFAULTS = {
  description: 'Draft description pending.',
  objective: 'Draft objective pending.',
  location: 'TBD',
};

function assertReadyToPublish(record) {
  const title = String(record?.title || '').trim();
  const objective = String(record?.objective || '').trim();
  const description = String(record?.description || '').trim();
  const location = String(record?.location || '').trim();
  const startsAt = record?.starts_at ? new Date(record.starts_at) : null;

  if (title.length < 5 || title.length > 180) {
    throw AppError.badRequest('Title must be 5-180 characters before publishing');
  }
  if (objective.length < 10 || objective.length > 1000 || objective === DRAFT_TEXT_DEFAULTS.objective) {
    throw AppError.badRequest('Objective must be at least 10 characters before publishing');
  }
  if (description.length < 20 || description.length > 5000 || description === DRAFT_TEXT_DEFAULTS.description) {
    throw AppError.badRequest('Description must be at least 20 characters before publishing');
  }
  if (location.length < 3 || location.length > 300 || location === DRAFT_TEXT_DEFAULTS.location) {
    throw AppError.badRequest('Location must be at least 3 characters before publishing');
  }
  if (!startsAt || Number.isNaN(startsAt.getTime())) {
    throw AppError.badRequest('Valid start date & time is required before publishing');
  }
}

const InitiativeService = {
  /**
   * Create a new initiative (saved as draft or submitted as pending_review / approved).
   */
  async createInitiative(user, payload) {
    assertSafeContent(payload);
    const org = await resolveVerifiedOrganizationForAuthor(user);
    await assertRelatedComplaintExists(payload.related_complaint_id);

    const publishRequested = Boolean(payload.publish);
    const initialStatus = publishRequested
      ? user.role === ROLES.ADMIN
        ? INITIATIVE_STATUS.APPROVED
        : INITIATIVE_STATUS.PENDING_REVIEW
      : INITIATIVE_STATUS.DRAFT;

    const record = {
      ngo_id: org.id,
      created_by: user.id,
      related_complaint_id: payload.related_complaint_id || null,
      title: String(payload.title || '').trim() || 'Untitled Draft',
      type: payload.type || 'event',
      action_type:
        payload.action_type ||
        (payload.type === 'campaign' ? 'peaceful_march' : 'cleaning_drive'),
      category: payload.category || 'community',
      description: String(payload.description || '').trim() || DRAFT_TEXT_DEFAULTS.description,
      organization_name: payload.organization_name?.trim() || org.name,
      objective: String(payload.objective || '').trim() || DRAFT_TEXT_DEFAULTS.objective,
      location: String(payload.location || '').trim() || DRAFT_TEXT_DEFAULTS.location,
      latitude: typeof payload.latitude === 'number' ? payload.latitude : null,
      longitude: typeof payload.longitude === 'number' ? payload.longitude : null,
      starts_at: payload.starts_at || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      expected_duration: payload.expected_duration?.trim() || null,
      registration_deadline: payload.registration_deadline || null,
      volunteer_requirements: payload.volunteer_requirements?.trim() || null,
      max_volunteers: payload.max_volunteers ? Number(payload.max_volunteers) : null,
      contact_info: payload.contact_info?.trim() || org.contact_email || null,
      participation_instructions: payload.participation_instructions?.trim() || null,
      media_urls: Array.isArray(payload.media_urls) ? payload.media_urls : [],
      status: initialStatus,
    };

    if (publishRequested) {
      assertReadyToPublish(record);
    }

    const created = await CommunityInitiativeModel.create(record);

    await AuditLogModel.create({
      complaint_id: created.related_complaint_id || null,
      action: publishRequested ? AUDIT_ACTIONS.INITIATIVE_PUBLISHED : AUDIT_ACTIONS.INITIATIVE_CREATED,
      actor: user.id,
      metadata: {
        initiative_id: created.id,
        type: created.type,
        status: created.status,
      },
    });

    const [enriched] = await enrichInitiatives([created], user, { includeParticipants: true });
    return enriched;
  },

  /**
   * Update an existing draft/initiative owned by the NGO user or admin.
   */
  async updateInitiative(id, user, payload) {
    const existing = await CommunityInitiativeModel.findById(id);
    if (!existing) throw AppError.notFound('Initiative not found');

    const org = await NgoOrganizationModel.findById(existing.ngo_id);
    const isOwner =
      user.role === ROLES.ADMIN ||
      existing.created_by === user.id ||
      org?.user_id === user.id;

    if (!isOwner) {
      throw AppError.forbidden('You are not authorized to edit this initiative');
    }

    assertSafeContent({ ...existing, ...payload });
    if (payload.related_complaint_id) {
      await assertRelatedComplaintExists(payload.related_complaint_id);
    }

    const allowedKeys = [
      'title',
      'type',
      'action_type',
      'category',
      'description',
      'objective',
      'organization_name',
      'location',
      'latitude',
      'longitude',
      'starts_at',
      'expected_duration',
      'registration_deadline',
      'volunteer_requirements',
      'max_volunteers',
      'contact_info',
      'participation_instructions',
      'related_complaint_id',
      'media_urls',
    ];

    const updates = {};
    for (const key of allowedKeys) {
      if (payload[key] !== undefined) {
        updates[key] = payload[key] === '' ? null : payload[key];
      }
    }

    if (payload.publish === true || existing.status === INITIATIVE_STATUS.APPROVED) {
      assertReadyToPublish({ ...existing, ...updates });
    }

    if (payload.publish === true) {
      updates.status =
        user.role === ROLES.ADMIN
          ? INITIATIVE_STATUS.APPROVED
          : INITIATIVE_STATUS.PENDING_REVIEW;
    } else if (payload.publish === false && existing.status !== INITIATIVE_STATUS.APPROVED) {
      updates.status = INITIATIVE_STATUS.DRAFT;
    }

    if ((updates.status || existing.status) === INITIATIVE_STATUS.DRAFT) {
      for (const [key, fallback] of Object.entries(DRAFT_TEXT_DEFAULTS)) {
        if (updates[key] === null) updates[key] = fallback;
      }
    }

    const updated = await CommunityInitiativeModel.update(id, updates);
    const [enriched] = await enrichInitiatives([updated], user, { includeParticipants: true });
    return enriched;
  },

  /**
   * Publish an existing draft or re-submit a rejected initiative.
   */
  async publishInitiative(id, user) {
    const existing = await CommunityInitiativeModel.findById(id);
    if (!existing) throw AppError.notFound('Initiative not found');

    const org = await NgoOrganizationModel.findById(existing.ngo_id);
    const isOwner =
      user.role === ROLES.ADMIN ||
      existing.created_by === user.id ||
      org?.user_id === user.id;

    if (!isOwner) {
      throw AppError.forbidden('You are not authorized to publish this initiative');
    }

    if (user.role !== ROLES.ADMIN && org?.verification_status !== NGO_VERIFICATION_STATUS.VERIFIED) {
      throw AppError.forbidden('Your NGO organization must be verified before publishing');
    }

    assertSafeContent(existing);
    assertReadyToPublish(existing);

    const nextStatus =
      user.role === ROLES.ADMIN
        ? INITIATIVE_STATUS.APPROVED
        : INITIATIVE_STATUS.PENDING_REVIEW;

    const updated = await CommunityInitiativeModel.update(id, { status: nextStatus });

    await AuditLogModel.create({
      complaint_id: updated.related_complaint_id || null,
      action: AUDIT_ACTIONS.INITIATIVE_PUBLISHED,
      actor: user.id,
      metadata: { initiative_id: id, status: nextStatus },
    });

    const [enriched] = await enrichInitiatives([updated], user, { includeParticipants: true });
    return enriched;
  },

  /**
   * List public initiatives with filters (type, timeframe/status, category, organization, nearby coords, search).
   */
  async listPublicInitiatives(query = {}, currentUser = null) {
    const dbFilters = {
      statuses: PUBLIC_STATUSES,
    };

    if (query.type) dbFilters.type = query.type;
    if (query.category) dbFilters.category = query.category;
    if (query.organization_id) dbFilters.ngo_id = query.organization_id;
    if (query.related_complaint_id) dbFilters.related_complaint_id = query.related_complaint_id;

    if (query.status === 'completed') {
      dbFilters.statuses = [INITIATIVE_STATUS.COMPLETED];
    } else if (query.status === 'upcoming' || query.status === 'active') {
      dbFilters.statuses = [INITIATIVE_STATUS.APPROVED];
    }

    let rows;
    try {
      rows = await CommunityInitiativeModel.list(dbFilters);
    } catch (err) {
      if (isMissingSchemaError(err)) return [];
      throw err;
    }

    const nowMs = Date.now();
    if (query.status === 'upcoming') {
      rows = rows.filter((item) => new Date(item.starts_at).getTime() >= nowMs - 3600 * 1000);
    }

    if (query.search) {
      const q = String(query.search).trim().toLowerCase();
      rows = rows.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.objective.toLowerCase().includes(q) ||
          item.location.toLowerCase().includes(q) ||
          item.organization_name.toLowerCase().includes(q)
      );
    }

    const lat = query.lat !== undefined ? parseFloat(query.lat) : NaN;
    const lng = query.lng !== undefined ? parseFloat(query.lng) : NaN;
    const radiusKm = query.radius_km !== undefined ? parseFloat(query.radius_km) : null;

    let enriched = await enrichInitiatives(rows, currentUser, { lat, lng });

    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      if (Number.isFinite(radiusKm) && radiusKm > 0) {
        enriched = enriched.filter((i) => i.distance_km === null || i.distance_km <= radiusKm);
      }
      enriched.sort((a, b) => {
        if (a.distance_km === null && b.distance_km === null) return 0;
        if (a.distance_km === null) return 1;
        if (b.distance_km === null) return -1;
        return a.distance_km - b.distance_km;
      });
    }

    return enriched;
  },

  /**
   * List initiatives owned/created by current NGO user (includes drafts, pending_review, flagged, rejected).
   */
  async listMyCreatedInitiatives(user) {
    const org = await NgoOrganizationModel.findByUserId(user.id);
    if (!org && user.role !== ROLES.ADMIN) return [];

    const rows = await CommunityInitiativeModel.list(
      org ? { ngo_id: org.id } : { created_by: user.id }
    );
    return enrichInitiatives(rows, user, { includeParticipants: true });
  },

  /**
   * Get single initiative with full details, linked complaint, updates, and privacy-safe participants.
   */
  async getInitiativeDetail(id, currentUser = null) {
    const item = await CommunityInitiativeModel.findById(id);
    if (!item) throw AppError.notFound('Initiative not found');

    if (!PUBLIC_STATUSES.includes(item.status)) {
      const org = await NgoOrganizationModel.findById(item.ngo_id);
      const canViewNonPublic = Boolean(
        currentUser &&
          (currentUser.role === ROLES.ADMIN ||
            item.created_by === currentUser.id ||
            org?.user_id === currentUser.id)
      );
      if (!canViewNonPublic) {
        throw AppError.notFound('Initiative not found');
      }
    }

    const [enriched] = await enrichInitiatives([item], currentUser, {
      includeParticipants: true,
    });
    return enriched;
  },

  /**
   * Public helper returning approved/completed initiatives linked to a complaint ID.
   */
  async listByComplaintId(complaintId, currentUser = null) {
    try {
      const rows = await CommunityInitiativeModel.listByComplaintIds([complaintId]);
      return enrichInitiatives(rows, currentUser);
    } catch (err) {
      if (isMissingSchemaError(err)) return [];
      throw err;
    }
  },

  /**
   * Citizen joins an initiative as volunteer or supports a campaign.
   */
  async participate(initiativeId, user, payload) {
    const initiative = await CommunityInitiativeModel.findById(initiativeId);
    if (!initiative) throw AppError.notFound('Initiative not found');

    if (initiative.status !== INITIATIVE_STATUS.APPROVED) {
      throw AppError.badRequest('Participation is only open for active approved initiatives');
    }

    if (
      initiative.registration_deadline &&
      new Date(initiative.registration_deadline).getTime() < Date.now()
    ) {
      throw AppError.badRequest('The registration deadline for this initiative has passed');
    }

    const participationType =
      payload.participation_type ||
      (initiative.type === 'campaign' ? 'supporter' : 'volunteer');

    const mobileNumber = normalizeMobile(payload.mobile_number);

    if (!/^\d{10}$/.test(mobileNumber)) {
      throw AppError.badRequest('A valid 10-digit mobile number is required to apply');
    }

    const existing = await CommunityInitiativeModel.findParticipation(initiativeId, user.id);

    if (
      participationType === 'volunteer' &&
      initiative.max_volunteers &&
      (!existing || !ACTIVE_PARTICIPANT_STATUSES.includes(existing.status) || existing.participation_type !== 'volunteer')
    ) {
      const participants = await CommunityInitiativeModel.listParticipantsByInitiativeIds([initiativeId]);
      const currentVolunteerCount = participants.filter(
        (p) => p.participation_type === 'volunteer' && ACTIVE_PARTICIPANT_STATUSES.includes(p.status)
      ).length;
      if (currentVolunteerCount >= initiative.max_volunteers) {
        throw AppError.conflict('Maximum volunteer capacity has been reached for this initiative');
      }
    }

    const record = await CommunityInitiativeModel.upsertParticipation({
      initiative_id: initiativeId,
      user_id: user.id,
      participation_type: participationType,
      status: 'pending_approval',
      applicant_name: String(user.name || payload.applicant_name || 'Citizen').trim(),
      applicant_email: user.email || null,
      mobile_number: mobileNumber,
      verification_note: null,
      reviewed_by: null,
      reviewed_at: null,
      share_name_publicly:
        payload.share_name_publicly !== undefined ? Boolean(payload.share_name_publicly) : true,
      note: payload.note?.trim() || null,
    });

    const [enriched] = await enrichInitiatives([initiative], user, {
      includeParticipants: true,
    });

    return {
      confirmation: {
        id: record.id,
        initiative_id: initiative.id,
        initiative_title: initiative.title,
        starts_at: initiative.starts_at,
        location: initiative.location,
        participation_type: record.participation_type,
        status: record.status,
      },
      initiative: enriched,
    };
  },

  /**
   * Withdraw user's participation from an initiative.
   */
  async withdrawParticipation(initiativeId, user) {
    const existing = await CommunityInitiativeModel.findParticipation(initiativeId, user.id);
    if (!existing || existing.status === 'withdrawn') {
      throw AppError.notFound('Active participation record not found');
    }

    await CommunityInitiativeModel.upsertParticipation({
      initiative_id: initiativeId,
      user_id: user.id,
      participation_type: existing.participation_type,
      status: 'withdrawn',
      share_name_publicly: existing.share_name_publicly,
      note: existing.note,
    });

    const initiative = await CommunityInitiativeModel.findById(initiativeId);
    const [enriched] = initiative
      ? await enrichInitiatives([initiative], user, { includeParticipants: true })
      : [null];
    return { withdrawn: true, initiative: enriched };
  },

  /**
   * Return all initiatives joined/supported by the user along with upcoming reminders & recent updates.
   */
  async getMyParticipation(user) {
    const rows = await CommunityInitiativeModel.listParticipationsByUser(user.id);
    const activeRows = rows.filter((r) => r.status !== 'withdrawn');
    if (activeRows.length === 0) {
      return { initiatives: [], notifications: [] };
    }

    const initiativeIds = activeRows.map((r) => r.initiative_id);
    const initiatives = (
      await Promise.all(initiativeIds.map((id) => CommunityInitiativeModel.findById(id)))
    ).filter(Boolean);

    const enriched = await enrichInitiatives(initiatives, user, { includeParticipants: false });
    const updates = await CommunityInitiativeModel.listUpdatesByInitiativeIds(initiativeIds);
    const initiativeById = Object.fromEntries(enriched.map((i) => [i.id, i]));

    const notifications = [];
    const now = Date.now();

    for (const item of enriched) {
      const startsMs = new Date(item.starts_at).getTime();
      const hoursUntil = (startsMs - now) / (1000 * 60 * 60);
      if (item.status === INITIATIVE_STATUS.APPROVED && hoursUntil > -2 && hoursUntil <= 72) {
        notifications.push({
          id: `reminder-${item.id}`,
          kind: 'upcoming_reminder',
          initiative_id: item.id,
          initiative_title: item.title,
          starts_at: item.starts_at,
          location: item.location,
          title: 'Upcoming Initiative Reminder',
          message: `${item.title} starts soon at ${item.location}.`,
          created_at: item.starts_at,
        });
      }
    }

    for (const u of updates) {
      const init = initiativeById[u.initiative_id];
      if (!init) continue;
      notifications.push({
        id: u.id,
        kind: u.update_type,
        initiative_id: u.initiative_id,
        initiative_title: init.title,
        starts_at: init.starts_at,
        location: init.location,
        title: u.title,
        message: u.content,
        created_at: u.created_at,
      });
    }

    notifications.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return {
      initiatives: enriched,
      notifications,
    };
  },

  /**
   * Post an update or reminder to an initiative's volunteers/supporters.
   */
  async postUpdate(initiativeId, user, payload) {
    const initiative = await CommunityInitiativeModel.findById(initiativeId);
    if (!initiative) throw AppError.notFound('Initiative not found');

    const org = await NgoOrganizationModel.findById(initiative.ngo_id);
    const canManage =
      user.role === ROLES.ADMIN ||
      initiative.created_by === user.id ||
      org?.user_id === user.id;

    if (!canManage) {
      throw AppError.forbidden('Only the organizing NGO or admin can post updates');
    }

    const update = await CommunityInitiativeModel.createUpdate({
      initiative_id: initiativeId,
      author_id: user.id,
      update_type: payload.update_type || 'update',
      title: payload.title.trim(),
      content: payload.content.trim(),
      media_urls: Array.isArray(payload.media_urls) ? payload.media_urls : [],
    });

    return update;
  },

  /**
   * Mark an initiative as completed and record post-event outcomes.
   */
  async completeInitiative(initiativeId, user, payload) {
    const initiative = await CommunityInitiativeModel.findById(initiativeId);
    if (!initiative) throw AppError.notFound('Initiative not found');

    const org = await NgoOrganizationModel.findById(initiative.ngo_id);
    const canManage =
      user.role === ROLES.ADMIN ||
      initiative.created_by === user.id ||
      org?.user_id === user.id;

    if (!canManage) {
      throw AppError.forbidden('Only the organizing NGO or admin can mark completion');
    }

    const updated = await CommunityInitiativeModel.update(initiativeId, {
      status: INITIATIVE_STATUS.COMPLETED,
      outcome_summary: payload.outcome_summary.trim(),
      outcome_media_urls: Array.isArray(payload.outcome_media_urls)
        ? payload.outcome_media_urls
        : [],
    });

    await CommunityInitiativeModel.createUpdate({
      initiative_id: initiativeId,
      author_id: user.id,
      update_type: 'outcome',
      title: 'Initiative Completed — Impact & Outcome',
      content: payload.outcome_summary.trim(),
      media_urls: Array.isArray(payload.outcome_media_urls) ? payload.outcome_media_urls : [],
    });

    await AuditLogModel.create({
      complaint_id: updated.related_complaint_id || null,
      action: AUDIT_ACTIONS.INITIATIVE_COMPLETED,
      actor: user.id,
      metadata: { initiative_id: initiativeId },
    });

    const [enriched] = await enrichInitiatives([updated], user, { includeParticipants: true });
    return enriched;
  },

  /**
   * Citizen reports/flags a misleading or unsafe initiative for moderation review.
   */
  async reportInitiative(initiativeId, user, payload) {
    const initiative = await CommunityInitiativeModel.findById(initiativeId);
    if (!initiative) throw AppError.notFound('Initiative not found');

    const report = await CommunityInitiativeModel.createReport({
      initiative_id: initiativeId,
      reported_by: user?.id || null,
      reason: payload.reason.trim(),
      details: payload.details?.trim() || null,
      status: 'open',
    });

    const allReports = await CommunityInitiativeModel.listReportsByInitiativeIds([initiativeId]);
    const openReports = allReports.filter((r) => r.status === 'open');

    if (
      openReports.length >= AUTO_FLAG_REPORT_THRESHOLD &&
      initiative.status === INITIATIVE_STATUS.APPROVED
    ) {
      await CommunityInitiativeModel.update(initiativeId, {
        status: INITIATIVE_STATUS.FLAGGED,
        moderation_note: `Auto-flagged after ${openReports.length} citizen reports`,
      });
    }

    await AuditLogModel.create({
      complaint_id: initiative.related_complaint_id || null,
      action: AUDIT_ACTIONS.INITIATIVE_REPORTED,
      actor: user?.id || null,
      metadata: { initiative_id: initiativeId, reason: report.reason },
    });

    return {
      report,
      flagged: openReports.length >= AUTO_FLAG_REPORT_THRESHOLD,
    };
  },

  /**
   * Admin list of initiatives for moderation (optionally filtered by status).
   */
  async adminListModerationQueue(status = null) {
    const filters = {};
    if (status) filters.status = status;
    const rows = await CommunityInitiativeModel.list(filters);
    return enrichInitiatives(rows, { role: ROLES.ADMIN }, {
      includeReports: true,
      includeParticipants: true,
      includeApplicantDetails: true,
    });
  },

  /**
   * Admin reviews the citizen application and contact information and approves or disagrees with an application.
   */
  async adminReviewParticipant(initiativeId, participantId, decision, note, adminId) {
    if (!['approved', 'rejected'].includes(decision)) {
      throw AppError.badRequest('Decision must be approved or rejected');
    }

    const initiative = await CommunityInitiativeModel.findById(initiativeId);
    if (!initiative) throw AppError.notFound('Initiative not found');

    const participant = await CommunityInitiativeModel.findParticipationById(participantId);
    if (!participant || participant.initiative_id !== initiativeId) {
      throw AppError.notFound('Citizen application not found for this initiative');
    }

    if (decision === 'approved' && participant.participation_type === 'volunteer' && initiative.max_volunteers) {
      const participants = await CommunityInitiativeModel.listParticipantsByInitiativeIds([initiativeId]);
      const currentVolunteerCount = participants.filter(
        (p) =>
          p.id !== participantId &&
          p.participation_type === 'volunteer' &&
          ACTIVE_PARTICIPANT_STATUSES.includes(p.status)
      ).length;
      if (currentVolunteerCount >= initiative.max_volunteers) {
        throw AppError.conflict('Maximum volunteer capacity has been reached for this initiative');
      }
    }

    const trimmedNote = note ? String(note).trim() : null;
    const updatedParticipant = await CommunityInitiativeModel.updateParticipationById(participantId, {
      status: decision,
      verification_note: trimmedNote || (decision === 'rejected' ? 'Application disagreed by administrator' : null),
      reviewed_by: adminId,
      reviewed_at: new Date().toISOString(),
    });

    await AuditLogModel.create({
      complaint_id: initiative.related_complaint_id || null,
      action: AUDIT_ACTIONS.INITIATIVE_PARTICIPANT_REVIEWED,
      actor: adminId,
      metadata: {
        initiative_id: initiativeId,
        participant_id: participantId,
        applicant_user_id: participant.user_id,
        decision,
        note: trimmedNote,
      },
    });

    const [enriched] = await enrichInitiatives([initiative], { id: adminId, role: ROLES.ADMIN }, {
      includeReports: true,
      includeParticipants: true,
      includeApplicantDetails: true,
    });

    return {
      participant: updatedParticipant,
      initiative: enriched,
    };
  },

  /**
   * Admin approves, rejects, or flags an initiative and closes open citizen reports.
   */
  async adminModerateInitiative(initiativeId, decision, moderationNote, adminId) {
    const existing = await CommunityInitiativeModel.findById(initiativeId);
    if (!existing) throw AppError.notFound('Initiative not found');

    if (
      (decision === INITIATIVE_STATUS.REJECTED || decision === INITIATIVE_STATUS.FLAGGED) &&
      (!moderationNote || moderationNote.trim().length < 5)
    ) {
      throw AppError.badRequest('A moderation note (at least 5 characters) is required when rejecting or flagging');
    }

    if (decision === INITIATIVE_STATUS.APPROVED) {
      assertReadyToPublish(existing);
    }

    const updated = await CommunityInitiativeModel.update(initiativeId, {
      status: decision,
      moderation_note: moderationNote?.trim() || null,
      moderated_by: adminId,
      moderated_at: new Date().toISOString(),
    });

    if (decision === INITIATIVE_STATUS.APPROVED || decision === INITIATIVE_STATUS.REJECTED) {
      await CommunityInitiativeModel.resolveOpenReports(
        initiativeId,
        decision === INITIATIVE_STATUS.APPROVED ? 'dismissed' : 'reviewed'
      );
    }

    await AuditLogModel.create({
      complaint_id: existing.related_complaint_id || null,
      action: AUDIT_ACTIONS.INITIATIVE_MODERATED,
      actor: adminId,
      metadata: {
        initiative_id: initiativeId,
        decision,
        moderation_note: moderationNote?.trim() || null,
      },
    });

    const [enriched] = await enrichInitiatives([updated], { id: adminId, role: ROLES.ADMIN }, {
      includeReports: true,
    });
    return enriched;
  },
};

module.exports = InitiativeService;
