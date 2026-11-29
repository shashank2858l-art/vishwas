import api from "./api";
import type { ApiResponse } from "./api";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "citizen" | "admin" | "ngo" | "validator";
}

interface AuthResult {
  user: AuthUser;
  token: string;
}

export type FaceChallenge = {
  challengeId: string;
  direction: "center" | "left" | "right" | null;
  completed: boolean;
  step?: number;
  totalSteps?: number;
};

const TOKEN_KEY = "vishwas_token";
const USER_KEY = "vishwas_user";

/* ============================================
   AUTH SERVICE — Real API calls only
   ============================================ */

export const authService = {
  async signup(data: { name: string; email: string; phone?: string; password: string }) {
    const res = (await api.post("/auth/signup", data)) as ApiResponse<AuthResult>;
    this.persistAuth(res.data);
    return res.data;
  },

  async login(email: string, password: string) {
    const res = (await api.post("/auth/login", { email, password })) as ApiResponse<AuthResult>;
    this.persistAuth(res.data);
    return res.data;
  },

  async googleLogin(supabaseToken: string) {
    const res = (await api.post("/auth/google", { token: supabaseToken })) as ApiResponse<AuthResult>;
    this.persistAuth(res.data);
    return res.data;
  },

  async adminLogin(email: string, password: string) {
    const res = (await api.post("/auth/admin-login", { email, password })) as ApiResponse<AuthResult>;
    this.persistAuth(res.data);
    return res.data;
  },

  /** Step 1: Password verification only — returns temp token */
  async adminLoginStep1(email: string, password: string) {
    const res = (await api.post("/auth/admin-login-step1", { email, password })) as ApiResponse<{ tempToken: string; requiresFaceEnrollment: boolean }>;
    return res.data;
  },

  /** Step 2: Face verification — returns final auth result */
  async adminLoginStep2(tempToken: string, challengeId: string) {
    const res = (await api.post("/auth/admin-login-step2", { tempToken, challengeId })) as ApiResponse<AuthResult>;
    this.persistAuth(res.data);
    return res.data;
  },

  async verifyAdminFaceCode(tempToken: string, purpose: "enroll" | "replace", code: string) {
    const res = (await api.post("/auth/admin-face-verify-code", { tempToken, purpose, code })) as ApiResponse<{ verified: boolean }>;
    return res.data;
  },

  async beginFaceChallenge(tempToken: string, purpose: "enroll" | "verify" | "replace", consent: boolean, code?: string) {
    const res = (await api.post("/auth/admin-face-challenge", { tempToken, purpose, consent, ...(code ? { code } : {}) })) as ApiResponse<FaceChallenge>;
    return res.data;
  },

  async submitFaceFrame(tempToken: string, challengeId: string, faceImage: string) {
    const res = (await api.post("/auth/admin-face-frame", { tempToken, challengeId, faceImage })) as ApiResponse<FaceChallenge>;
    return res.data;
  },

  async registerAdminFace(tempToken: string, challengeId: string, consent: boolean, code: string) {
    const res = (await api.post("/auth/admin-register-face", { tempToken, challengeId, consent, code })) as ApiResponse<{ tempToken: string }>;
    return res.data;
  },

  async emailAdminRecoveryCode(tempToken: string) {
    await api.post("/auth/admin-recovery-email", { tempToken });
  },

  async recoverAdmin(tempToken: string, code: string) {
    const res = (await api.post("/auth/admin-recovery-login", { tempToken, code })) as ApiResponse<AuthResult>;
    this.persistAuth(res.data);
    return res.data;
  },

  async deleteAdminFace(tempToken: string, code: string) {
    await api.delete("/auth/admin-face", { data: { tempToken, code } });
  },

  logout() {
    if (typeof window === "undefined") return;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },

  getToken(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(TOKEN_KEY);
  },

  getUser(): AuthUser | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  isAuthenticated(): boolean {
    return !!this.getToken();
  },

  isAdmin(): boolean {
    return this.getUser()?.role === "admin";
  },

  persistAuth(result: AuthResult) {
    if (typeof window === "undefined") return;
    localStorage.setItem(TOKEN_KEY, result.token);
    localStorage.setItem(USER_KEY, JSON.stringify(result.user));
  },
};
