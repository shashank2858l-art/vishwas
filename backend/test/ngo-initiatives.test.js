const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomBytes } = require('node:crypto');

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_ANON_KEY = 'test-publishable-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
process.env.JWT_SECRET = randomBytes(32).toString('base64');

const NgoOrganizationModel = require('../src/models/ngoOrganization.model');
const CommunityInitiativeModel = require('../src/models/communityInitiative.model');
const ComplaintModel = require('../src/models/complaint.model');
const UserModel = require('../src/models/user.model');
const AuditLogModel = require('../src/models/auditLog.model');
const NgoService = require('../src/services/ngo.service');
const InitiativeService = require('../src/services/initiative.service');
const { supabaseAdmin } = require('../src/config/supabase');

const citizenUser = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Asha Citizen',
  email: 'asha@example.com',
  phone: '+91-9999999999',
  role: 'citizen',
};

const ngoOwner = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Clean Ward Lead',
  email: 'lead@cleanward.org',
  phone: '+91-8888888888',
  role: 'citizen',
};

const adminUser = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Platform Admin',
  email: 'admin@vishwas.org',
  role: 'admin',
};

function mockSupabaseBatchLookups(t, { users = [], complaints = [] } = {}) {
  t.mock.method(supabaseAdmin, 'from', (table) => {
    const chain = {
      select: () => chain,
      in: async (col, ids) => {
        if (table === 'users') {
          return { data: users.filter((u) => ids.includes(u.id)).map((u) => ({ id: u.id, name: u.name })), error: null };
        }
        if (table === 'complaints') {
          return { data: complaints.filter((c) => ids.includes(c.id)), error: null };
        }
        return { data: [], error: null };
      },
    };
    return chain;
  });
}

test('NGO verification workflow promotes citizen to ngo role and audits action', async (t) => {
  let orgRow = null;
  let promotedRole = ngoOwner.role;
  const audits = [];

  t.mock.method(AuditLogModel, 'create', async (entry) => {
    audits.push(entry);
    return entry;
  });
  t.mock.method(NgoOrganizationModel, 'findByUserId', async () => orgRow);
  t.mock.method(NgoOrganizationModel, 'create', async (payload) => {
    orgRow = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ...payload };
    return orgRow;
  });
  t.mock.method(NgoOrganizationModel, 'findById', async (id) => (orgRow?.id === id ? orgRow : null));
  t.mock.method(NgoOrganizationModel, 'update', async (id, updates) => {
    orgRow = { ...orgRow, ...updates };
    return orgRow;
  });
  t.mock.method(UserModel, 'findById', async () => ({ ...ngoOwner, role: promotedRole }));
  t.mock.method(UserModel, 'updateRole', async (_id, role) => {
    promotedRole = role;
    return { ...ngoOwner, role };
  });

  const applied = await NgoService.applyForVerification(ngoOwner, {
    name: 'Clean Ward Collective',
    description: 'Community sanitation and drainage volunteering group.',
    contact_email: 'contact@cleanward.org',
    focus_areas: ['sanitation', 'environment'],
  });
  assert.equal(applied.verification_status, 'pending');

  // Rejecting without sufficient reason fails
  await assert.rejects(
    NgoService.adminReviewOrganization(applied.id, 'rejected', 'no', adminUser.id),
    { statusCode: 400 }
  );

  // Admin approves NGO
  const verified = await NgoService.adminReviewOrganization(
    applied.id,
    'verified',
    null,
    adminUser.id
  );
  assert.equal(verified.verification_status, 'verified');
  assert.equal(promotedRole, 'ngo');
  assert.equal(audits.length, 2);
});

test('unverified user cannot create an initiative', async (t) => {
  t.mock.method(NgoOrganizationModel, 'findByUserId', async () => null);
  await assert.rejects(
    InitiativeService.createInitiative(citizenUser, {
      title: 'Street Cleanup',
      type: 'event',
      category: 'sanitation',
      description: 'Clean up garbage along Ward 12 Market Road.',
      objective: 'Clear uncollected waste and coordinate municipal pickup.',
      location: 'Ward 12 Market Road',
      starts_at: new Date(Date.now() + 86400000).toISOString(),
    }),
    { statusCode: 403 }
  );
});

test('unsafe violent initiative phrasing is rejected before creation', async (t) => {
  t.mock.method(NgoOrganizationModel, 'findByUserId', async () => ({
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    user_id: ngoOwner.id,
    name: 'Verified Org',
    verification_status: 'verified',
  }));

  await assert.rejects(
    InitiativeService.createInitiative(ngoOwner, {
      title: 'Action Drive',
      type: 'campaign',
      category: 'safety',
      description: 'We will bring weapons and burn down the depot tonight.',
      objective: 'Protest delays.',
      location: 'Town Square',
      starts_at: new Date(Date.now() + 86400000).toISOString(),
      publish: true,
    }),
    { statusCode: 400 }
  );
});

test('draft vs publish lifecycle, complaint linking, volunteer PII privacy & withdrawal', async (t) => {
  const verifiedOrg = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    user_id: ngoOwner.id,
    name: 'Clean Ward Collective',
    verification_status: 'verified',
    city_state: 'Bengaluru, KA',
  };

  const complaint = {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    complaint_code: 'VSH-2026-0001',
    title: 'Garbage pile near Ward 14 main road',
    category: 'sanitation',
    priority: 'high',
    status: 'verified',
    location: 'Ward 14',
    genuineness_score: 42,
    pin_code: '999999',
    created_at: new Date().toISOString(),
  };

  let initiativeRow = null;
  let participantRows = [];
  const updateRows = [];

  mockSupabaseBatchLookups(t, {
    users: [citizenUser, ngoOwner],
    complaints: [complaint],
  });

  t.mock.method(AuditLogModel, 'create', async () => null);
  t.mock.method(NgoOrganizationModel, 'findByUserId', async () => verifiedOrg);
  t.mock.method(NgoOrganizationModel, 'findById', async () => verifiedOrg);
  t.mock.method(NgoOrganizationModel, 'findByIds', async () => [verifiedOrg]);
  t.mock.method(ComplaintModel, 'findById', async (id) => (id === complaint.id ? complaint : null));

  t.mock.method(CommunityInitiativeModel, 'create', async (data) => {
    initiativeRow = {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ...data,
    };
    return initiativeRow;
  });
  t.mock.method(CommunityInitiativeModel, 'findById', async (id) =>
    initiativeRow?.id === id ? initiativeRow : null
  );
  t.mock.method(CommunityInitiativeModel, 'update', async (_id, updates) => {
    initiativeRow = { ...initiativeRow, ...updates };
    return initiativeRow;
  });
  t.mock.method(CommunityInitiativeModel, 'listParticipantsByInitiativeIds', async () =>
    participantRows.filter((p) => p.status !== 'withdrawn')
  );
  t.mock.method(CommunityInitiativeModel, 'findParticipation', async (initId, userId) =>
    participantRows.find((p) => p.initiative_id === initId && p.user_id === userId) || null
  );
  t.mock.method(CommunityInitiativeModel, 'findParticipationById', async (pid) =>
    participantRows.find((p) => p.id === pid) || null
  );
  t.mock.method(CommunityInitiativeModel, 'updateParticipationById', async (pid, updates) => {
    const idx = participantRows.findIndex((p) => p.id === pid);
    if (idx < 0) return null;
    participantRows[idx] = { ...participantRows[idx], ...updates };
    return participantRows[idx];
  });
  t.mock.method(CommunityInitiativeModel, 'upsertParticipation', async (payload) => {
    const idx = participantRows.findIndex(
      (p) => p.initiative_id === payload.initiative_id && p.user_id === payload.user_id
    );
    const saved = {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      created_at: new Date().toISOString(),
      ...payload,
    };
    if (idx >= 0) participantRows[idx] = saved;
    else participantRows.push(saved);
    return saved;
  });
  t.mock.method(CommunityInitiativeModel, 'listUpdatesByInitiativeIds', async () => updateRows);
  t.mock.method(CommunityInitiativeModel, 'listReportsByInitiativeIds', async () => []);
  t.mock.method(CommunityInitiativeModel, 'resolveOpenReports', async () => {});

  // 1. Save as draft linked to complaint
  const draft = await InitiativeService.createInitiative(ngoOwner, {
    title: 'Ward 14 Sunday Cleaning Drive',
    type: 'event',
    action_type: 'cleaning_drive',
    category: 'sanitation',
    related_complaint_id: complaint.id,
    description: 'Citizens and volunteers clearing accumulated waste on Ward 14 road.',
    objective: 'Clear accumulated garbage and restore safe pedestrian footpath.',
    location: 'Ward 14 Main Road',
    starts_at: new Date(Date.now() + 86400000).toISOString(),
    max_volunteers: 1,
    publish: false,
  });

  assert.equal(draft.status, 'draft');
  assert.equal(draft.related_complaint.complaint_code, 'VSH-2026-0001');
  assert.equal(draft.related_complaint.pin_code, undefined);

  // Public user cannot view private draft
  await assert.rejects(
    InitiativeService.getInitiativeDetail(draft.id, citizenUser),
    { statusCode: 404 }
  );

  // 2. Owner publishes draft -> pending_review -> admin approves
  const published = await InitiativeService.publishInitiative(draft.id, ngoOwner);
  assert.equal(published.status, 'pending_review');

  const approved = await InitiativeService.adminModerateInitiative(
    draft.id,
    'approved',
    'Verified drive',
    adminUser.id
  );
  assert.equal(approved.status, 'approved');

  // 3. Citizen applies with a mobile number (pending_approval until admin approves)
  await assert.rejects(
    InitiativeService.participate(draft.id, citizenUser, {
      participation_type: 'volunteer',
      share_name_publicly: false,
    }),
    { statusCode: 400 }
  );

  const joined = await InitiativeService.participate(draft.id, citizenUser, {
    participation_type: 'volunteer',
    mobile_number: '9876543210',
    share_name_publicly: false,
  });
  assert.equal(joined.confirmation.participation_type, 'volunteer');
  assert.equal(joined.confirmation.status, 'pending_approval');
  assert.equal(joined.initiative.volunteer_count, 0);

  // Admin approves the citizen application
  const approvedApplicant = await InitiativeService.adminReviewParticipant(
    draft.id,
    joined.confirmation.id,
    'approved',
    'Identity verified',
    adminUser.id
  );
  assert.equal(approvedApplicant.participant.status, 'approved');
  assert.equal(approvedApplicant.initiative.volunteer_count, 1);

  // 4. Verify public detail never exposes volunteer email/phone/mobile or private name
  const publicDetail = await InitiativeService.getInitiativeDetail(draft.id, null);
  assert.equal(publicDetail.participants.length, 1);
  assert.equal(publicDetail.participants[0].display_name, 'Anonymous Volunteer');
  assert.equal(publicDetail.participants[0].email, undefined);
  assert.equal(publicDetail.participants[0].phone, undefined);
  assert.equal(publicDetail.participants[0].mobile_number, undefined);
  assert.equal(publicDetail.applicant_details, undefined);

  // 5. Capacity enforcement blocks second volunteer
  await assert.rejects(
    InitiativeService.participate(draft.id, { ...ngoOwner, id: '44444444-4444-4444-8444-444444444444' }, {
      participation_type: 'volunteer',
      mobile_number: '9123456789',
    }),
    { statusCode: 409 }
  );

  // 6. Withdraw participation decreases count
  const withdrawn = await InitiativeService.withdrawParticipation(draft.id, citizenUser);
  assert.equal(withdrawn.withdrawn, true);
  assert.equal(withdrawn.initiative.volunteer_count, 0);
});

test('admin creates published event without NGO pre-approval and joined citizen sees it in my-participation', async (t) => {
  const adminOrg = {
    id: '99999999-9999-4999-8999-999999999999',
    user_id: adminUser.id,
    name: 'Platform Admin (VISHWAS Civic Desk)',
    verification_status: 'verified',
    contact_email: adminUser.email,
  };
  let storedEvent = null;
  const participations = [];

  mockSupabaseBatchLookups(t, { users: [citizenUser, adminUser], complaints: [] });
  t.mock.method(AuditLogModel, 'create', async () => null);
  t.mock.method(NgoOrganizationModel, 'findByUserId', async () => null);
  t.mock.method(NgoOrganizationModel, 'create', async (payload) => ({ ...adminOrg, ...payload }));
  t.mock.method(NgoOrganizationModel, 'findById', async () => adminOrg);
  t.mock.method(NgoOrganizationModel, 'findByIds', async () => [adminOrg]);

  t.mock.method(CommunityInitiativeModel, 'create', async (data) => {
    storedEvent = {
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ...data,
    };
    return storedEvent;
  });
  t.mock.method(CommunityInitiativeModel, 'list', async (filters) => {
    if (!storedEvent) return [];
    if (filters.type && storedEvent.type !== filters.type) return [];
    if (filters.statuses && !filters.statuses.includes(storedEvent.status)) return [];
    return [storedEvent];
  });
  t.mock.method(CommunityInitiativeModel, 'findById', async (id) => (storedEvent?.id === id ? storedEvent : null));
  t.mock.method(CommunityInitiativeModel, 'listParticipantsByInitiativeIds', async () =>
    participations.filter((p) => p.status !== 'withdrawn')
  );
  t.mock.method(CommunityInitiativeModel, 'findParticipation', async (initId, userId) =>
    participations.find((p) => p.initiative_id === initId && p.user_id === userId) || null
  );
  t.mock.method(CommunityInitiativeModel, 'findParticipationById', async (pid) =>
    participations.find((p) => p.id === pid) || null
  );
  t.mock.method(CommunityInitiativeModel, 'updateParticipationById', async (pid, updates) => {
    const idx = participations.findIndex((p) => p.id === pid);
    if (idx < 0) return null;
    participations[idx] = { ...participations[idx], ...updates };
    return participations[idx];
  });
  t.mock.method(CommunityInitiativeModel, 'listReportsByInitiativeIds', async () => []);
  t.mock.method(CommunityInitiativeModel, 'upsertParticipation', async (payload) => {
    const row = { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', created_at: new Date().toISOString(), ...payload };
    const idx = participations.findIndex((p) => p.initiative_id === payload.initiative_id && p.user_id === payload.user_id);
    if (idx >= 0) participations[idx] = row;
    else participations.push(row);
    return row;
  });
  t.mock.method(CommunityInitiativeModel, 'listParticipationsByUser', async (userId) =>
    participations.filter((p) => p.user_id === userId)
  );
  t.mock.method(CommunityInitiativeModel, 'listUpdatesByInitiativeIds', async () => []);

  const created = await InitiativeService.createInitiative(adminUser, {
    title: 'Ward 5 Lake Cleanup Drive',
    type: 'event',
    action_type: 'cleaning_drive',
    category: 'environment',
    description: 'Community lake shore cleaning and waste sorting event.',
    objective: 'Clean the lake perimeter and install waste bins.',
    location: 'Ward 5 Lake Gate',
    starts_at: new Date(Date.now() + 86400000).toISOString(),
    publish: true,
  });

  assert.equal(created.status, 'approved');
  assert.equal(created.type, 'event');

  const eventsList = await InitiativeService.listPublicInitiatives({ type: 'event' }, citizenUser);
  assert.equal(eventsList.length, 1);
  assert.equal(eventsList[0].id, created.id);

  const applied = await InitiativeService.participate(created.id, citizenUser, {
    participation_type: 'volunteer',
    mobile_number: '9876543210',
  });
  assert.equal(applied.confirmation.status, 'pending_approval');

  const myPart = await InitiativeService.getMyParticipation(citizenUser);
  assert.equal(myPart.initiatives.length, 1);
  assert.equal(myPart.initiatives[0].id, created.id);
  assert.equal(myPart.initiatives[0].my_participation.status, 'pending_approval');

  // Admin sees citizen mobile in Initiatives queue and can approve or disagree
  const adminQueue = await InitiativeService.adminListModerationQueue();
  assert.equal(adminQueue.length, 1);
  assert.equal(adminQueue[0].applicant_details.length, 1);
  assert.equal(adminQueue[0].applicant_details[0].mobile_number, '9876543210');

  const disagreed = await InitiativeService.adminReviewParticipant(
    created.id,
    applied.confirmation.id,
    'rejected',
    'Unable to reach applicant',
    adminUser.id
  );
  assert.equal(disagreed.participant.status, 'rejected');
  assert.equal(disagreed.participant.verification_note, 'Unable to reach applicant');
});

test('incomplete drafts save cleanly while publishing validates completeness', async (t) => {
  const { validationResult } = require('express-validator');
  const { createInitiativeRules } = require('../src/validators/initiative.validator');

  const runRules = async (body) => {
    const req = { body, params: {}, query: {} };
    for (const rule of createInitiativeRules) {
      await rule.run(req);
    }
    return validationResult(req);
  };

  // Short draft passes express-validator rules
  const draftResult = await runRules({
    title: 'Lake Cleanup',
    type: 'event',
    category: 'environment',
    description: '',
    objective: '',
    location: '',
    publish: false,
  });
  assert.equal(draftResult.isEmpty(), true);

  // Incomplete publish fails express-validator rules
  const publishFailResult = await runRules({
    title: 'Lake Cleanup',
    type: 'event',
    category: 'environment',
    description: 'short',
    objective: 'short',
    location: 'x',
    publish: true,
  });
  assert.equal(publishFailResult.isEmpty(), false);

  const adminOrg = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    user_id: adminUser.id,
    name: 'Platform Admin (VISHWAS Civic Desk)',
    verification_status: 'verified',
    contact_email: adminUser.email,
  };
  let savedRow = null;

  mockSupabaseBatchLookups(t, { users: [adminUser] });
  t.mock.method(AuditLogModel, 'create', async () => null);
  t.mock.method(NgoOrganizationModel, 'findByUserId', async () => adminOrg);
  t.mock.method(NgoOrganizationModel, 'findById', async () => adminOrg);
  t.mock.method(NgoOrganizationModel, 'findByIds', async () => [adminOrg]);
  t.mock.method(CommunityInitiativeModel, 'create', async (data) => {
    savedRow = { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', created_at: new Date().toISOString(), ...data };
    return savedRow;
  });
  t.mock.method(CommunityInitiativeModel, 'findById', async () => savedRow);
  t.mock.method(CommunityInitiativeModel, 'update', async (_id, updates) => {
    savedRow = { ...savedRow, ...updates };
    return savedRow;
  });
  t.mock.method(CommunityInitiativeModel, 'listParticipantsByInitiativeIds', async () => []);
  t.mock.method(CommunityInitiativeModel, 'listUpdatesByInitiativeIds', async () => []);

  const draft = await InitiativeService.createInitiative(adminUser, {
    title: 'Lake Draft',
    type: 'event',
    category: 'environment',
    description: '',
    objective: '',
    location: '',
    publish: false,
  });
  assert.equal(draft.status, 'draft');

  // Cannot publish incomplete draft without filling full fields
  await assert.rejects(
    InitiativeService.publishInitiative(draft.id, adminUser),
    { statusCode: 400 }
  );

  const resaved = await InitiativeService.updateInitiative(draft.id, adminUser, {
    objective: '',
    description: '',
    location: '',
    publish: false,
  });
  assert.equal(resaved.status, 'draft');
  assert.equal(typeof savedRow.objective, 'string');
  assert.equal(typeof savedRow.description, 'string');
  assert.equal(typeof savedRow.location, 'string');

  await assert.rejects(
    InitiativeService.adminModerateInitiative(draft.id, 'approved', null, adminUser.id),
    { statusCode: 400 }
  );

  // Updating with full details & publish: true succeeds for admin
  const published = await InitiativeService.updateInitiative(draft.id, adminUser, {
    objective: 'Clean the ward lake perimeter together.',
    description: 'Join volunteers to clear plastic waste and clean lake bank paths.',
    location: 'Ward 5 Lake Gate',
    starts_at: new Date(Date.now() + 86400000).toISOString(),
    publish: true,
  });
  assert.equal(published.status, 'approved');
});
