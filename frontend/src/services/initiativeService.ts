import api, { type ApiResponse } from "./api";
import type {
  CommunityInitiative,
  InitiativeActionType,
  InitiativeCategory,
  InitiativeNotification,
  InitiativeType,
  InitiativeUpdateEntry,
} from "@/lib/types";

export interface InitiativeListFilters {
  type?: InitiativeType;
  status?: "upcoming" | "active" | "completed";
  category?: InitiativeCategory;
  organization_id?: string;
  related_complaint_id?: string;
  search?: string;
  lat?: number;
  lng?: number;
  radius_km?: number;
}

export interface CreateInitiativePayload {
  title: string;
  type: InitiativeType;
  action_type: InitiativeActionType;
  category: InitiativeCategory;
  description: string;
  objective: string;
  organization_name?: string;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  starts_at?: string;
  expected_duration?: string;
  registration_deadline?: string | null;
  volunteer_requirements?: string;
  max_volunteers?: number | null;
  contact_info?: string;
  participation_instructions?: string;
  related_complaint_id?: string | null;
  publish?: boolean;
  media_urls?: string[];
}

export const initiativeService = {
  async list(filters: InitiativeListFilters = {}) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        params.set(key, String(value));
      }
    });
    const qs = params.toString();
    const res = (await api.get(`/initiatives${qs ? `?${qs}` : ""}`)) as ApiResponse<CommunityInitiative[]>;
    return res.data || [];
  },

  async listByComplaint(complaintId: string) {
    const res = (await api.get(`/initiatives/by-complaint/${complaintId}`)) as ApiResponse<CommunityInitiative[]>;
    return res.data || [];
  },

  async getById(id: string) {
    const res = (await api.get(`/initiatives/${id}`)) as ApiResponse<CommunityInitiative>;
    return res.data;
  },

  async listMine() {
    const res = (await api.get("/initiatives/my-initiatives")) as ApiResponse<CommunityInitiative[]>;
    return res.data || [];
  },

  async getMyParticipation() {
    const res = (await api.get("/initiatives/my-participation")) as ApiResponse<{
      initiatives: CommunityInitiative[];
      notifications: InitiativeNotification[];
    }>;
    return res.data;
  },

  async create(payload: CreateInitiativePayload) {
    const res = (await api.post("/initiatives", payload)) as ApiResponse<CommunityInitiative>;
    return res.data;
  },

  async update(id: string, payload: Partial<CreateInitiativePayload>) {
    const res = (await api.put(`/initiatives/${id}`, payload)) as ApiResponse<CommunityInitiative>;
    return res.data;
  },

  async publish(id: string) {
    const res = (await api.post(`/initiatives/${id}/publish`, {})) as ApiResponse<CommunityInitiative>;
    return res.data;
  },

  async uploadMedia(id: string, files: File[]) {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    const res = (await api.post(`/initiatives/${id}/upload-media`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })) as ApiResponse<{ urls: string[]; initiative: CommunityInitiative }>;
    return res.data;
  },

  async participate(
    id: string,
    options: {
      participation_type?: "volunteer" | "supporter";
      mobile_number: string;
      share_name_publicly?: boolean;
      note?: string;
    }
  ) {
    const res = (await api.post(`/initiatives/${id}/participate`, options)) as ApiResponse<{
      confirmation: {
        id: string;
        initiative_id: string;
        initiative_title: string;
        starts_at: string;
        location: string;
        participation_type: "volunteer" | "supporter";
        status: string;
      };
      initiative: CommunityInitiative;
    }>;
    return res.data;
  },

  async withdraw(id: string) {
    const res = (await api.delete(`/initiatives/${id}/participate`)) as ApiResponse<{
      withdrawn: boolean;
      initiative: CommunityInitiative | null;
    }>;
    return res.data;
  },

  async postUpdate(
    id: string,
    payload: { update_type?: "update" | "reminder" | "outcome"; title: string; content: string }
  ) {
    const res = (await api.post(`/initiatives/${id}/updates`, payload)) as ApiResponse<InitiativeUpdateEntry>;
    return res.data;
  },

  async complete(id: string, payload: { outcome_summary: string; outcome_media_urls?: string[] }) {
    const res = (await api.post(`/initiatives/${id}/complete`, payload)) as ApiResponse<CommunityInitiative>;
    return res.data;
  },

  async report(id: string, payload: { reason: string; details?: string }) {
    const res = (await api.post(`/initiatives/${id}/report`, payload)) as ApiResponse<{
      flagged: boolean;
    }>;
    return res.data;
  },
};
