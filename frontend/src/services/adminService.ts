import api from "./api";
import type { ApiResponse } from "./api";
import type { ApiComplaint, ApiTimelineEntry } from "./complaintService";
import type { CommunityInitiative, NgoOrganization } from "@/lib/types";

export interface DashboardStats {
  total: number;
  byStatus: Record<string, number>;
  byCategory: Record<string, number>;
  ai?: {
    pending_review: number;
    auto_published: number;
    spam_rejected: number;
    critical_alerts: number;
  };
}

interface QueueResult {
  data: ApiComplaint[];
  count: number;
}

interface AIAnalysis {
  summary: string;
  suggested_category: string;
  suggested_priority: string;
  urgency_score: number;
  key_issues: string[];
  sentiment: string;
  publish_decision: string;
  department: string;
  authenticity_score: number;
  spam_score: number;
}

export interface AdminFundraiser {
  id: string;
  title: string;
  description: string;
  category: string;
  goal_amount: number;
  raised_amount: number;
  creator_name: string;
  creator_email: string | null;
  status: string;
  donor_count: number;
  demo_raised_amount?: number;
  demo_donor_count?: number;
  hidden_from_public?: boolean;
  rejection_reason?: string | null;
  approved_at?: string | null;
  collected_at?: string | null;
  collection_note?: string | null;
  created_at: string;
}

export interface AdminDonation {
  id: string;
  fundraiser_id: string;
  donor_id: string | null;
  donor_name: string;
  donor_email: string | null;
  amount: number;
  currency: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  payment_status: string;
  verified_at: string | null;
  created_at: string;
  fundraiser?: {
    id: string;
    title: string;
    category: string;
    status: string;
  } | null;
}

export const adminService = {
  async getDashboardStats() {
    const res = (await api.get("/admin/dashboard-stats")) as ApiResponse<DashboardStats>;
    return res.data;
  },

  async getQueues(filters?: Record<string, string>) {
    const params = new URLSearchParams(filters);
    const res = (await api.get(`/admin/queues?${params.toString()}`)) as ApiResponse<QueueResult>;
    return res.data;
  },

  // AI Moderation Queues
  async getPendingVerification() {
    const res = (await api.get("/admin/pending-verification")) as ApiResponse<ApiComplaint[]>;
    return res.data;
  },

  async getCriticalAlerts() {
    const res = (await api.get("/admin/critical-alerts")) as ApiResponse<ApiComplaint[]>;
    return res.data;
  },

  async getSpamRejected() {
    const res = (await api.get("/admin/spam-rejected")) as ApiResponse<ApiComplaint[]>;
    return res.data;
  },

  // Admin Actions
  async approveComplaint(complaintId: string) {
    const res = (await api.post(`/admin/approve/${complaintId}`, {})) as ApiResponse<unknown>;
    return res.data;
  },

  async rejectComplaint(complaintId: string, reason?: string) {
    const res = (await api.post(`/admin/reject/${complaintId}`, { reason })) as ApiResponse<unknown>;
    return res.data;
  },

  async assignComplaint(complaintId: string, assigneeId: string, assignedRole: string) {
    const res = (await api.post(`/admin/assign/${complaintId}`, {
      assigned_to: assigneeId,
      assigned_role: assignedRole,
    })) as ApiResponse<unknown>;
    return res.data;
  },

  async resolveComplaint(complaintId: string, resolutionNote: string) {
    const res = (await api.post(`/admin/resolve/${complaintId}`, {
      resolution_note: resolutionNote,
    })) as ApiResponse<unknown>;
    return res.data;
  },

  async processComplaintAI(complaintId: string) {
    const res = (await api.post("/ai/process-complaint", {
      complaint_id: complaintId,
    })) as ApiResponse<{ complaint: ApiComplaint; analysis: AIAnalysis }>;
    return res.data;
  },

  async addTimelineEntry(complaintId: string, status: string, note: string, proofUrls?: string[]) {
    const res = (await api.post(`/timeline/${complaintId}/add`, { status, note, proof_urls: proofUrls })) as ApiResponse<unknown>;
    return res.data;
  },

  async getTimeline(complaintId: string) {
    const res = (await api.get(`/timeline/${complaintId}`)) as ApiResponse<ApiTimelineEntry[]>;
    return res.data;
  },

  async getAssignees() {
    const res = (await api.get("/admin/assignees")) as ApiResponse<
      Array<{ id: string; name: string; email: string; role: "admin" | "ngo" | "validator" }>
    >;
    return res.data;
  },

  async getFaceStatus() {
    const res = (await api.get("/admin/face-status")) as ApiResponse<{ enrolled: boolean; enrolledAt: string | null }>;
    return res.data;
  },

  async issueFaceCode(purpose: "replace" | "login" | "delete") {
    const res = (await api.post("/admin/face-code", { purpose })) as ApiResponse<{
      code: string;
      purpose: "replace" | "login" | "delete";
      expiresAt: string | null;
      tempToken?: string;
    }>;
    return res.data;
  },

  async listNgos(status?: string) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    const res = (await api.get(`/admin/ngos${qs}`)) as ApiResponse<NgoOrganization[]>;
    return res.data || [];
  },

  async reviewNgo(id: string, decision: "verified" | "rejected" | "suspended", rejectionReason?: string) {
    const res = (await api.post(`/admin/ngos/${id}/review`, {
      decision,
      ...(rejectionReason ? { rejection_reason: rejectionReason } : {}),
    })) as ApiResponse<NgoOrganization>;
    return res.data;
  },

  async listInitiatives(status?: string) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    const res = (await api.get(`/admin/initiatives${qs}`)) as ApiResponse<CommunityInitiative[]>;
    return res.data || [];
  },

  async moderateInitiative(
    id: string,
    decision: "approved" | "rejected" | "flagged",
    moderationNote?: string
  ) {
    const res = (await api.post(`/admin/initiatives/${id}/moderate`, {
      decision,
      ...(moderationNote ? { moderation_note: moderationNote } : {}),
    })) as ApiResponse<CommunityInitiative>;
    return res.data;
  },

  async reviewInitiativeParticipant(
    initiativeId: string,
    participantId: string,
    decision: "approved" | "rejected",
    note?: string
  ) {
    const res = (await api.post(`/admin/initiatives/${initiativeId}/participants/${participantId}/review`, {
      decision,
      ...(note ? { note } : {}),
    })) as ApiResponse<{ participant: unknown; initiative: CommunityInitiative }>;
    return res.data;
  },

  async listFundraisers(status?: string) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    const res = (await api.get(`/admin/fundraisers${qs}`)) as ApiResponse<AdminFundraiser[]>;
    return res.data || [];
  },

  async listDonations(limit = 100, mode: "live" | "test" = "live") {
    const res = (await api.get(`/admin/donations?limit=${limit}&mode=${mode}`)) as ApiResponse<AdminDonation[]>;
    return res.data || [];
  },

  async reviewFundraiser(id: string, decision: "approved" | "rejected", rejectionReason?: string) {
    const res = (await api.post(`/admin/fundraisers/${id}/review`, {
      decision,
      ...(rejectionReason ? { rejection_reason: rejectionReason } : {}),
    })) as ApiResponse<AdminFundraiser>;
    return res.data;
  },

  async setFundraiserVisibility(id: string, visible: boolean) {
    const res = (await api.patch(`/admin/fundraisers/${id}/visibility`, { visible })) as ApiResponse<AdminFundraiser>;
    return res.data;
  },

  async markFundraiserCollected(id: string, collectionNote?: string) {
    const res = (await api.post(`/admin/fundraisers/${id}/collect`, {
      ...(collectionNote ? { collection_note: collectionNote } : {}),
    })) as ApiResponse<AdminFundraiser>;
    return res.data;
  },
};
