/* ============================================
   GRIEVANCE PLATFORM — TYPE DEFINITIONS
   ============================================ */

export type ComplaintCategory =
  | "water"
  | "roads"
  | "sanitation"
  | "harassment"
  | "corruption"
  | "ration"
  | "safety"
  | "abuse"
  | "other";

export type ComplaintPriority = "critical" | "high" | "medium" | "low";

export type ComplaintStatus =
  | "submitted"
  | "verified"
  | "assigned"
  | "under_review"
  | "action_taken"
  | "resolved"
  | "rejected";

export type ReportingMode = "self" | "anonymous" | "proxy";

export interface ProxyReporter {
  name: string;
  relationship: string;
  organization?: string;
  contact?: string;
}

export interface Complaint {
  id: string;
  pin: string;
  rawText: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  reportingMode: ReportingMode;
  proxyReporter?: ProxyReporter;
  summary: string;
  location?: string;
  affectedPeople?: number;
  mediaUrls: string[];
  createdAt: string;
  updatedAt: string;
  assignedTo?: string;
  communityVotes: number;
  validatorEndorsements: number;
  genuinenessScore: number;
  timeline: TimelineEvent[];
  proofOfAction: ProofOfAction[];
  escalationLevel: number;
  escalatedAt?: string;
  // Admin Approval
  approved: boolean;
  // Internal UUID for API calls (different from display id which is complaint_code)
  _apiId?: string;
  commentsCount?: number;
  // Community Feed & AI Routing Extensions
  amountRaised?: number;
  targetAmount?: number;
  qrCodeUrl?: string;
  commission?: number;
  department?: string;
  routedTo?: string;
  aiConfidence?: number;
  assignedDepartment?: string;
  assignedOfficer?: string;
  // AI Moderation
  aiDecision?: 'auto_publish' | 'pending_review' | 'rejected' | 'duplicate';
  spamScore?: number;
  authenticityScore?: number;
  aiSentiment?: string;
  isPublicSafetyRisk?: boolean;
  aiKeyIssues?: string[];
  aiRejectionReason?: string;
  aiModerationNotes?: string;
}

export interface TimelineEvent {
  id: string;
  status: ComplaintStatus;
  timestamp: string;
  note?: string;
  actor?: string;
  actorRole?: "system" | "official" | "validator" | "citizen";
}

export interface ComplaintComment {
  id: string;
  complaint_id: string;
  author_name: string;
  author_role: string;
  content: string;
  created_at: string;
}

export interface ProofOfAction {
  id: string;
  type: "before" | "after" | "note" | "document";
  imageUrl?: string;
  note: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface AISummary {
  category: ComplaintCategory;
  priority: ComplaintPriority;
  summary: string;
  formalStatement: string;
  location: string | null;
  affectedPeople: number;
  keywords: string[];
  urgencyReason: string;
}

export interface DemoScenario {
  id: string;
  title: string;
  description: string;
  complaint: Complaint;
}

export interface AdminAction {
  type: "assign" | "update_status" | "add_note" | "add_proof" | "resolve";
  complaintId: string;
  data: Record<string, unknown>;
  performedAt: string;
  performedBy: string;
}

export type NgoVerificationStatus = "pending" | "verified" | "rejected" | "suspended";

export interface NgoOrganization {
  id: string;
  user_id?: string;
  name: string;
  registration_number?: string | null;
  description: string;
  focus_areas: string[];
  website?: string | null;
  contact_email?: string;
  contact_phone?: string | null;
  city_state?: string | null;
  proof_document_url?: string | null;
  verification_status: NgoVerificationStatus;
  rejection_reason?: string | null;
  verified_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type InitiativeType = "event" | "campaign";

export type InitiativeActionType =
  | "cleaning_drive"
  | "waste_management"
  | "drainage_cleanup"
  | "tree_plantation"
  | "neighborhood_improvement"
  | "awareness_drive"
  | "peaceful_protest"
  | "candlelight_vigil"
  | "solidarity_gathering"
  | "petition_drive"
  | "peaceful_march"
  | "public_meeting";

export type InitiativeCategory =
  | "sanitation"
  | "environment"
  | "water"
  | "roads"
  | "safety"
  | "accountability"
  | "rights"
  | "health"
  | "education"
  | "community"
  | "other";

export type InitiativeStatus =
  | "draft"
  | "pending_review"
  | "approved"
  | "flagged"
  | "rejected"
  | "completed"
  | "cancelled";

export interface LinkedComplaintSummary {
  id: string;
  complaint_code: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  location?: string | null;
  genuineness_score: number;
  created_at: string;
}

export interface InitiativeParticipantPublic {
  id: string;
  display_name: string;
  participation_type: "volunteer" | "supporter";
  status: "registered" | "approved" | "attended" | "pending_approval" | "rejected" | "withdrawn";
  share_name_publicly: boolean;
  joined_at: string;
}

export interface InitiativeApplicantDetail {
  id: string;
  user_id: string;
  applicant_name: string;
  applicant_email?: string | null;
  mobile_number?: string | null;
  participation_type: "volunteer" | "supporter";
  status: "pending_approval" | "approved" | "rejected" | "registered" | "attended" | "withdrawn";
  verification_note?: string | null;
  note?: string | null;
  applied_at: string;
  reviewed_at?: string | null;
}

export interface InitiativeUpdateEntry {
  id: string;
  initiative_id: string;
  update_type: "update" | "reminder" | "outcome";
  title: string;
  content: string;
  media_urls: string[];
  created_at: string;
}

export interface InitiativeReportEntry {
  id: string;
  initiative_id: string;
  reason: string;
  details?: string | null;
  status: "open" | "reviewed" | "dismissed";
  created_at: string;
}

export interface CommunityInitiative {
  id: string;
  ngo_id: string;
  created_by: string;
  related_complaint_id?: string | null;
  title: string;
  type: InitiativeType;
  action_type: InitiativeActionType;
  category: InitiativeCategory;
  description: string;
  organization_name: string;
  objective: string;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  starts_at: string;
  expected_duration?: string | null;
  registration_deadline?: string | null;
  volunteer_requirements?: string | null;
  max_volunteers?: number | null;
  contact_info?: string | null;
  participation_instructions?: string | null;
  media_urls: string[];
  status: InitiativeStatus;
  moderation_note?: string | null;
  outcome_summary?: string | null;
  outcome_media_urls?: string[];
  created_at: string;
  updated_at: string;
  organization: {
    id: string;
    name: string;
    verified: boolean;
    verification_status: NgoVerificationStatus;
    city_state?: string | null;
    website?: string | null;
  };
  related_complaint?: LinkedComplaintSummary | null;
  volunteer_count: number;
  supporter_count: number;
  participant_count: number;
  updates_count: number;
  latest_update?: InitiativeUpdateEntry | null;
  my_participation?: {
    id: string;
    participation_type: "volunteer" | "supporter";
    status: string;
    verification_note?: string | null;
    share_name_publicly: boolean;
    created_at: string;
  } | null;
  distance_km?: number | null;
  safety_notice?: string | null;
  can_manage?: boolean;
  participants?: InitiativeParticipantPublic[];
  applicant_details?: InitiativeApplicantDetail[];
  updates?: InitiativeUpdateEntry[];
  reports?: InitiativeReportEntry[];
}

export interface InitiativeNotification {
  id: string;
  kind: "upcoming_reminder" | "update" | "reminder" | "outcome";
  initiative_id: string;
  initiative_title: string;
  starts_at: string;
  location: string;
  title: string;
  message: string;
  created_at: string;
}
