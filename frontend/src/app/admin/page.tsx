"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Filter,
  Search,
  Clock,
  Users,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  X,
  Send,
  UserCheck,
  Hammer,
  CircleCheckBig,
  ChevronDown,
  ChevronUp,
  MessageSquarePlus,
  RefreshCw,
  Brain,
  ShieldAlert,
  ShieldCheck,
  XCircle,
  Building2,
  Zap,
  Heart,
  MapPin,
  KeyRound,
  Copy,
  Check,
  ScanFace,
  Sparkles,
  Flag,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Timeline, type TimelineStep } from "@/components/ui/Timeline";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { CreateInitiativeModal } from "@/components/community/CreateInitiativeModal";
import {
  adminService,
  type DashboardStats,
  type AdminFundraiser,
  type AdminDonation,
} from "@/services/adminService";
import { complaintService, type ApiComplaint } from "@/services/complaintService";
import api from "@/services/api";
import { mapApiComplaintToFrontend, mapApiTimelineToFrontend } from "@/lib/apiTransformers";
import { CATEGORIES, PRIORITIES, STATUSES } from "@/lib/constants";
import { getPriorityConfig } from "@/lib/utils";
import type {
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  CommunityInitiative,
  InitiativeApplicantDetail,
} from "@/lib/types";
import { useI18n } from "@/lib/i18n/I18nContext";

/* ============================================
   ADMIN DASHBOARD — API Connected
   ============================================ */

function AdminDashboard() {
  const router = useRouter();
  /* State */
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const { t, formatDateTime, formatCurrency } = useI18n();
  const [filterPriority, setFilterPriority] = useState<ComplaintPriority | "all">("all");
  const [filterCategory, setFilterCategory] = useState<ComplaintCategory | "all">("all");
  const [filterStatus, setFilterStatus] = useState<ComplaintStatus | "all">("all");
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'critical' | 'rejected' | 'initiatives' | 'charity'>('all');
  const [initiatives, setInitiatives] = useState<CommunityInitiative[]>([]);
  const [fundraisers, setFundraisers] = useState<AdminFundraiser[]>([]);
  const [donations, setDonations] = useState<AdminDonation[]>([]);
  const [demoDonations, setDemoDonations] = useState<AdminDonation[]>([]);
  const [donationView, setDonationView] = useState<"test" | "live">(
    process.env.NEXT_PUBLIC_RAZORPAY_MODE === "test" ? "test" : "live",
  );
  const [unavailableSections, setUnavailableSections] = useState<string[]>([]);
  const testMode = process.env.NEXT_PUBLIC_RAZORPAY_MODE === "test";
  const showTestLedger = testMode && donationView === "test";
  const ledger = showTestLedger ? demoDonations : donations;
  const demoTotal = fundraisers.reduce((total, fund) => total + (fund.demo_raised_amount ?? 0), 0);
  const [charityFilter, setCharityFilter] = useState<'all' | 'pending_approval' | 'active' | 'goal_reached' | 'collected' | 'rejected'>('all');
  const [charityRejectTarget, setCharityRejectTarget] = useState<AdminFundraiser | null>(null);
  const [charityRejectReason, setCharityRejectReason] = useState("");
  const [charityActionBusyId, setCharityActionBusyId] = useState<string | null>(null);
  const [initModTarget, setInitModTarget] = useState<{ init: CommunityInitiative; decision: "rejected" | "flagged" } | null>(null);
  const [initModNote, setInitModNote] = useState("");
  const [showCreateInitModal, setShowCreateInitModal] = useState(false);
  const [editingAdminInit, setEditingAdminInit] = useState<CommunityInitiative | null>(null);
  const [participantReviewBusyId, setParticipantReviewBusyId] = useState<string | null>(null);
  const [participantDisagreeTarget, setParticipantDisagreeTarget] = useState<{
    initiative: CommunityInitiative;
    applicant: InitiativeApplicantDetail;
  } | null>(null);
  const [participantDisagreeNote, setParticipantDisagreeNote] = useState("");
  const [charityTotal, setCharityTotal] = useState(0);
  const [assignees, setAssignees] = useState<Array<{ id: string; name: string; email: string; role: "admin" | "ngo" | "validator" }>>([]);
  const [loadingTimeline, setLoadingTimeline] = useState(false);

  /* Face security modal state */
  const [showFaceModal, setShowFaceModal] = useState(false);
  const [faceStatus, setFaceStatus] = useState<{ enrolled: boolean; enrolledAt: string | null } | null>(null);
  const [issuedFaceCode, setIssuedFaceCode] = useState<{
    code: string;
    purpose: "replace" | "login" | "delete";
    expiresAt: string | null;
    tempToken?: string;
  } | null>(null);
  const [faceCodeBusy, setFaceCodeBusy] = useState(false);
  const [faceCodeError, setFaceCodeError] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);

  /* Action modal state */
  const [actionNote, setActionNote] = useState("");
  const [selectedOfficer, setSelectedOfficer] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<ComplaintStatus | "">("");
  const [proofUrl, setProofUrl] = useState("");
  const [modalError, setModalError] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Complaint | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

  /* Load data from API */
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const requests = [
        adminService.getDashboardStats(),
        complaintService.list({ page: 1, limit: 100 }),
        api.get("/fundraisers/total-raised") as Promise<{ data?: { total?: number } }>,
        adminService.getAssignees(),
        adminService.listInitiatives(),
        adminService.listFundraisers(),
        adminService.listDonations(100),
        testMode ? adminService.listDonations(100, "test") : Promise.resolve([] as AdminDonation[]),
      ] as const;
      const sections = ["Dashboard statistics", "Complaints", "Live charity totals", "Assignees",
        "Community initiatives", "Charity funds", "Live donations", "Test receipts"];
      const results = await Promise.allSettled(requests);
      const [statsRes, complaintsRes, charityRes, assigneeList, initList, fundraiserList, donationList, demoList] = results;
      setUnavailableSections(sections.filter((_, index) => results[index].status === "rejected"));

      if (complaintsRes.status === "rejected") {
        const reason = complaintsRes.reason;
        setLoadError(reason instanceof Error ? reason.message : t("admin.loadError"));
        return;
      }

      if (statsRes.status === "fulfilled") setStats(statsRes.value);
      if (charityRes.status === "fulfilled" && charityRes.value.data?.total != null) {
        setCharityTotal(charityRes.value.data.total);
      }
      if (assigneeList.status === "fulfilled") setAssignees(assigneeList.value);
      if (initList.status === "fulfilled") setInitiatives(initList.value);
      if (fundraiserList.status === "fulfilled") setFundraisers(fundraiserList.value);
      if (donationList.status === "fulfilled") setDonations(donationList.value);
      if (demoList.status === "fulfilled") setDemoDonations(demoList.value);

      if (complaintsRes.status === "fulfilled" && complaintsRes.value?.data) {
        const mapped = complaintsRes.value.data.map((c: ApiComplaint) => mapApiComplaintToFrontend(c));
        setComplaints(mapped);

        if (statsRes.status === "rejected") {
          const total = mapped.length;
          const byStatus: Record<string, number> = {};
          mapped.forEach((c: Complaint) => {
            byStatus[c.status] = (byStatus[c.status] || 0) + 1;
          });
          setStats({ total, byStatus, byCategory: {} });
        }
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t("admin.loadError"));
    } finally {
      setIsLoading(false);
    }
  }, [t, testMode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  /* Filtered complaints — now respects active tab */
  const filtered = useMemo(() => {
    let base = complaints;

    // Tab-based pre-filter
    if (activeTab === 'pending') base = base.filter((c) => c.status === 'submitted' && c.aiDecision !== 'rejected');
    else if (activeTab === 'critical') base = base.filter((c) => c.priority === 'critical' && c.status !== 'resolved' && c.status !== 'rejected' && c.aiDecision !== 'rejected');
    else if (activeTab === 'rejected') base = base.filter((c) => c.status === 'rejected' || c.aiDecision === 'rejected');

    const q = searchQuery.trim().toLowerCase();
    return base.filter((c) => {
      if (q) {
        const matches =
          c.id.toLowerCase().includes(q) ||
          c.rawText.toLowerCase().includes(q) ||
          (c.summary || "").toLowerCase().includes(q) ||
          (c.location || "").toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (filterPriority !== "all" && c.priority !== filterPriority) return false;
      if (filterCategory !== "all" && c.category !== filterCategory) return false;
      if (filterStatus !== "all" && c.status !== filterStatus) return false;
      return true;
    });
  }, [complaints, searchQuery, filterPriority, filterCategory, filterStatus, activeTab]);

  // Computed AI stats
  const aiStats = useMemo(() => ({
    pendingReview: complaints.filter(c => c.status === 'submitted' && c.aiDecision !== 'rejected').length,
    autoPublished: complaints.filter(c => c.aiDecision === 'auto_publish').length,
    spamRejected: complaints.filter(c => c.status === 'rejected' || c.aiDecision === 'rejected').length,
    criticalAlerts: complaints.filter(c => c.priority === 'critical' && c.status !== 'resolved' && c.status !== 'rejected' && c.aiDecision !== 'rejected').length,
  }), [complaints]);

  /* Computed stats */
  const computedStats = useMemo(() => ({
    total: stats?.total || complaints.length,
    pending: Math.max(0, (stats?.byStatus?.submitted ?? complaints.filter((c) => c.status === 'submitted').length) - complaints.filter((c) => c.status === 'submitted' && c.aiDecision === 'rejected').length),
    inProgress: (stats?.byStatus?.assigned || 0) + (stats?.byStatus?.under_review || 0) + (stats?.byStatus?.action_taken || 0) + (stats?.byStatus?.escalated || 0),
    resolved: stats?.byStatus?.resolved || 0,
    critical: aiStats.criticalAlerts,
  }), [stats, complaints, aiStats.criticalAlerts]);

  const openComplaintModal = async (complaint: Complaint) => {
    setSelectedComplaint(complaint);
    setModalError("");
    setSelectedStatus("");
    setSelectedOfficer("");
    setActionNote("");
    setProofUrl("");
    if (!complaint._apiId) return;
    setLoadingTimeline(true);
    try {
      const rawTimeline = await adminService.getTimeline(complaint._apiId);
      const timeline = (rawTimeline || []).map(mapApiTimelineToFrontend);
      setSelectedComplaint((prev) => (prev && prev._apiId === complaint._apiId ? { ...prev, timeline } : prev));
    } catch {
      // Keep existing timeline if fetch fails
    } finally {
      setLoadingTimeline(false);
    }
  };

  /* Actions */
  const handleUpdateComplaint = async () => {
    if (!selectedComplaint?._apiId) return;
    setModalError("");
    const trimmedNote = actionNote.trim();
    const trimmedProof = proofUrl.trim();

    if (selectedStatus === "resolved" && !trimmedProof) {
      setModalError(t("admin.modal.proofRequired"));
      return;
    }

    if (trimmedNote.length > 0 && trimmedNote.length < 5) {
      setModalError(t("admin.modal.noteMinLen"));
      return;
    }

    setIsUpdating(true);

    try {
      if (selectedOfficer) {
        const assignee = assignees.find((a) => a.id === selectedOfficer);
        if (!assignee) {
          throw new Error("Selected assignee is invalid.");
        }
        await adminService.assignComplaint(selectedComplaint._apiId, assignee.id, assignee.role);
      }

      const statusChanged = Boolean(
        selectedStatus &&
        selectedStatus !== selectedComplaint.status &&
        !(selectedOfficer && selectedStatus === "assigned")
      );

      if (statusChanged && selectedStatus) {
        await complaintService.update(selectedComplaint._apiId, {
          status: selectedStatus,
          ...(trimmedNote && !trimmedProof ? { note: trimmedNote } : {}),
        });
      }

      if (trimmedProof || (!statusChanged && trimmedNote)) {
        await adminService.addTimelineEntry(
          selectedComplaint._apiId,
          selectedStatus || (selectedOfficer ? "assigned" : selectedComplaint.status),
          trimmedNote.length >= 5 ? trimmedNote : "Proof of resolution provided.",
          trimmedProof ? [trimmedProof] : undefined
        );
      }

      await loadData();
      setSelectedComplaint(null);
      setActionNote("");
      setSelectedOfficer("");
      setSelectedStatus("");
      setProofUrl("");
      setActionNotice({ type: "success", text: t("admin.modal.updatedSuccess", { id: selectedComplaint.id }) });
    } catch (err) {
      setModalError(err instanceof Error ? err.message : t("admin.modal.updateFailed"));
    } finally {
      setIsUpdating(false);
    }
  };

  /* Timeline builder */
  const buildTimelineSteps = (c: Complaint): TimelineStep[] => {
    return c.timeline.map((item, i) => ({
      id: item.id,
      label: STATUSES.some((s) => s.id === item.status) ? t(`status.${item.status}`) : item.status,
      description: item.note,
      timestamp: formatDateTime(item.timestamp),
      status: i === c.timeline.length - 1 ? "active" as const : "completed" as const,
    }));
  };

  const statusIcon = (status: ComplaintStatus) => {
    const icons: Record<string, React.ReactNode> = {
      submitted: <Send size={14} />,
      verified: <CheckCircle2 size={14} />,
      assigned: <UserCheck size={14} />,
      under_review: <Search size={14} />,
      action_taken: <Hammer size={14} />,
      resolved: <CircleCheckBig size={14} />,
      escalated: <AlertTriangle size={14} />,
      rejected: <XCircle size={14} />,
    };
    return icons[status];
  };

  const openFaceSecurity = async () => {
    setShowFaceModal(true);
    setFaceCodeError("");
    try {
      const status = await adminService.getFaceStatus();
      setFaceStatus(status);
    } catch (err) {
      setFaceCodeError(err instanceof Error ? err.message : t("admin.faceModal.loadError"));
    }
  };

  const generateFaceCode = async (purpose: "replace" | "login" | "delete") => {
    setFaceCodeBusy(true);
    setFaceCodeError("");
    setCopiedCode(false);
    try {
      const issued = await adminService.issueFaceCode(purpose);
      setIssuedFaceCode(issued);
    } catch (err) {
      setFaceCodeError(err instanceof Error ? err.message : t("admin.faceModal.genError"));
    } finally {
      setFaceCodeBusy(false);
    }
  };

  const launchFaceReplacement = () => {
    if (!issuedFaceCode?.tempToken || issuedFaceCode.purpose !== "replace") return;
    void navigator.clipboard?.writeText(issuedFaceCode.code).catch(() => {});
    sessionStorage.setItem("vishwas_temp_token", issuedFaceCode.tempToken);
    setShowFaceModal(false);
    router.push("/admin/replace-face");
  };

  /* AI Actions */
  const handleApprove = async (complaint: Complaint) => {
    if (!complaint._apiId) return;
    setActionNotice(null);
    try {
      await adminService.approveComplaint(complaint._apiId);
      await loadData();
      setActionNotice({ type: "success", text: t("admin.modal.approvedSuccess", { id: complaint.id }) });
    } catch (err) {
      setActionNotice({ type: "error", text: err instanceof Error ? err.message : t("admin.modal.approveFailed") });
    }
  };

  const handleReject = (complaint: Complaint) => {
    if (!complaint._apiId) return;
    setRejectTarget(complaint);
    setRejectReason("");
  };

  const submitReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget?._apiId || !rejectReason.trim()) return;
    setIsRejecting(true);
    setActionNotice(null);
    try {
      await adminService.rejectComplaint(rejectTarget._apiId, rejectReason.trim());
      await loadData();
      setActionNotice({ type: "success", text: t("admin.modal.rejectedSuccess", { id: rejectTarget.id }) });
      setRejectTarget(null);
      setRejectReason("");
    } catch (err) {
      setActionNotice({ type: "error", text: err instanceof Error ? err.message : t("admin.modal.rejectFailed") });
    } finally {
      setIsRejecting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-text-muted">{t("admin.loading")}</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <Card variant="outline" padding="lg" className="max-w-md w-full text-center border-danger/30">
          <AlertTriangle size={40} className="text-danger mx-auto mb-4" />
          <h2 className="text-lg font-semibold mb-2">{t("admin.errorTitle")}</h2>
          <p className="text-sm text-text-secondary mb-6">{loadError}</p>
          <Button onClick={loadData} icon={<RefreshCw size={16} />}>{t("common.retry")}</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <LayoutDashboard size={28} className="text-accent" />
              <h1 className="font-display text-2xl sm:text-3xl font-bold">{t("admin.title")}</h1>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={openFaceSecurity} icon={<ScanFace size={14} />}>
                {t("admin.faceSecurity")}
              </Button>
              <Button variant="secondary" size="sm" onClick={loadData} icon={<RefreshCw size={14} />}>
                {t("common.refresh")}
              </Button>
            </div>
          </div>
          <p className="text-text-secondary">{t("admin.overview")}</p>
        </motion.div>

        {unavailableSections.length > 0 && (
          <div role="alert" className="mb-4 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm">
            Could not refresh {unavailableSections.join(", ")}. Use Refresh to try again.
          </div>
        )}

        {actionNotice && (
          <div
            role="status"
            className={`mb-4 p-3 rounded-xl border text-sm flex items-center justify-between gap-2 ${
              actionNotice.type === "success"
                ? "bg-success/10 border-success/30 text-success"
                : "bg-danger/10 border-danger/30 text-danger"
            }`}
          >
            <span>{actionNotice.text}</span>
            <button type="button" onClick={() => setActionNotice(null)} aria-label={t("common.dismiss")}>
              <X size={15} />
            </button>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
          {[
            { label: t("admin.stat.total"), value: computedStats.total, icon: TrendingUp, color: "text-text-primary" },
            { label: t("admin.stat.pending"), value: computedStats.pending, icon: Clock, color: "text-warning" },
            { label: t("admin.stat.inProgress"), value: computedStats.inProgress, icon: Users, color: "text-sky-400" },
            { label: t("admin.stat.resolved"), value: computedStats.resolved, icon: CheckCircle2, color: "text-success" },
            { label: t("admin.stat.critical"), value: computedStats.critical, icon: AlertTriangle, color: "text-danger" },
            { label: testMode ? "Demo charity raised" : t("admin.stat.charity"), value: formatCurrency(testMode ? demoTotal : charityTotal), icon: Heart, color: "text-accent", onClick: () => setActiveTab('charity') },
          ].map((stat) => (
            <Card
              key={stat.label}
              variant="solid"
              padding="md"
              className={stat.onClick ? "cursor-pointer hover:border-accent/50 transition-colors" : undefined}
              onClick={stat.onClick}
            >
              <div className="flex items-center gap-2">
                <stat.icon size={18} className={stat.color} />
                <span className="text-sm text-text-secondary">{stat.label}</span>
              </div>
              <p className={`text-2xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
            </Card>
          ))}
        </div>

        {/* AI Intelligence Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <Card variant="outline" padding="md" className="border-accent/30 bg-accent/5 cursor-pointer hover:bg-accent/10 transition-colors" onClick={() => setActiveTab('all')}>
            <div className="flex items-center gap-2">
              <Brain size={16} className="text-accent" />
              <span className="text-xs text-accent font-semibold uppercase">{t("admin.ai.autoPublished")}</span>
            </div>
            <p className="text-xl font-bold text-accent mt-1">{aiStats.autoPublished}</p>
          </Card>
          <Card variant="outline" padding="md" className="border-warning/30 bg-warning/5 cursor-pointer hover:bg-warning/10 transition-colors" onClick={() => setActiveTab('pending')}>
            <div className="flex items-center gap-2">
              <ShieldAlert size={16} className="text-warning" />
              <span className="text-xs text-warning font-semibold uppercase">{t("admin.ai.pendingReview")}</span>
            </div>
            <p className="text-xl font-bold text-warning mt-1">{aiStats.pendingReview}</p>
          </Card>
          <Card variant="outline" padding="md" className={`border-danger/30 bg-danger/5 cursor-pointer hover:bg-danger/10 transition-colors ${aiStats.criticalAlerts > 0 ? 'animate-pulse' : ''}`} onClick={() => setActiveTab('critical')}>
            <div className="flex items-center gap-2">
              <Zap size={16} className="text-danger" />
              <span className="text-xs text-danger font-semibold uppercase">{t("admin.ai.criticalAlerts")}</span>
            </div>
            <p className="text-xl font-bold text-danger mt-1">{aiStats.criticalAlerts}</p>
          </Card>
          <Card variant="outline" padding="md" className="border-text-muted/30 bg-bg-elevated cursor-pointer hover:bg-bg-surface transition-colors" onClick={() => setActiveTab('rejected')}>
            <div className="flex items-center gap-2">
              <XCircle size={16} className="text-text-muted" />
              <span className="text-xs text-text-muted font-semibold uppercase">{t("admin.ai.spamRejected")}</span>
            </div>
            <p className="text-xl font-bold text-text-muted mt-1">{aiStats.spamRejected}</p>
          </Card>
        </div>

        {/* Tab Navigation */}
        <div className="flex gap-2 mb-4 overflow-x-auto hide-scrollbar">
          {[
            { id: 'all' as const, label: t("admin.tab.all"), icon: LayoutDashboard },
            { id: 'pending' as const, label: t("admin.tab.pending"), icon: ShieldAlert },
            { id: 'critical' as const, label: t("admin.tab.critical"), icon: Zap },
            { id: 'rejected' as const, label: t("admin.tab.rejected"), icon: XCircle },
            {
              id: 'initiatives' as const,
              label: `${t("admin.tab.initiatives")} (${
                initiatives.filter((i) => i.status === 'pending_review' || i.status === 'flagged').length +
                initiatives.reduce(
                  (sum, i) => sum + (i.applicant_details?.filter((a) => a.status === 'pending_approval').length ?? 0),
                  0
                )
              })`,
              icon: Sparkles,
            },
            { id: 'charity' as const, label: `${t("admin.tab.charity")} (${fundraisers.filter((f) => f.status === 'pending_approval' || f.status === 'goal_reached').length})`, icon: Heart },
          ].map(tab => (
            <Button
              key={tab.id}
              variant={activeTab === tab.id ? 'primary' : 'secondary'}
              size="sm"
              icon={<tab.icon size={14} />}
              onClick={() => setActiveTab(tab.id)}
              className="whitespace-nowrap"
            >
              {tab.label}
            </Button>
          ))}
        </div>

        {/* INITIATIVES MODERATION QUEUE */}
        {activeTab === 'initiatives' && (
          <Card variant="outline" padding="none" className="overflow-hidden border-border/50 mb-6">
            <div className="px-5 py-4 border-b border-border/40 bg-bg-surface flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-text-primary">{t("admin.tab.initiatives")}</h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Create and publish community events directly to the Events feed, or moderate submissions.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                icon={<Plus size={14} />}
                onClick={() => {
                  setEditingAdminInit(null);
                  setShowCreateInitModal(true);
                }}
              >
                {t("comm.init.createBtn")}
              </Button>
            </div>
            {initiatives.length === 0 ? (
              <div className="p-12 text-center text-text-muted text-sm">{t("admin.init.empty")}</div>
            ) : (
              <div className="divide-y divide-border/40">
                {initiatives.map((init) => {
                  const applicants = init.applicant_details || [];
                  const pendingApplicantCount = applicants.filter((a) => a.status === "pending_approval").length;
                  return (
                    <div key={init.id} className="p-5 space-y-4">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={init.type === "event" ? "accent" : "warning"}>
                              {t(`comm.init.type.${init.type}`)}
                            </Badge>
                            <Badge
                              variant={
                                init.status === "approved"
                                  ? "success"
                                  : init.status === "pending_review"
                                    ? "warning"
                                    : init.status === "flagged" || init.status === "rejected"
                                      ? "danger"
                                      : "default"
                              }
                            >
                              {t(`comm.init.status.${init.status}`)}
                            </Badge>
                            {init.reports && init.reports.length > 0 && (
                              <Badge variant="danger" icon={<Flag size={11} />}>
                                {t("admin.init.reportsCount", { count: init.reports.length })}
                              </Badge>
                            )}
                            {pendingApplicantCount > 0 && (
                              <Badge variant="warning" icon={<Users size={11} />}>
                                {pendingApplicantCount} Citizen{pendingApplicantCount === 1 ? "" : "s"} Pending Verification
                              </Badge>
                            )}
                          </div>
                          <h4 className="font-semibold text-base text-text-primary">{init.title}</h4>
                          <p className="text-sm text-text-secondary line-clamp-2">{init.description}</p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted">
                            <span>{init.organization?.name || init.organization_name}</span>
                            <span>•</span>
                            <span>{init.location}</span>
                            <span>•</span>
                            <span>{formatDateTime(init.starts_at)}</span>
                            {init.related_complaint && (
                              <>
                                <span>•</span>
                                <span className="text-accent font-medium">{init.related_complaint.complaint_code}</span>
                              </>
                            )}
                          </div>
                          {init.moderation_note && (
                            <p className="text-xs text-warning">{init.moderation_note}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {init.status === "draft" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditingAdminInit(init);
                                setShowCreateInitModal(true);
                              }}
                            >
                              {t("comm.init.editDraft")}
                            </Button>
                          )}
                          {init.status !== "approved" && (
                            <Button
                              variant="primary"
                              size="sm"
                              icon={<CheckCircle2 size={14} />}
                              onClick={async () => {
                                try {
                                  await adminService.moderateInitiative(init.id, "approved");
                                  await loadData();
                                  setActionNotice({ type: "success", text: t("admin.init.approvedSuccess", { title: init.title }) });
                                } catch (err) {
                                  setActionNotice({ type: "error", text: err instanceof Error ? err.message : t("admin.init.moderateFailed") });
                                }
                              }}
                            >
                              {t("admin.approve")}
                            </Button>
                          )}
                          {init.status !== "flagged" && (
                            <Button
                              variant="outline"
                              size="sm"
                              icon={<Flag size={14} />}
                              onClick={() => {
                                setInitModTarget({ init, decision: "flagged" });
                                setInitModNote("");
                              }}
                            >
                              {t("admin.init.flagBtn")}
                            </Button>
                          )}
                          {init.status !== "rejected" && (
                            <Button
                              variant="danger"
                              size="sm"
                              icon={<XCircle size={14} />}
                              onClick={() => {
                                setInitModTarget({ init, decision: "rejected" });
                                setInitModNote("");
                              }}
                            >
                              {t("admin.reject")}
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Citizen Applicants & Identity Verification */}
                      <div className="rounded-xl border border-border/60 bg-bg-surface/70 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
                            <Users size={14} className="text-accent" />
                            <span>Citizen Applications ({applicants.length})</span>
                          </div>
                          <span className="text-xs text-text-muted">
                            Review the application and contact details before approving participation.
                          </span>
                        </div>

                        {applicants.length === 0 ? (
                          <p className="text-xs text-text-muted">No citizen applications submitted yet for this event.</p>
                        ) : (
                          <div className="space-y-2.5">
                            {applicants.map((applicant) => {
                              const isBusy = participantReviewBusyId === applicant.id;
                              return (
                                <div
                                  key={applicant.id}
                                  className="p-3 rounded-lg border border-border/60 bg-bg-elevated flex flex-col md:flex-row md:items-center justify-between gap-3"
                                >
                                  <div className="space-y-1.5 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-semibold text-sm text-text-primary">
                                        {applicant.applicant_name || "Citizen"}
                                      </span>
                                      <Badge
                                        variant={
                                          applicant.status === "approved" || applicant.status === "attended" || applicant.status === "registered"
                                            ? "success"
                                            : applicant.status === "pending_approval"
                                              ? "warning"
                                              : "danger"
                                        }
                                      >
                                        {applicant.status === "pending_approval"
                                          ? "Pending Verification"
                                          : applicant.status === "rejected"
                                            ? "Disagreed"
                                            : "Approved"}
                                      </Badge>
                                      <span className="text-xs text-text-muted capitalize">
                                        Role: {applicant.participation_type}
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-1 text-xs">
                                      <div>
                                        <span className="text-text-muted">Email: </span>
                                        <span className="text-text-primary break-all">
                                          {applicant.applicant_email || "—"}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-text-muted">Mobile: </span>
                                        <span className="font-mono font-semibold text-text-primary">
                                          {applicant.mobile_number || "Not provided"}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="text-text-muted">Applied: </span>
                                        <span className="text-text-secondary">
                                          {formatDateTime(applicant.applied_at)}
                                        </span>
                                      </div>
                                    </div>

                                    {applicant.note && (
                                      <p className="text-xs text-text-secondary">
                                        <span className="text-text-muted">Citizen Note: </span>
                                        {applicant.note}
                                      </p>
                                    )}
                                    {applicant.verification_note && (
                                      <p className="text-xs text-warning">
                                        <span className="font-medium">Admin Note: </span>
                                        {applicant.verification_note}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {applicant.status !== "approved" && (
                                      <Button
                                        variant="primary"
                                        size="sm"
                                        loading={isBusy}
                                        icon={<ShieldCheck size={14} />}
                                        onClick={async () => {
                                          setParticipantReviewBusyId(applicant.id);
                                          try {
                                            await adminService.reviewInitiativeParticipant(init.id, applicant.id, "approved");
                                            await loadData();
                                            setActionNotice({
                                              type: "success",
                                              text: `Verified & approved ${applicant.applicant_name || "citizen"} for "${init.title}".`,
                                            });
                                          } catch (err) {
                                            setActionNotice({
                                              type: "error",
                                              text: err instanceof Error ? err.message : "Could not approve citizen application.",
                                            });
                                          } finally {
                                            setParticipantReviewBusyId(null);
                                          }
                                        }}
                                      >
                                        Verify &amp; Approve
                                      </Button>
                                    )}
                                    {applicant.status !== "rejected" && (
                                      <Button
                                        variant="danger"
                                        size="sm"
                                        disabled={isBusy}
                                        icon={<XCircle size={14} />}
                                        onClick={() => {
                                          setParticipantDisagreeTarget({ initiative: init, applicant });
                                          setParticipantDisagreeNote(applicant.verification_note || "");
                                        }}
                                      >
                                        Disagree
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        )}

        {/* CHARITY FUNDS & VERIFIED RAZORPAY DONATIONS */}
        {activeTab === 'charity' && (
          <div className="space-y-6 mb-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Card variant="outline" padding="md" className="border-warning/30 bg-warning/5">
                <p className="text-xs font-semibold uppercase text-warning">Pending Approval</p>
                <p className="text-2xl font-bold text-warning mt-1">
                  {fundraisers.filter((f) => f.status === "pending_approval").length}
                </p>
              </Card>
              <Card variant="outline" padding="md" className="border-accent/30 bg-accent/5">
                <p className="text-xs font-semibold uppercase text-accent">Active Campaigns</p>
                <p className="text-2xl font-bold text-accent mt-1">
                  {fundraisers.filter((f) => f.status === "active").length}
                </p>
              </Card>
              <Card variant="outline" padding="md" className="border-success/30 bg-success/5">
                <p className="text-xs font-semibold uppercase text-success">Goal Reached (To Tick)</p>
                <p className="text-2xl font-bold text-success mt-1">
                  {fundraisers.filter((f) => f.status === "goal_reached" || (f.status === "active" && f.goal_amount > 0 && f.raised_amount >= f.goal_amount)).length}
                </p>
              </Card>
              <Card variant="outline" padding="md">
                <p className="text-xs font-semibold uppercase text-text-muted">
                  {testMode ? "Demo raised" : "Verified Razorpay Raised"}
                </p>
                <p className="text-2xl font-bold text-text-primary mt-1">{formatCurrency(testMode ? demoTotal : charityTotal)}</p>
                {testMode && <p className="text-xs text-text-muted">Live raised {formatCurrency(charityTotal)}</p>}
              </Card>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "all", label: "All Requests" },
                  { id: "pending_approval", label: "Pending Approval" },
                  { id: "active", label: "Active" },
                  { id: "goal_reached", label: "Goal Reached" },
                  { id: "collected", label: "Collected" },
                  { id: "rejected", label: "Rejected" },
                ] as const
              ).map((f) => (
                <Button
                  key={f.id}
                  variant={charityFilter === f.id ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => setCharityFilter(f.id)}
                >
                  {f.label}
                </Button>
              ))}
            </div>

            <Card variant="outline" padding="none" className="overflow-hidden border-border/50">
              <div className="px-5 py-4 border-b border-border/40 bg-bg-surface">
                <h3 className="font-bold text-text-primary">Funding Requests & Collection Approval</h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Approve requests before they appear publicly. Once the expected goal is raised into Razorpay, tick Mark Collected.
                </p>
              </div>
              {fundraisers.filter((f) => charityFilter === "all" || f.status === charityFilter).length === 0 ? (
                <div className="p-10 text-center text-text-muted text-sm">
                  No charity funding requests in this view.
                </div>
              ) : (
                <div className="divide-y divide-border/40">
                  {fundraisers
                    .filter((f) => charityFilter === "all" || f.status === charityFilter)
                    .map((fund) => {
                      const showDemo = testMode && fund.demo_raised_amount !== undefined;
                      const raised = showDemo ? fund.demo_raised_amount ?? 0 : fund.raised_amount;
                      const pct = fund.goal_amount > 0 ? Math.min(100, (raised / fund.goal_amount) * 100) : 0;
                      const readyToCollect =
                        fund.status === "goal_reached" ||
                        fund.status === "completed" ||
                        (fund.status === "active" && fund.goal_amount > 0 && fund.raised_amount >= fund.goal_amount);
                      const canHide = readyToCollect || fund.status === "collected" ||
                        (showDemo && fund.status === "active" && fund.goal_amount > 0 && raised >= fund.goal_amount);
                      const statusVariant =
                        fund.status === "collected"
                          ? "success"
                          : fund.status === "goal_reached"
                          ? "warning"
                          : fund.status === "active"
                          ? "accent"
                          : fund.status === "rejected"
                          ? "danger"
                          : "warning";

                      return (
                        <div key={fund.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-base text-text-primary">{fund.title}</span>
                              <Badge variant={statusVariant}>
                                {fund.status === "pending_approval"
                                  ? "Pending Approval"
                                  : fund.status === "goal_reached"
                                  ? "Goal Reached"
                                  : fund.status === "collected"
                                  ? "Collected ✓"
                                  : fund.status}
                              </Badge>
                              <Badge variant="outline">{fund.category}</Badge>
                              {fund.hidden_from_public && <Badge variant="outline">Hidden from public</Badge>}
                            </div>
                            <p className="text-sm text-text-secondary line-clamp-2">{fund.description}</p>
                            <div className="max-w-md pt-1">
                              <div className="flex justify-between text-xs font-medium mb-1">
                                <span className="text-accent">{showDemo ? "Demo raised" : "Raised"} {formatCurrency(raised)}</span>
                                <span className="text-text-muted">Goal {formatCurrency(fund.goal_amount)} ({Math.round(pct)}%)</span>
                              </div>
                              <div className="h-1.5 w-full bg-bg-surface rounded-full overflow-hidden">
                                <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted pt-1">
                              <span>By: {fund.creator_name}{fund.creator_email ? ` (${fund.creator_email})` : ""}</span>
                              <span>•</span>
                              {showDemo && <span>{fund.demo_donor_count ?? 0} test payments</span>}
                              <span>{fund.donor_count} verified donors</span>
                              <span>•</span>
                              <span>{formatDateTime(fund.created_at)}</span>
                            </div>
                            {fund.rejection_reason && (
                              <p className="text-xs text-danger">Rejected: {fund.rejection_reason}</p>
                            )}
                            {fund.collected_at && (
                              <p className="text-xs text-success">
                                Marked collected on {formatDateTime(fund.collected_at)}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {(fund.status === "pending_approval" || fund.status === "rejected") && (
                              <Button
                                variant="primary"
                                size="sm"
                                loading={charityActionBusyId === fund.id}
                                icon={<CheckCircle2 size={14} />}
                                onClick={async () => {
                                  setCharityActionBusyId(fund.id);
                                  try {
                                    await adminService.reviewFundraiser(fund.id, "approved");
                                    await loadData();
                                    setActionNotice({ type: "success", text: `"${fund.title}" approved and live for Razorpay donations.` });
                                  } catch (err) {
                                    setActionNotice({ type: "error", text: err instanceof Error ? err.message : "Could not approve fundraiser." });
                                  } finally {
                                    setCharityActionBusyId(null);
                                  }
                                }}
                              >
                                {t("admin.approve")}
                              </Button>
                            )}
                            {fund.status === "pending_approval" && (
                              <Button
                                variant="danger"
                                size="sm"
                                icon={<XCircle size={14} />}
                                onClick={() => {
                                  setCharityRejectTarget(fund);
                                  setCharityRejectReason("");
                                }}
                              >
                                {t("admin.reject")}
                              </Button>
                            )}
                            {readyToCollect && (
                              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-success/40 bg-success/10 text-success text-sm font-medium cursor-pointer hover:bg-success/15">
                                <input
                                  type="checkbox"
                                  checked={false}
                                  disabled={charityActionBusyId === fund.id}
                                  onChange={async () => {
                                    setCharityActionBusyId(fund.id);
                                    try {
                                      await adminService.markFundraiserCollected(fund.id, "Goal collected via Razorpay");
                                      await loadData();
                                      setActionNotice({ type: "success", text: `"${fund.title}" ticked as collected.` });
                                    } catch (err) {
                                      setActionNotice({ type: "error", text: err instanceof Error ? err.message : "Could not mark fundraiser collected." });
                                    } finally {
                                      setCharityActionBusyId(null);
                                    }
                                  }}
                                  className="h-4 w-4 accent-emerald-600 rounded"
                                />
                                <span>Mark Goal Collected</span>
                              </label>
                            )}
                            {(canHide || fund.hidden_from_public) && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                loading={charityActionBusyId === fund.id}
                                disabled={charityActionBusyId === fund.id}
                                onClick={async () => {
                                  const visible = Boolean(fund.hidden_from_public);
                                  setCharityActionBusyId(fund.id);
                                  try {
                                    await adminService.setFundraiserVisibility(fund.id, visible);
                                    await loadData();
                                    setActionNotice({ type: "success", text: visible
                                      ? "Fundraiser is visible on the public site again."
                                      : "Fundraiser hidden from the public site." });
                                  } catch (err) {
                                    setActionNotice({ type: "error", text: err instanceof Error ? err.message : "Could not update fundraiser visibility." });
                                  } finally {
                                    setCharityActionBusyId(null);
                                  }
                                }}
                              >
                                {fund.hidden_from_public ? "Show on public site" : "Hide from public"}
                              </Button>
                            )}
                            {fund.status === "collected" && (
                              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-success/30 bg-success/10 text-success text-sm font-medium">
                                <input type="checkbox" checked readOnly className="h-4 w-4 accent-emerald-600 rounded" />
                                <span>Collected</span>
                              </label>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </Card>

            {/* Verified Razorpay Transactions Ledger */}
            <Card variant="outline" padding="none" className="overflow-hidden border-border/50">
              <div className="px-5 py-4 border-b border-border/40 bg-bg-surface">
                <h3 className="font-bold text-text-primary">
                  {showTestLedger ? "Test Payment Receipts" : "Verified Razorpay Transactions"}
                </h3>
                {testMode && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant={showTestLedger ? "primary" : "outline"}
                      aria-pressed={showTestLedger} onClick={() => setDonationView("test")}>
                      Test receipts
                    </Button>
                    <Button type="button" size="sm" variant={showTestLedger ? "outline" : "primary"}
                      aria-pressed={!showTestLedger} onClick={() => setDonationView("live")}>
                      Live transactions
                    </Button>
                  </div>
                )}
              </div>
              {ledger.length === 0 ? (
                <div className="p-10 text-center text-text-muted text-sm">
                  {showTestLedger ? "No test receipts recorded yet." : "No verified Razorpay transactions recorded yet."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-bg-surface text-xs uppercase text-text-muted border-b border-border/40">
                      <tr>
                        <th className="px-4 py-3">Donor</th>
                        <th className="px-4 py-3">Campaign</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">{showTestLedger ? "Test receipt reference" : "Razorpay Payment ID"}</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Verified At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {ledger.map((d) => (
                        <tr key={d.id} className="hover:bg-bg-surface/50">
                          <td className="px-4 py-3">
                            <p className="font-medium text-text-primary">{d.donor_name}</p>
                            {d.donor_email && <p className="text-xs text-text-muted">{d.donor_email}</p>}
                          </td>
                          <td className="px-4 py-3 text-text-secondary">
                            {d.fundraiser?.title || d.fundraiser_id}
                          </td>
                          <td className="px-4 py-3 font-bold text-accent">
                            {formatCurrency(d.amount)}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-text-secondary">
                            {d.razorpay_payment_id || (showTestLedger ? d.id : "—")}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={showTestLedger ? "outline" : "success"} size="sm">
                              {showTestLedger ? "Test payment" : "Verified"}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-xs text-text-muted">
                            {formatDateTime(d.verified_at || d.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        )}

        {/* Complaints Queue & Search/Table */}
        {activeTab !== 'initiatives' && activeTab !== 'charity' && (
        <>

        {/* Search + Filters */}
        <Card variant="solid" padding="md" className="mb-6">
          <div className="flex flex-col sm:flex-row gap-3">
            <Input
              inputSize="md"
              placeholder={t("admin.searchPh")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              icon={<Search size={16} />}
              className="flex-1"
            />
            <Button
              variant="secondary"
              size="md"
              icon={<Filter size={16} />}
              onClick={() => setShowFilters(!showFilters)}
              iconRight={showFilters ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            >
              {t("admin.filters")}
            </Button>
          </div>

          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-border">
                  <select
                    value={filterPriority}
                    onChange={(e) => setFilterPriority(e.target.value as ComplaintPriority | "all")}
                    className="bg-bg-elevated border border-border rounded-lg px-3 py-2 text-sm text-text-primary"
                  >
                    <option value="all">{t("admin.allPriorities")}</option>
                    {PRIORITIES.map((p) => (
                      <option key={p.id} value={p.id}>{t(`priority.${p.id}`)}</option>
                    ))}
                  </select>

                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value as ComplaintCategory | "all")}
                    className="bg-bg-elevated border border-border rounded-lg px-3 py-2 text-sm text-text-primary"
                  >
                    <option value="all">{t("admin.allCategories")}</option>
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{t(`cat.${c.id}`)}</option>
                    ))}
                  </select>

                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value as ComplaintStatus | "all")}
                    className="bg-bg-elevated border border-border rounded-lg px-3 py-2 text-sm text-text-primary"
                  >
                    <option value="all">{t("admin.allStatuses")}</option>
                    {STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>{t(`status.${s.id}`)}</option>
                    ))}
                  </select>

                  {(filterPriority !== "all" || filterCategory !== "all" || filterStatus !== "all") && (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<X size={14} />}
                      onClick={() => { setFilterPriority("all"); setFilterCategory("all"); setFilterStatus("all"); }}
                    >
                      {t("common.clear")}
                    </Button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>

        {/* Complaint Data Table */}
        <Card variant="outline" padding="none" className="overflow-hidden border-border/50">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-bg-surface/50 border-b border-border/50 text-text-muted text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4 font-medium">{t("admin.col.idPriority")}</th>
                  <th className="px-6 py-4 font-medium">{t("admin.col.category")}</th>
                  <th className="px-6 py-4 font-medium hidden md:table-cell">{t("admin.col.details")}</th>
                  <th className="px-6 py-4 font-medium">{t("admin.col.ai")}</th>
                  <th className="px-6 py-4 font-medium text-right">{t("admin.col.status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-text-muted">
                      {t("admin.emptyTable")}
                    </td>
                  </tr>
                ) : (
                  filtered.map((complaint, i) => {
                    const priority = getPriorityConfig(complaint.priority);
                    const category = CATEGORIES.find((c) => c.id === complaint.category);
                    const statusConfig = STATUSES.find((s) => s.id === complaint.status);

                    return (
                      <motion.tr
                        key={complaint.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.03 }}
                        onClick={() => { void openComplaintModal(complaint); }}
                        className="hover:bg-bg-elevated/50 cursor-pointer transition-colors group"
                      >
                        <td className="px-6 py-4">
                          <div className="flex flex-col gap-1.5">
                            <span className="font-mono text-xs text-text-secondary group-hover:text-text-primary transition-colors">{complaint.id}</span>
                            <div>
                              <Badge
                                variant={priority.id === "critical" ? "danger" : priority.id === "high" ? "warning" : "default"}
                                size="sm"
                                pulse={priority.id === "critical"}
                              >
                                {t(`priority.${priority.id}`)}
                              </Badge>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex flex-col gap-1.5 items-start">
                            <span className="font-medium text-text-primary">{category ? t(`cat.${category.id}`) : complaint.category}</span>
                            <div className="flex gap-1">
                              {complaint.reportingMode === "anonymous" && <Badge variant="outline" size="sm">{t("admin.anonTag")}</Badge>}
                              {complaint.reportingMode === "proxy" && <Badge variant="outline" size="sm">{t("admin.proxyTag")}</Badge>}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 hidden md:table-cell">
                          <div className="max-w-[400px]">
                            <p className="text-text-primary truncate mb-1">{complaint.summary || complaint.rawText}</p>
                            <div className="flex items-center gap-3 text-xs text-text-muted">
                              <span>{formatDateTime(complaint.createdAt)}</span>
                              <span>•</span>
                              <span>{t("admin.votesCount", { count: complaint.communityVotes })}</span>
                              {complaint.location && (
                                <>
                                  <span>•</span>
                                  <span className="truncate max-w-[120px]">{complaint.location}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            {complaint.aiDecision && (
                              <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                                complaint.aiDecision === 'auto_publish' ? 'bg-success/10 text-success' :
                                complaint.aiDecision === 'pending_review' ? 'bg-warning/10 text-warning' :
                                'bg-danger/10 text-danger'
                              }`}>
                                {complaint.aiDecision === 'auto_publish' ? <ShieldCheck size={10} /> : complaint.aiDecision === 'pending_review' ? <ShieldAlert size={10} /> : <XCircle size={10} />}
                                {complaint.aiDecision === 'auto_publish' ? t("admin.aiOk") : complaint.aiDecision === 'pending_review' ? t("admin.aiReview") : t("admin.aiSpam")}
                              </span>
                            )}
                            {complaint.department && (
                              <span className="text-[10px] text-text-muted truncate max-w-[100px]" title={complaint.department}>
                                <Building2 size={10} className="inline mr-0.5" />{complaint.department.split(' ')[0]}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          <div className="flex items-center gap-2 justify-end">
                            {/* Approve / Reject buttons for submitted complaints */}
                            {complaint.status === 'submitted' && (
                              <>
                                <button type="button" onClick={(e) => { e.stopPropagation(); void handleApprove(complaint); }} className="p-1.5 rounded-lg bg-success/10 text-success hover:bg-success/20 transition-colors" title={t("admin.approve")}>
                                  <CheckCircle2 size={14} />
                                </button>
                                {complaint.aiDecision !== 'rejected' && (
                                  <button type="button" onClick={(e) => { e.stopPropagation(); handleReject(complaint); }} className="p-1.5 rounded-lg bg-danger/10 text-danger hover:bg-danger/20 transition-colors" title={t("admin.reject")}>
                                    <XCircle size={14} />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                          <Badge
                            variant={
                              complaint.status === "resolved" ? "success" :
                              complaint.status === "rejected" ? "danger" :
                              complaint.status === "action_taken" ? "warning" :
                              "accent"
                            }
                            size="md"
                            icon={statusIcon(complaint.status)}
                          >
                            {statusConfig ? t(`status.${statusConfig.id}`) : complaint.status}
                          </Badge>
                        </td>
                      </motion.tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
        </>
        )}

        {/* Detail Modal */}
        <Modal
          open={!!selectedComplaint}
          onClose={() => { setSelectedComplaint(null); setActionNote(""); setSelectedOfficer(""); setSelectedStatus(""); setProofUrl(""); setModalError(""); setLoadingTimeline(false); }}
          title={selectedComplaint ? t("admin.modal.title", { id: selectedComplaint.id }) : ""}
          size="lg"
        >
          {selectedComplaint && (
            <div className="space-y-6">
              {/* Complaint info */}
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <Badge
                    variant={getPriorityConfig(selectedComplaint.priority).id === "critical" ? "danger" : "warning"}
                    size="md"
                    pulse={selectedComplaint.priority === "critical"}
                  >
                    {t("process.ai.prioritySuffix", { priority: t(`priority.${getPriorityConfig(selectedComplaint.priority).id}`) })}
                  </Badge>
                  <Badge variant="accent" size="md">
                    {t(`cat.${selectedComplaint.category}`)}
                  </Badge>
                  <Badge variant="default" size="md">
                    {STATUSES.some((s) => s.id === selectedComplaint.status) ? t(`status.${selectedComplaint.status}`) : selectedComplaint.status}
                  </Badge>
                </div>

                <div className="p-3 rounded-xl bg-bg-primary border border-border mt-3">
                  <p className="text-xs text-text-muted uppercase tracking-wide mb-1">{t("admin.modal.original")}</p>
                  <p className="text-sm text-text-primary leading-relaxed">{selectedComplaint.rawText}</p>
                </div>

                {selectedComplaint.summary && (
                  <div className="p-3 rounded-xl bg-accent/5 border border-accent/20 mt-3">
                    <p className="text-xs text-accent uppercase tracking-wide mb-1">{t("admin.modal.aiSummary")}</p>
                    <p className="text-sm text-text-primary leading-relaxed">{selectedComplaint.summary}</p>
                  </div>
                )}

                <div className="flex gap-4 mt-3 text-xs text-text-muted">
                  <span>{t("admin.modal.votes", { count: selectedComplaint.communityVotes })}</span>
                  <span>{t("admin.modal.trustScore", { score: selectedComplaint.genuinenessScore })}</span>
                </div>

                {selectedComplaint.mediaUrls.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {selectedComplaint.mediaUrls.map((url, idx) => (
                      <a key={idx} href={url} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-border bg-bg-surface aspect-video">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={`Evidence ${idx + 1}`} className="w-full h-full object-cover" />
                      </a>
                    ))}
                  </div>
                )}

                {selectedComplaint.location && (
                  <div className="p-3 rounded-xl bg-bg-elevated border border-border mt-3 flex items-start gap-3">
                    <MapPin size={20} className="text-accent shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-text-primary mb-1">{t("admin.modal.location")}</p>
                      <p className="text-sm text-text-secondary">{selectedComplaint.location}</p>
                      <a 
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedComplaint.location)}`} 
                        target="_blank" 
                        rel="noreferrer"
                        className="text-xs text-accent hover:underline font-medium mt-2 inline-block"
                      >
                        {t("admin.modal.mapsLink")}
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Timeline */}
              {loadingTimeline ? (
                <p className="text-xs text-text-muted">{t("admin.modal.loadingTl")}</p>
              ) : selectedComplaint.timeline.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-3 flex items-center gap-2">
                    <Clock size={16} className="text-accent" /> {t("admin.modal.timeline")}
                  </h4>
                  <Timeline steps={buildTimelineSteps(selectedComplaint)} />
                </div>
              )}

              {/* Action panel */}
              <div className="border-t border-border pt-4">
                <h4 className="font-semibold mb-3 flex items-center gap-2">
                  <MessageSquarePlus size={16} className="text-accent" /> {t("admin.modal.takeAction")}
                </h4>

                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm text-text-secondary mb-1 block">{t("admin.modal.assignOfficial")}</label>
                      <select
                        value={selectedOfficer}
                        onChange={(e) => setSelectedOfficer(e.target.value)}
                        className="w-full bg-bg-elevated border border-border rounded-xl px-3 py-2.5 text-sm text-text-primary"
                      >
                        <option value="">{t("admin.modal.selectOfficial")}</option>
                        {assignees.map((o) => (
                          <option key={o.id} value={o.id}>{o.name} ({o.role})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-sm text-text-secondary mb-1 block">{t("admin.modal.updateStatus")}</label>
                      <select
                        value={selectedStatus}
                        onChange={(e) => setSelectedStatus(e.target.value as ComplaintStatus)}
                        className="w-full bg-bg-elevated border border-border rounded-xl px-3 py-2.5 text-sm text-text-primary"
                      >
                        <option value="">{t("admin.modal.selectStatus")}</option>
                        {STATUSES.map((s) => (
                          <option key={s.id} value={s.id}>{t(`status.${s.id}`)}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <Textarea
                    label={t("admin.modal.actionNote")}
                    placeholder={t("admin.modal.actionNotePh")}
                    value={actionNote}
                    onChange={(e) => setActionNote(e.target.value)}
                    className="min-h-[80px]"
                  />

                  {selectedStatus === "resolved" && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      className="overflow-hidden"
                    >
                      <Input
                        label={t("admin.modal.proofLabel")}
                        placeholder={t("admin.modal.proofPh")}
                        value={proofUrl}
                        onChange={(e) => setProofUrl(e.target.value)}
                        className="w-full"
                        required
                      />
                    </motion.div>
                  )}

                  {modalError && (
                    <p role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-sm text-danger">
                      {modalError}
                    </p>
                  )}

                  <div className="flex justify-end gap-2 mt-4">
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => { setSelectedComplaint(null); setActionNote(""); setModalError(""); }}
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button
                      size="md"
                      onClick={handleUpdateComplaint}
                      loading={isUpdating}
                      disabled={!actionNote.trim() && !selectedStatus && !selectedOfficer && !proofUrl.trim()}
                      icon={<Send size={16} />}
                    >
                      {t("admin.modal.updateBtn")}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </Modal>

        {/* Face Security Modal */}
        <Modal
          open={showFaceModal}
          onClose={() => { setShowFaceModal(false); setIssuedFaceCode(null); setFaceCodeError(""); }}
          title={t("admin.faceModal.title")}
          description={t("admin.faceModal.desc")}
          size="md"
        >
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-bg-surface border border-border flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={18} className="text-accent" />
                <div>
                  <p className="text-sm font-medium text-text-primary">
                    {faceStatus?.enrolled ? t("admin.faceModal.enrolled") : t("admin.faceModal.checking")}
                  </p>
                  {faceStatus?.enrolledAt && (
                    <p className="text-xs text-text-muted">{t("admin.faceModal.enrolledAt", { date: formatDateTime(faceStatus.enrolledAt) })}</p>
                  )}
                </div>
              </div>
              <Badge variant="accent" size="sm">{t("admin.faceModal.encrypted")}</Badge>
            </div>

            {faceCodeError && (
              <p className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-sm text-danger">{faceCodeError}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Button
                variant="primary"
                size="sm"
                loading={faceCodeBusy}
                icon={<ScanFace size={15} />}
                onClick={() => { void generateFaceCode("replace"); }}
              >
                {t("admin.faceModal.changeCode")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                loading={faceCodeBusy}
                icon={<KeyRound size={15} />}
                onClick={() => { void generateFaceCode("login"); }}
              >
                {t("admin.faceModal.backupCode")}
              </Button>
            </div>

            {issuedFaceCode && (
              <div className="p-4 rounded-xl bg-bg-elevated border border-accent/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-accent">
                    {issuedFaceCode.purpose === "replace"
                      ? t("admin.faceModal.replaceCodeLabel")
                      : t("admin.faceModal.backupCodeLabel")}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(issuedFaceCode.code);
                      setCopiedCode(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                  >
                    {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                    {copiedCode ? t("common.copied") : t("common.copy")}
                  </button>
                </div>
                <code className="block w-full p-2.5 rounded-lg bg-bg-primary border border-border font-mono text-sm text-text-primary break-all select-all">
                  {issuedFaceCode.code}
                </code>
                <p className="text-xs text-text-muted">
                  {t("admin.faceModal.singleUse")}
                  {issuedFaceCode.expiresAt ? ` · ${t("admin.faceModal.expires", { date: formatDateTime(issuedFaceCode.expiresAt) })}` : ""}. {t("admin.faceModal.keepPrivate")}
                </p>
                {issuedFaceCode.purpose === "replace" && issuedFaceCode.tempToken && (
                  <Button className="w-full" size="md" icon={<ScanFace size={16} />} onClick={launchFaceReplacement}>
                    {t("admin.faceModal.launchReplace")}
                  </Button>
                )}
              </div>
            )}
          </div>
        </Modal>

        {/* Reject Complaint Modal */}
        <Modal
          open={!!rejectTarget}
          onClose={() => { setRejectTarget(null); setRejectReason(""); }}
          title={rejectTarget ? t("admin.rejectModal.title", { id: rejectTarget.id }) : t("admin.rejectModal.titleDefault")}
          description={t("admin.rejectModal.desc")}
          size="sm"
        >
          <form onSubmit={submitReject} className="space-y-4">
            <Textarea
              label={t("admin.rejectModal.reasonLabel")}
              placeholder={t("admin.rejectModal.reasonPh")}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="min-h-[96px]"
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => { setRejectTarget(null); setRejectReason(""); }}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="danger" size="sm" loading={isRejecting} disabled={!rejectReason.trim()}>
                {t("admin.rejectModal.confirm")}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Initiative Flag / Reject Modal */}
        <Modal
          open={!!initModTarget}
          onClose={() => { setInitModTarget(null); setInitModNote(""); }}
          title={initModTarget ? t("admin.init.moderateTitle", { title: initModTarget.init.title }) : ""}
          size="sm"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!initModTarget) return;
              try {
                await adminService.moderateInitiative(initModTarget.init.id, initModTarget.decision, initModNote);
                setInitModTarget(null);
                setInitModNote("");
                await loadData();
                setActionNotice({ type: "success", text: t("admin.init.moderatedSuccess") });
              } catch (err) {
                setActionNotice({ type: "error", text: err instanceof Error ? err.message : t("admin.init.moderateFailed") });
              }
            }}
            className="space-y-4"
          >
            <Textarea
              label={t("admin.rejectModal.reasonLabel")}
              value={initModNote}
              onChange={(e) => setInitModNote(e.target.value)}
              className="min-h-[84px]"
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setInitModTarget(null)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="danger" size="sm" disabled={initModNote.trim().length < 5}>
                {t("common.submit")}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Create / Edit Event / Initiative Modal */}
        <CreateInitiativeModal
          open={showCreateInitModal}
          onClose={() => {
            setShowCreateInitModal(false);
            setEditingAdminInit(null);
          }}
          editing={editingAdminInit}
          organization={null}
          availableComplaints={complaints}
          onSaved={(saved) => {
            setInitiatives((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)]);
            void loadData();
            setActionNotice({
              type: "success",
              text:
                saved.status === "draft"
                  ? t("comm.init.savedDraftNotice")
                  : t("comm.init.approvedLiveNotice"),
            });
          }}
        />

        {/* Disagree Citizen Application Modal */}
        <Modal
          open={Boolean(participantDisagreeTarget)}
          onClose={() => {
            setParticipantDisagreeTarget(null);
            setParticipantDisagreeNote("");
          }}
          title={
            participantDisagreeTarget
              ? `Disagree Application: ${participantDisagreeTarget.applicant.applicant_name || "Citizen"}`
              : "Disagree Application"
          }
          size="sm"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!participantDisagreeTarget) return;
              const { initiative, applicant } = participantDisagreeTarget;
              setParticipantReviewBusyId(applicant.id);
              try {
                await adminService.reviewInitiativeParticipant(
                  initiative.id,
                  applicant.id,
                  "rejected",
                  participantDisagreeNote.trim() || undefined
                );
                setParticipantDisagreeTarget(null);
                setParticipantDisagreeNote("");
                await loadData();
                setActionNotice({
                  type: "success",
                  text: `Disagreed ${applicant.applicant_name || "citizen"} application for "${initiative.title}".`,
                });
              } catch (err) {
                setActionNotice({
                  type: "error",
                  text: err instanceof Error ? err.message : "Could not disagree application.",
                });
              } finally {
                setParticipantReviewBusyId(null);
              }
            }}
            className="space-y-4"
          >
            {participantDisagreeTarget && (
              <div className="p-3 rounded-lg bg-bg-surface border border-border text-xs space-y-1">
                <div>
                  <span className="text-text-muted">Event: </span>
                  <span className="font-medium text-text-primary">{participantDisagreeTarget.initiative.title}</span>
                </div>
                <div>
                  <span className="text-text-muted">Mobile: </span>
                  <span className="font-mono text-text-primary">{participantDisagreeTarget.applicant.mobile_number || "Not provided"}</span>
                </div>
              </div>
            )}
            <Textarea
              label="Verification Note / Reason (Optional)"
              placeholder="e.g., The applicant could not be reached at the supplied mobile number..."
              value={participantDisagreeNote}
              onChange={(e) => setParticipantDisagreeNote(e.target.value)}
              className="min-h-[84px]"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setParticipantDisagreeTarget(null);
                  setParticipantDisagreeNote("");
                }}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                loading={Boolean(participantReviewBusyId)}
              >
                Confirm Disagree
              </Button>
            </div>
          </form>
        </Modal>

        {/* Charity Fundraiser Reject Modal */}
        <Modal
          open={!!charityRejectTarget}
          onClose={() => { setCharityRejectTarget(null); setCharityRejectReason(""); }}
          title={charityRejectTarget ? `Reject "${charityRejectTarget.title}"` : "Reject Funding Request"}
          size="sm"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!charityRejectTarget) return;
              setCharityActionBusyId(charityRejectTarget.id);
              try {
                await adminService.reviewFundraiser(charityRejectTarget.id, "rejected", charityRejectReason);
                setCharityRejectTarget(null);
                setCharityRejectReason("");
                await loadData();
                setActionNotice({ type: "success", text: "Funding request rejected." });
              } catch (err) {
                setActionNotice({ type: "error", text: err instanceof Error ? err.message : "Could not reject funding request." });
              } finally {
                setCharityActionBusyId(null);
              }
            }}
            className="space-y-4"
          >
            <Textarea
              label={t("admin.rejectModal.reasonLabel")}
              placeholder="Explain why this funding request cannot be approved..."
              value={charityRejectReason}
              onChange={(e) => setCharityRejectReason(e.target.value)}
              className="min-h-[84px]"
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setCharityRejectTarget(null)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="danger" size="sm" disabled={charityRejectReason.trim().length < 3 || !!charityActionBusyId}>
                {t("admin.rejectModal.confirm")}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <ProtectedRoute requiredRole="admin">
      <AdminDashboard />
    </ProtectedRoute>
  );
}
