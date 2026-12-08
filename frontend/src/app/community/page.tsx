"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users,
  AlertTriangle,
  RefreshCw,
  Flame,
  MapPin,
  ArrowUp,
  Filter,
  Search,
  ChevronUp,
  Megaphone,
  Shield,
  BarChart3,
  Eye,
  Sparkles,
  Plus,
  Bell,
  Navigation,
  Building2,
  CalendarCheck,
} from "lucide-react";
import type {
  CommunityInitiative,
  Complaint,
  InitiativeNotification,
  NgoOrganization,
} from "@/lib/types";
import { type ApiComplaint } from "@/services/complaintService";
import { communityService } from "@/services/communityService";
import { initiativeService } from "@/services/initiativeService";
import { ngoService } from "@/services/ngoService";
import { mapApiComplaintToFrontend } from "@/lib/apiTransformers";
import { ComplaintPost } from "@/components/ui/ComplaintPost";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Input, Textarea } from "@/components/ui/Input";
import { InitiativeCard } from "@/components/community/InitiativeCard";
import { InitiativeDetailModal } from "@/components/community/InitiativeDetailModal";
import { CreateInitiativeModal } from "@/components/community/CreateInitiativeModal";
import { ApplyEventModal } from "@/components/community/ApplyEventModal";
import { CATEGORIES } from "@/lib/constants";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useAuth } from "@/lib/auth/AuthContext";

/* ============================================
   ANIMATED COUNTER
   ============================================ */
function AnimatedNumber({ value }: { value: number }) {
  const { formatNumber } = useI18n();
  return (
    <motion.span
      key={value}
      initial={{ y: 10, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 25 }}
      className="tabular-nums"
    >
      {formatNumber(value)}
    </motion.span>
  );
}

/* ============================================
   STAT CARD
   ============================================ */
function StatCard({
  icon: Icon,
  label,
  value,
  accent = false,
}: {
  icon: React.ElementType;
  label: string;
  value: number;
  accent?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 p-3.5 rounded-xl border transition-all duration-200 ${accent
        ? "bg-accent/5 border-accent/15"
        : "bg-bg-elevated border-border hover:border-border-hover"
        }`}
    >
      <div
        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${accent ? "bg-accent/10" : "bg-bg-surface"
          }`}
      >
        <Icon size={18} className={accent ? "text-accent" : "text-text-secondary"} />
      </div>
      <div className="min-w-0">
        <p className="text-lg font-bold text-text-primary leading-tight">
          <AnimatedNumber value={value} />
        </p>
        <p className="text-xs text-text-muted truncate">{label}</p>
      </div>
    </div>
  );
}

/* ============================================
   CATEGORY CHIP
   ============================================ */
function CategoryChip({
  category,
  count,
  isActive,
  onClick,
}: {
  category: { id: string; label: string; color: string };
  count: number;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer border ${isActive
        ? "bg-accent text-white border-accent shadow-sm"
        : "bg-bg-elevated text-text-secondary border-border hover:border-border-hover hover:bg-bg-hover"
        }`}
    >
      <span className={isActive ? "text-white" : category.color}>●</span>
      <span>{category.label}</span>
      <span
        className={`text-xs px-1.5 py-0.5 rounded-full ${isActive ? "bg-white/20 text-white" : "bg-bg-surface text-text-muted"
          }`}
      >
        {count}
      </span>
    </motion.button>
  );
}

/* ============================================
   TOP ISSUE ROW
   ============================================ */
function TopIssueRow({
  complaint,
  rank,
  onSelect,
}: {
  complaint: Complaint;
  rank: number;
  onSelect: () => void;
}) {
  const { t } = useI18n();
  const category = CATEGORIES.find((c) => c.id === complaint.category);

  return (
    <motion.button
      type="button"
      onClick={onSelect}
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: rank * 0.1 }}
      className="w-full text-left group flex items-start gap-3 p-3 rounded-xl hover:bg-bg-surface transition-colors cursor-pointer"
    >
      <div
        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${rank === 0
          ? "bg-amber-100 text-amber-700"
          : rank === 1
            ? "bg-zinc-100 text-zinc-500"
            : "bg-orange-50 text-orange-500"
          }`}
      >
        {rank + 1}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text-primary leading-snug line-clamp-2 group-hover:text-accent transition-colors">
          {complaint.summary || complaint.rawText.slice(0, 80)}
        </p>
        <div className="flex items-center gap-2 mt-1.5">
          <span className="inline-flex items-center gap-1 text-xs text-text-muted">
            <MapPin size={10} />
            {complaint.location || (category ? t(`cat.${category.id}`) : t("common.unknown"))}
          </span>
          <span className="text-text-muted text-xs">•</span>
          <span className="inline-flex items-center gap-1 text-xs text-rose-500 font-medium">
            <ArrowUp size={10} />
            {complaint.communityVotes}
          </span>
        </div>
      </div>
    </motion.button>
  );
}

/* ============================================
   MAIN COMMUNITY PAGE
   ============================================ */
type CommunityTab = "issues" | "events" | "participation";
type InitiativeStatusFilter = "all" | "upcoming" | "active" | "completed";

export default function CommunityFeedPage() {
  const router = useRouter();
  const { user, isAuthenticated, isAdmin } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [initiatives, setInitiatives] = useState<CommunityInitiative[]>([]);
  const [myParticipation, setMyParticipation] = useState<CommunityInitiative[]>([]);
  const [myNotifications, setMyNotifications] = useState<InitiativeNotification[]>([]);
  const [myCreatedInitiatives, setMyCreatedInitiatives] = useState<CommunityInitiative[]>([]);
  const [ngoOrg, setNgoOrg] = useState<NgoOrganization | null>(null);
  const [verifiedOrgs, setVerifiedOrgs] = useState<NgoOrganization[]>([]);

  const [activeTab, setActiveTab] = useState<CommunityTab>("issues");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [voteNotice, setVoteNotice] = useState("");
  const [highlightedComplaintId, setHighlightedComplaintId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);

  // Initiative filters
  const [statusFilter, setStatusFilter] = useState<InitiativeStatusFilter>("all");
  const [orgFilter, setOrgFilter] = useState<string>("all");
  const [initCategoryFilter, setInitCategoryFilter] = useState<string>("all");
  const [nearbyCoords, setNearbyCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [referenceNowMs, setReferenceNowMs] = useState(0);

  // Modals & action busy states
  const [detailInitiativeId, setDetailInitiativeId] = useState<string | null>(null);
  const [applyTarget, setApplyTarget] = useState<CommunityInitiative | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingInitiative, setEditingInitiative] = useState<CommunityInitiative | null>(null);
  const [reportTarget, setReportTarget] = useState<CommunityInitiative | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportDetails, setReportDetails] = useState("");
  const [reportingBusy, setReportingBusy] = useState(false);
  const [busyInitiativeId, setBusyInitiativeId] = useState<string | null>(null);

  const { t, tp, formatDateTime } = useI18n();

  const loadComplaints = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const { default: api } = await import("@/services/api");
      const [complaintsRes, initList, orgsList] = await Promise.all([
        api.get("/complaints/feed?page=1&limit=50") as unknown as Promise<{
          data: ApiComplaint[];
          success: boolean;
        }>,
        initiativeService
          .list(
            nearbyCoords
              ? { lat: nearbyCoords.lat, lng: nearbyCoords.lng }
              : {}
          )
          .catch(() => [] as CommunityInitiative[]),
        ngoService.listVerified().catch(() => [] as NgoOrganization[]),
      ]);

      const data = complaintsRes?.data || [];
      if (Array.isArray(data)) {
        const mapped = data
          .map((c: ApiComplaint) => {
            const complaint = mapApiComplaintToFrontend(c);
            complaint.approved = true;
            return complaint;
          })
          .filter((c) => c.aiDecision !== "rejected");
        setComplaints(mapped);
      }
      setInitiatives(initList);
      setVerifiedOrgs(orgsList);
      setReferenceNowMs(Date.now());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t("comm.loadErrorDefault"));
    } finally {
      setIsLoading(false);
    }
  }, [t, nearbyCoords]);

  const loadUserCivicData = useCallback(async () => {
    if (!isAuthenticated) {
      setNgoOrg(null);
      setMyParticipation([]);
      setMyNotifications([]);
      setMyCreatedInitiatives([]);
      return;
    }

    const [orgRes, partRes, mineRes] = await Promise.all([
      ngoService.getMyOrganization().catch(() => null),
      initiativeService.getMyParticipation().catch(() => ({ initiatives: [], notifications: [] })),
      initiativeService.listMine().catch(() => [] as CommunityInitiative[]),
    ]);

    setNgoOrg(orgRes);
    setMyParticipation(partRes?.initiatives || []);
    setMyNotifications(partRes?.notifications || []);
    setMyCreatedInitiatives(mineRes || []);
  }, [isAuthenticated]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadComplaints();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadComplaints]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadUserCivicData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadUserCivicData]);

  // Open linked initiative directly if ?initiative=<id> is provided (e.g. from /track)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const linkedInitId = params.get("initiative");
    if (!linkedInitId) return;
    const timer = setTimeout(() => {
      setDetailInitiativeId(linkedInitId);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Highlight & scroll to shared complaint when ?highlight=<id_or_code> is present
  useEffect(() => {
    if (typeof window === "undefined" || complaints.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const targetParam = params.get("highlight") || params.get("complaint");
    if (!targetParam) return;

    const matched = complaints.find(
      (c) => c.id === targetParam || c._apiId === targetParam
    );
    if (!matched) return;

    const timer = setTimeout(() => {
      setActiveTab("issues");
      setSelectedCategory(null);
      setSearchQuery("");
      setHighlightedComplaintId(matched.id);
      setTimeout(() => {
        document.getElementById(`complaint-${matched.id}`)?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }, 150);
    }, 0);
    return () => clearTimeout(timer);
  }, [complaints]);

  /* Scroll-to-top visibility */
  useEffect(() => {
    const handleScroll = () => setShowBackToTop(window.scrollY > 600);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleVote = async (id: string) => {
    const complaint = complaints.find((c) => c.id === id);
    if (!complaint?._apiId) return;
    setVoteNotice("");

    try {
      const result = await communityService.vote(complaint._apiId);
      setComplaints((prev) =>
        prev.map((c) => {
          if (c.id === id) {
            return {
              ...c,
              communityVotes: c.communityVotes + 1,
              genuinenessScore: result?.genuineness_score ?? c.genuinenessScore,
            };
          }
          return c;
        })
      );
    } catch (err) {
      setVoteNotice(
        err instanceof Error
          ? err.message
          : t("track.voteError")
      );
    }
  };

  /* Derived data */
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    complaints.forEach((c) => {
      counts[c.category] = (counts[c.category] || 0) + 1;
    });
    return counts;
  }, [complaints]);

  const activeCategories = useMemo(
    () => CATEGORIES.filter((cat) => categoryCounts[cat.id]),
    [categoryCounts]
  );

  const filteredComplaints = useMemo(() => {
    let result = complaints;

    if (selectedCategory) {
      result = result.filter((c) => c.category === selectedCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (c) =>
          c.rawText.toLowerCase().includes(q) ||
          c.summary?.toLowerCase().includes(q) ||
          c.location?.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
      );
    }

    return result.sort((a, b) => b.communityVotes - a.communityVotes);
  }, [complaints, selectedCategory, searchQuery]);

  const topIssues = useMemo(
    () => [...complaints].sort((a, b) => b.communityVotes - a.communityVotes).slice(0, 5),
    [complaints]
  );

  const totalVotes = useMemo(
    () => complaints.reduce((sum, c) => sum + c.communityVotes, 0),
    [complaints]
  );

  const resolvedCount = useMemo(
    () =>
      complaints.filter(
        (c) =>
          c.status === "resolved" || c.status === "action_taken"
      ).length,
    [complaints]
  );

  const canCreateInitiative = Boolean(
    isAuthenticated && (isAdmin || ngoOrg?.verification_status === "verified" || user?.role === "ngo")
  );

  const initiativesByComplaint = useMemo(() => {
    const map: Record<string, CommunityInitiative[]> = {};
    for (const item of initiatives) {
      if (item.related_complaint_id) {
        if (!map[item.related_complaint_id]) map[item.related_complaint_id] = [];
        map[item.related_complaint_id].push(item);
      }
    }
    return map;
  }, [initiatives]);

  const filteredInitiatives = useMemo(() => {
    const targetType = activeTab === "events" ? "event" : null;

    return initiatives.filter((item) => {
      if (targetType && item.type !== targetType) return false;
      if (statusFilter === "completed" && item.status !== "completed") return false;
      if (statusFilter === "active" && item.status !== "approved") return false;
      if (
        statusFilter === "upcoming" &&
        (item.status !== "approved" ||
          (referenceNowMs > 0 && new Date(item.starts_at).getTime() < referenceNowMs - 3600 * 1000))
      ) {
        return false;
      }
      if (orgFilter !== "all" && item.ngo_id !== orgFilter) return false;
      if (initCategoryFilter !== "all" && item.category !== initCategoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.objective.toLowerCase().includes(q) ||
          item.location.toLowerCase().includes(q) ||
          item.organization_name.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [initiatives, activeTab, statusFilter, orgFilter, initCategoryFilter, searchQuery, referenceNowMs]);

  const eventsCount = useMemo(
    () => initiatives.filter((i) => i.type === "event").length,
    [initiatives]
  );
  const showMyParticipationTab = Boolean(
    isAuthenticated && (myParticipation.length > 0 || myCreatedInitiatives.length > 0 || myNotifications.length > 0)
  );

  const handleToggleNearby = () => {
    if (nearbyCoords) {
      setNearbyCoords(null);
      return;
    }
    if (!navigator.geolocation) {
      setActionNotice({ type: "error", text: t("comm.init.geoDenied") });
      return;
    }
    setNearbyLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNearbyCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setNearbyLoading(false);
      },
      () => {
        setNearbyLoading(false);
        setActionNotice({ type: "error", text: t("comm.init.geoDenied") });
      }
    );
  };

  const handleSyncInitiative = (updated: CommunityInitiative) => {
    setInitiatives((prev) => {
      const idx = prev.findIndex((item) => item.id === updated.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updated;
        return copy;
      }
      return updated.status === "approved" || updated.status === "completed" ? [updated, ...prev] : prev;
    });
    const isJoinedNow = Boolean(updated.my_participation && updated.my_participation.status !== "withdrawn");
    setMyParticipation((prev) => {
      const without = prev.filter((item) => item.id !== updated.id);
      const next = isJoinedNow ? [updated, ...without] : without;
      if (!isJoinedNow && activeTab === "participation" && next.length === 0 && myCreatedInitiatives.length === 0 && myNotifications.length === 0) {
        setActiveTab("events");
      }
      return next;
    });
    setMyCreatedInitiatives((prev) => {
      if (!updated.can_manage && !prev.some((item) => item.id === updated.id)) {
        return prev;
      }
      return [updated, ...prev.filter((item) => item.id !== updated.id)];
    });
    void loadUserCivicData();
  };

  const handleJoinOrSupport = (initiative: CommunityInitiative) => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    setActionNotice(null);
    setApplyTarget(initiative);
  };

  const handleWithdrawInitiative = async (initiative: CommunityInitiative) => {
    setBusyInitiativeId(initiative.id);
    setActionNotice(null);
    try {
      const res = await initiativeService.withdraw(initiative.id);
      if (res.initiative) handleSyncInitiative(res.initiative);
      setActionNotice({ type: "success", text: t("comm.init.withdrawnConfirm") });
    } catch (err) {
      setActionNotice({
        type: "error",
        text: err instanceof Error ? err.message : t("comm.init.withdrawError"),
      });
    } finally {
      setBusyInitiativeId(null);
    }
  };

  const handlePublishDraft = async (initiative: CommunityInitiative) => {
    setBusyInitiativeId(initiative.id);
    setActionNotice(null);
    try {
      const updated = await initiativeService.publish(initiative.id);
      handleSyncInitiative(updated);
      setActionNotice({
        type: "success",
        text: t("comm.init.publishedNotice"),
      });
    } catch (err) {
      setActionNotice({
        type: "error",
        text: err instanceof Error ? err.message : t("comm.init.saveError"),
      });
    } finally {
      setBusyInitiativeId(null);
    }
  };

  const handleSubmitQuickReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setReportingBusy(true);
    try {
      await initiativeService.report(reportTarget.id, {
        reason: reportReason,
        details: reportDetails || undefined,
      });
      setReportTarget(null);
      setReportReason("");
      setReportDetails("");
      setActionNotice({ type: "success", text: t("comm.init.reportSuccess") });
    } catch (err) {
      setActionNotice({
        type: "error",
        text: err instanceof Error ? err.message : t("comm.init.reportError"),
      });
    } finally {
      setReportingBusy(false);
    }
  };

  /* ===== LOADING ===== */
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center gap-4"
        >
          <div className="relative">
            <div className="w-12 h-12 border-2 border-accent/20 rounded-full" />
            <div className="w-12 h-12 border-2 border-accent border-t-transparent rounded-full animate-spin absolute inset-0" />
          </div>
          <p className="text-sm text-text-muted font-medium">{t("comm.loading")}</p>
        </motion.div>
      </div>
    );
  }

  /* ===== ERROR ===== */
  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-bg-primary">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Card variant="outline" padding="lg" className="max-w-md w-full text-center border-danger/30">
            <AlertTriangle size={40} className="text-danger mx-auto mb-4" />
            <h2 className="text-lg font-semibold mb-2">{t("comm.feedError")}</h2>
            <p className="text-sm text-text-secondary mb-6">{loadError}</p>
            <Button onClick={loadComplaints} icon={<RefreshCw size={16} />}>
              {t("common.retry")}
            </Button>
          </Card>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg-primary pt-24 pb-20">
      {/* ===== HERO HEADER ===== */}
      <div className="relative overflow-hidden mb-8">
        <div className="absolute inset-0 bg-gradient-to-br from-accent/5 via-transparent to-olive/5 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6"
          >
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                  <Megaphone size={20} className="text-accent" />
                </div>
                <Badge variant="accent" size="sm" pulse>
                  {t("comm.liveFeed")}
                </Badge>
              </div>
              <h1 className="text-3xl sm:text-4xl font-display font-bold text-text-primary tracking-tight">
                {t("comm.pulseTitle")}
              </h1>
              <p className="text-text-secondary mt-2 max-w-lg text-base leading-relaxed">
                {t("comm.pulseDesc")}
              </p>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-3 gap-3 lg:min-w-[420px]">
              <StatCard
                icon={Eye}
                label={t("comm.stat.total")}
                value={complaints.length}
                accent
              />
              <StatCard
                icon={ArrowUp}
                label={t("comm.stat.votes")}
                value={totalVotes}
              />
              <StatCard
                icon={Shield}
                label={t("comm.stat.resolved")}
                value={resolvedCount}
              />
            </div>
          </motion.div>
        </div>
      </div>

      {/* ===== MAIN CONTENT ===== */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Global Civic Action Tabs + NGO Buttons */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-4 border-b border-border">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
            {[
              { id: "issues" as const, label: t("comm.tab.issues"), count: complaints.length, icon: Megaphone },
              { id: "events" as const, label: t("comm.tab.events"), count: eventsCount, icon: Sparkles },
              ...(showMyParticipationTab
                ? [{ id: "participation" as const, label: t("comm.tab.participation"), count: myParticipation.length, icon: CalendarCheck }]
                : []),
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-all cursor-pointer whitespace-nowrap ${isActive
                    ? "bg-accent text-white border-accent shadow-sm"
                    : "bg-bg-elevated text-text-secondary border-border hover:border-border-hover hover:text-text-primary"
                    }`}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-full ${isActive ? "bg-white/20 text-white" : "bg-bg-surface text-text-muted"
                      }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {canCreateInitiative && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                icon={<Plus size={15} />}
                onClick={() => {
                  setEditingInitiative(null);
                  setShowCreateModal(true);
                }}
              >
                {t("comm.init.createBtn")}
              </Button>
            </div>
          )}
        </div>

        {actionNotice && (
          <div
            role="alert"
            className={`mb-5 p-3.5 rounded-xl border text-sm flex items-center justify-between gap-3 ${actionNotice.type === "success"
              ? "bg-success/10 border-success/30 text-success"
              : "bg-warning/10 border-warning/30 text-warning"
              }`}
          >
            <span>{actionNotice.text}</span>
            <button type="button" onClick={() => setActionNotice(null)} className="text-xs underline shrink-0">
              {t("common.dismiss")}
            </button>
          </div>
        )}

        {/* Search & Filters */}
        {activeTab !== "participation" && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="mb-8 space-y-4"
          >
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              {/* Search Bar */}
              <div className="relative flex-1 max-w-xl">
                <Search
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
                />
                <input
                  type="text"
                  placeholder={t("comm.searchPh")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-bg-elevated border border-border rounded-xl text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-all"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>

              {activeTab === "events" && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant={nearbyCoords ? "primary" : "outline"}
                    size="sm"
                    loading={nearbyLoading}
                    icon={<Navigation size={14} />}
                    onClick={handleToggleNearby}
                  >
                    {nearbyCoords ? t("comm.init.nearbyActive") : t("comm.init.filterNearby")}
                  </Button>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as InitiativeStatusFilter)}
                    className="h-9 rounded-xl bg-bg-elevated border border-border px-3 text-xs font-medium text-text-primary"
                  >
                    <option value="all">{t("comm.init.filter.allStatuses")}</option>
                    <option value="upcoming">{t("comm.init.filter.upcoming")}</option>
                    <option value="active">{t("comm.init.filter.active")}</option>
                    <option value="completed">{t("comm.init.filter.completed")}</option>
                  </select>

                  <select
                    value={orgFilter}
                    onChange={(e) => setOrgFilter(e.target.value)}
                    className="h-9 rounded-xl bg-bg-elevated border border-border px-3 text-xs font-medium text-text-primary max-w-[190px]"
                  >
                    <option value="all">{t("comm.init.filter.allOrgs")}</option>
                    {verifiedOrgs.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={initCategoryFilter}
                    onChange={(e) => setInitCategoryFilter(e.target.value)}
                    className="h-9 rounded-xl bg-bg-elevated border border-border px-3 text-xs font-medium text-text-primary"
                  >
                    <option value="all">{t("comm.init.filter.allCategories")}</option>
                    {[
                      "sanitation",
                      "environment",
                      "water",
                      "roads",
                      "safety",
                      "accountability",
                      "rights",
                      "health",
                      "education",
                      "community",
                      "other",
                    ].map((cat) => (
                      <option key={cat} value={cat}>
                        {t(`comm.init.cat.${cat}`)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Category Chips (for Community Issues tab) */}
            {activeTab === "issues" && activeCategories.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
                <button
                  onClick={() => setSelectedCategory(null)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer border ${!selectedCategory
                    ? "bg-accent text-white border-accent shadow-sm"
                    : "bg-bg-elevated text-text-secondary border-border hover:border-border-hover"
                    }`}
                >
                  <Filter size={14} />
                  {t("common.all")}
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-full ${!selectedCategory
                      ? "bg-white/20 text-white"
                      : "bg-bg-surface text-text-muted"
                      }`}
                  >
                    {complaints.length}
                  </span>
                </button>
                {activeCategories.map((cat) => (
                  <CategoryChip
                    key={cat.id}
                    category={{ ...cat, label: t(`cat.${cat.id}`) }}
                    count={categoryCounts[cat.id] || 0}
                    isActive={selectedCategory === cat.id}
                    onClick={() =>
                      setSelectedCategory((prev) =>
                        prev === cat.id ? null : cat.id
                      )
                    }
                  />
                ))}
              </div>
            )}
          </motion.div>
        )}

        {/* TAB CONTENT: EVENTS */}
        {activeTab === "events" && (
          <div className="space-y-6">
            {filteredInitiatives.length === 0 ? (
              <Card variant="outline" padding="lg" className="text-center py-14">
                <Sparkles size={32} className="text-text-muted mx-auto mb-3" />
                <h3 className="text-lg font-bold text-text-primary mb-1">
                  {t("comm.init.emptyEventsTitle")}
                </h3>
                <p className="text-sm text-text-muted max-w-md mx-auto">
                  {t("comm.init.emptyDesc")}
                </p>
              </Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {filteredInitiatives.map((init) => (
                  <InitiativeCard
                    key={init.id}
                    initiative={init}
                    isAuthenticated={isAuthenticated}
                    busyId={busyInitiativeId}
                    onViewDetails={(item) => setDetailInitiativeId(item.id)}
                    onJoinOrSupport={handleJoinOrSupport}
                    onWithdraw={handleWithdrawInitiative}
                    onReport={(item) => setReportTarget(item)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB CONTENT: MY PARTICIPATION & NGO WORKSPACE */}
        {activeTab === "participation" && (
          <div className="space-y-8">
            {!isAuthenticated ? (
              <Card variant="outline" padding="lg" className="text-center py-14">
                <Users size={34} className="text-text-muted mx-auto mb-3" />
                <h3 className="text-lg font-bold text-text-primary mb-2">{t("comm.init.myPartLoginTitle")}</h3>
                <p className="text-sm text-text-muted max-w-md mx-auto">{t("comm.init.loginToJoin")}</p>
              </Card>
            ) : (
              <>
                {/* Notifications & Reminders */}
                <Card variant="solid" padding="lg" className="border-border">
                  <div className="flex items-center gap-2 mb-4">
                    <Bell size={18} className="text-accent" />
                    <h2 className="font-display font-bold text-lg text-text-primary">
                      {t("comm.init.notificationsTitle")}
                    </h2>
                  </div>
                  {myNotifications.length === 0 ? (
                    <p className="text-sm text-text-muted">{t("comm.init.noNotifications")}</p>
                  ) : (
                    <div className="space-y-2.5">
                      {myNotifications.map((n) => (
                        <div
                          key={n.id}
                          className="p-3.5 rounded-xl bg-bg-surface border border-border flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2">
                              <Badge variant={n.kind === "upcoming_reminder" ? "warning" : "accent"}>
                                {t(`comm.init.notifKind.${n.kind}`)}
                              </Badge>
                              <span className="text-sm font-semibold text-text-primary">{n.title}</span>
                            </div>
                            <p className="text-xs text-text-secondary">{n.message}</p>
                            <p className="text-[11px] text-text-muted">
                              {n.initiative_title} • {formatDateTime(n.created_at)}
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setDetailInitiativeId(n.initiative_id)}
                          >
                            {t("comm.init.viewDetails")}
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Joined Volunteer Events & Supported Campaigns */}
                <div className="space-y-4">
                  <h2 className="font-display font-bold text-lg text-text-primary">
                    {t("comm.init.myJoinedTitle")}
                  </h2>
                  {myParticipation.length === 0 ? (
                    <Card variant="outline" padding="lg" className="text-center py-10">
                      <p className="text-sm text-text-muted">{t("comm.init.noJoinedYet")}</p>
                    </Card>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {myParticipation.map((init) => (
                        <InitiativeCard
                          key={init.id}
                          initiative={init}
                          busyId={busyInitiativeId}
                          onViewDetails={(item) => setDetailInitiativeId(item.id)}
                          onJoinOrSupport={handleJoinOrSupport}
                          onWithdraw={handleWithdrawInitiative}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Organizer Drafts & Submitted Initiatives */}
                {(canCreateInitiative || myCreatedInitiatives.length > 0) && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display font-bold text-lg text-text-primary flex items-center gap-2">
                        <Building2 size={18} className="text-accent" />
                        {t("comm.init.myOrgInitiativesTitle")}
                      </h2>
                      {canCreateInitiative && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<Plus size={14} />}
                          onClick={() => {
                            setEditingInitiative(null);
                            setShowCreateModal(true);
                          }}
                        >
                          {t("comm.init.createBtn")}
                        </Button>
                      )}
                    </div>
                    {myCreatedInitiatives.length === 0 ? (
                      <Card variant="outline" padding="md">
                        <p className="text-sm text-text-muted">{t("comm.init.noOrgInitiatives")}</p>
                      </Card>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {myCreatedInitiatives.map((init) => (
                          <InitiativeCard
                            key={init.id}
                            initiative={init}
                            busyId={busyInitiativeId}
                            onViewDetails={(item) => setDetailInitiativeId(item.id)}
                            onJoinOrSupport={handleJoinOrSupport}
                            onWithdraw={handleWithdrawInitiative}
                            onEditDraft={(item) => {
                              setEditingInitiative(item);
                              setShowCreateModal(true);
                            }}
                            onPublishDraft={handlePublishDraft}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB CONTENT: COMMUNITY ISSUES (EXISTING GRID PRESERVED) */}
        {activeTab === "issues" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* ===== MAIN FEED ===== */}
            <div className="lg:col-span-8 space-y-1">
              {voteNotice && (
                <div role="alert" className="mb-4 p-3 rounded-xl bg-warning/10 border border-warning/30 text-sm text-warning flex items-center justify-between gap-2">
                  <span>{voteNotice}</span>
                  <button type="button" onClick={() => setVoteNotice("")} className="text-xs underline shrink-0">{t("common.dismiss")}</button>
                </div>
              )}
              {/* Feed Header */}
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-text-muted font-medium">
                  {filteredComplaints.length === 0
                    ? t("comm.empty.title")
                    : tp("comm.showingCountSingle", "comm.showingCount", filteredComplaints.length)}
                  {selectedCategory && (
                    <span className="text-accent"> {t("comm.inCategory", { category: t(`cat.${selectedCategory}`) })}</span>
                  )}
                </p>
                <button
                  onClick={loadComplaints}
                  className="flex items-center gap-1.5 text-xs text-text-muted hover:text-accent transition-colors cursor-pointer"
                >
                  <RefreshCw size={12} />
                  {t("common.refresh")}
                </button>
              </div>

              <AnimatePresence mode="wait">
                {filteredComplaints.length === 0 ? (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="bg-bg-elevated rounded-2xl border border-border p-16 text-center"
                  >
                    <div className="w-16 h-16 rounded-2xl bg-bg-surface mx-auto mb-5 flex items-center justify-center">
                      <Users size={28} className="text-text-muted" />
                    </div>
                    <h3 className="text-xl font-bold text-text-primary mb-2">
                      {searchQuery ? t("comm.noMatching") : t("comm.empty.noneYet")}
                    </h3>
                    <p className="text-text-secondary max-w-sm mx-auto">
                      {searchQuery
                        ? t("comm.searchEmptyHint")
                        : t("comm.empty.desc")}
                    </p>
                    {(searchQuery || selectedCategory) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedCategory(null);
                        }}
                      >
                        {t("common.clearFilters")}
                      </Button>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="feed"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="space-y-5"
                  >
                    {filteredComplaints.map((complaint, idx) => (
                      <motion.div
                        key={complaint.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(idx * 0.05, 0.3) }}
                      >
                        <ComplaintPost
                          complaint={complaint}
                          onVote={handleVote}
                          highlighted={highlightedComplaintId === complaint.id}
                          onShared={(sharedId) => {
                            setHighlightedComplaintId(sharedId);
                            document.getElementById(`complaint-${sharedId}`)?.scrollIntoView({
                              behavior: "smooth",
                              block: "center",
                            });
                          }}
                          relatedInitiatives={
                            complaint._apiId ? initiativesByComplaint[complaint._apiId] || [] : []
                          }
                          onSelectInitiative={(initId) => setDetailInitiativeId(initId)}
                        />
                      </motion.div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* ===== RIGHT SIDEBAR ===== */}
            <div className="hidden lg:block lg:col-span-4 space-y-6">
              <div className="sticky top-24 space-y-6">
                {/* Top Issues */}
                {topIssues.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="bg-bg-elevated rounded-2xl border border-border overflow-hidden"
                  >
                    <div className="flex items-center gap-2.5 px-5 py-4 border-b border-border bg-gradient-to-r from-amber-50/60 to-transparent">
                      <Flame size={18} className="text-amber-500" />
                      <h3 className="font-display font-bold text-text-primary">
                        {t("comm.mostSupported")}
                      </h3>
                    </div>
                    <div className="p-2">
                      {topIssues.map((c, i) => (
                        <TopIssueRow
                          key={c.id}
                          complaint={c}
                          rank={i}
                          onSelect={() => setSearchQuery((c.summary || c.rawText).slice(0, 40))}
                        />
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* Category Breakdown */}
                {activeCategories.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                    className="bg-bg-elevated rounded-2xl border border-border overflow-hidden"
                  >
                    <div className="flex items-center gap-2.5 px-5 py-4 border-b border-border">
                      <BarChart3 size={18} className="text-accent" />
                      <h3 className="font-display font-bold text-text-primary">
                        {t("comm.byCategory")}
                      </h3>
                    </div>
                    <div className="p-4 space-y-3">
                      {activeCategories
                        .sort(
                          (a, b) =>
                            (categoryCounts[b.id] || 0) -
                            (categoryCounts[a.id] || 0)
                        )
                        .map((cat) => {
                          const count = categoryCounts[cat.id] || 0;
                          const pct = complaints.length
                            ? Math.round((count / complaints.length) * 100)
                            : 0;
                          return (
                            <button
                              key={cat.id}
                              onClick={() =>
                                setSelectedCategory((prev) =>
                                  prev === cat.id ? null : cat.id
                                )
                              }
                              className={`w-full text-left group cursor-pointer transition-colors rounded-lg p-2 -m-2 ${selectedCategory === cat.id ? "bg-accent/5" : "hover:bg-bg-surface"
                                }`}
                            >
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-sm font-medium text-text-primary flex items-center gap-2">
                                  <span className={cat.color}>●</span>
                                  {t(`cat.${cat.id}`)}
                                </span>
                                <span className="text-xs text-text-muted tabular-nums">
                                  {count} ({pct}%)
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-bg-surface rounded-full overflow-hidden">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${pct}%` }}
                                  transition={{
                                    duration: 0.8,
                                    ease: "easeOut",
                                    delay: 0.4,
                                  }}
                                  className="h-full rounded-full bg-accent/60"
                                />
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </motion.div>
                )}

                {/* How It Works */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 }}
                  className="bg-gradient-to-br from-accent/5 to-olive/5 rounded-2xl border border-accent/10 p-5"
                >
                  <h3 className="font-display font-bold text-text-primary mb-3 flex items-center gap-2">
                    <Shield size={16} className="text-accent" />
                    {t("comm.howItWorks")}
                  </h3>
                  <div className="space-y-3">
                    {[
                      {
                        step: "1",
                        title: t("comm.step1.title"),
                        desc: t("comm.step1.desc"),
                      },
                      {
                        step: "2",
                        title: t("comm.step2.title"),
                        desc: t("comm.step2.desc"),
                      },
                      {
                        step: "3",
                        title: t("comm.step3.title"),
                        desc: t("comm.step3.desc"),
                      },
                      {
                        step: "4",
                        title: t("comm.step4.title"),
                        desc: t("comm.step4.desc"),
                      },
                    ].map((item) => (
                      <div key={item.step} className="flex gap-3">
                        <div className="w-6 h-6 rounded-full bg-accent/10 flex items-center justify-center shrink-0 mt-0.5">
                          <span className="text-xs font-bold text-accent">
                            {item.step}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-text-primary leading-snug">
                            {item.title}
                          </p>
                          <p className="text-xs text-text-muted">{item.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===== MODALS ===== */}
      <InitiativeDetailModal
        open={Boolean(detailInitiativeId)}
        initiativeId={detailInitiativeId}
        onClose={() => setDetailInitiativeId(null)}
        onUpdated={handleSyncInitiative}
      />

      <ApplyEventModal
        open={Boolean(applyTarget)}
        initiative={applyTarget}
        onClose={() => setApplyTarget(null)}
        onApplied={(updated, title) => {
          handleSyncInitiative(updated);
          setActionNotice({
            type: "success",
            text: `Application submitted for "${title}". Waiting for Admin identity verification.`,
          });
        }}
      />

      <CreateInitiativeModal
        open={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setEditingInitiative(null);
        }}
        editing={editingInitiative}
        organization={ngoOrg}
        availableComplaints={complaints}
        onSaved={(saved) => {
          handleSyncInitiative(saved);
          if (saved.status === "draft") {
            setActiveTab("participation");
          } else if (saved.status === "approved") {
            setActiveTab("events");
          }
          setActionNotice({
            type: "success",
            text:
              saved.status === "draft"
                ? t("comm.init.savedDraftNotice")
                : saved.status === "approved"
                  ? t("comm.init.approvedLiveNotice")
                  : t("comm.init.publishedNotice"),
          });
        }}
      />

      <Modal
        open={Boolean(reportTarget)}
        onClose={() => {
          setReportTarget(null);
          setReportReason("");
          setReportDetails("");
        }}
        title={t("comm.init.reportTitle")}
        size="sm"
      >
        <form onSubmit={handleSubmitQuickReport} className="space-y-4">
          <Input
            label={t("comm.init.reportReason")}
            placeholder={t("comm.init.reportReasonPh")}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            inputSize="md"
            required
          />
          <Textarea
            label={t("comm.init.reportDetails")}
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            className="min-h-[84px]"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setReportTarget(null)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="danger" size="sm" loading={reportingBusy}>
              {t("comm.init.submitReport")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ===== BACK TO TOP ===== */}
      <AnimatePresence>
        {showBackToTop && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="fixed bottom-8 right-8 w-12 h-12 bg-accent text-white rounded-full shadow-lg shadow-accent/25 flex items-center justify-center hover:bg-accent-hover transition-colors cursor-pointer z-40"
          >
            <ChevronUp size={22} />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
