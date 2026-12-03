import api, { type ApiResponse } from "./api";
import type { NgoOrganization } from "@/lib/types";

export interface ApplyNgoPayload {
  name: string;
  registration_number?: string;
  description: string;
  focus_areas?: string[];
  website?: string;
  contact_email: string;
  contact_phone?: string;
  city_state?: string;
  proof_document_url?: string;
}

export const ngoService = {
  async listVerified() {
    const res = (await api.get("/ngo/verified")) as ApiResponse<NgoOrganization[]>;
    return res.data || [];
  },

  async getMyOrganization() {
    const res = (await api.get("/ngo/me")) as ApiResponse<NgoOrganization | null>;
    return res.data;
  },

  async apply(payload: ApplyNgoPayload) {
    const res = (await api.post("/ngo/apply", payload)) as ApiResponse<NgoOrganization>;
    return res.data;
  },

  async uploadProof(file: File) {
    const formData = new FormData();
    formData.append("document", file);
    const res = (await api.post("/ngo/upload-proof", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })) as ApiResponse<NgoOrganization>;
    return res.data;
  },
};
