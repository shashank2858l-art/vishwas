"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  Search,
  AlertTriangle,
  Send,
  CheckCircle2,
  UserCheck,
  Hammer,
  CircleCheckBig,
  Clock,
  TrendingUp,
  ShieldAlert,
  Users,
  X,
  ShieldCheck,
  Megaphone,
  HeartHandshake,
  Activity,
  Siren,
  Sparkles,
  Calendar,
  MapPin,
  ArrowUpRight
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Timeline, type TimelineStep } from "@/components/ui/Timeline";
import { complaintService } from "@/services/complaintService";
import { communityService } from "@/services/communityService";
import { initiativeService } from "@/services/initiativeService";
import { mapApiComplaintToFrontend } from "@/lib/apiTransformers";
import { getPriorityConfig, getEscalationLevel } from "@/lib/utils";
import { CATEGORIES } from "@/lib/constants";
import type { Complaint, ComplaintStatus, CommunityInitiative } from "@/lib/types";
import { useI18n } from "@/lib/i18n/I18nContext";

/* ============================================
   STATUS ICON MAP
   ============================================ */

const STATUS_ICONS: Record<ComplaintStatus, React.ReactNode> = {
  submitted: <Send size={16} />,
  verified: <CheckCircle2 size={16} />,
  assigned: <UserCheck size={16} />,
  under_review: <Search size={16} />,
  action_taken: <Hammer size={16} />,
  resolved: <CircleCheckBig size={16} />,
  rejected: <X size={16} />,
};

/* ============================================
   TRACKING PAGE CONTENT — API Connected
   ============================================ */

function TrackingContent() {
  const searchParams = useSearchParams();
  const [complaintId, setComplaintId] = useState(searchParams.get("id") || "");
  const [pin, setPin] = useState(searchParams.get("pin") || "");
  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [relatedInitiatives, setRelatedInitiatives] = useState<CommunityInitiative[]>([]);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isVoting, setIsVoting] = useState(false);
  const [voteNotice, setVoteNotice] = useState("");
  const { t, formatDateTime } = useI18n();

  const getSafetySignals = (category: string) => {
    switch (category) {
      case "harassment":
      case "abuse":
      case "safety":
        return {
          level: t("track.risk.high"),
          color: "text-danger bg-danger/10 border-danger/20",
          icon: <Siren size={14} className="text-danger" />,
          signals: [t("track.signal.threat"), t("track.signal.crowd"), t("track.signal.lighting")]
        };
      case "roads":
      case "water":
      case "sanitation":
        return {
          level: t("track.risk.medium"),
          color: "text-warning bg-warning/10 border-warning/20",
          icon: <AlertTriangle size={14} className="text-warning" />,
          signals: [t("track.signal.hazard"), t("track.signal.infra")]
        };
      default:
        return {
          level: t("track.risk.low"),
          color: "text-success bg-success/10 border-success/20",
          icon: <ShieldCheck size={14} className="text-success" />,
          signals: [t("track.signal.standard")]
        };
    }
  };

  /* Auto-search if params present */
  useEffect(() => {
    const id = searchParams.get("id");
    const p = searchParams.get("pin");
    if (!id) return;
    const timer = setTimeout(() => {
      void handleSearchWithParams(id, p || "");
    }, 0);
    return () => clearTimeout(timer);
  }, [searchParams]);

  async function handleSearchWithParams(id: string, p: string) {
    setIsSearching(true);
    setSearched(true);
    setError("");
    setVoteNotice("");

    try {
      const result = await complaintService.track(id, p || undefined);
      if (result?.complaint) {
        const mapped = mapApiComplaintToFrontend(result.complaint, result.timeline);
        if (p && !mapped.pin) mapped.pin = p;
        setComplaint(mapped);
        if (mapped._apiId) {
          initiativeService
            .listByComplaint(mapped._apiId)
            .then(setRelatedInitiatives)
            .catch(() => setRelatedInitiatives([]));
        } else {
          setRelatedInitiatives([]);
        }
      } else {
        setRelatedInitiatives([]);
        setError(t("track.notFound"));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("track.failed"));
      setComplaint(null);
    } finally {
      setIsSearching(false);
    }
  }

  const handleSearch = () => {
    if (!complaintId.trim()) {
      setError(t("track.enterId"));
      return;
    }
    handleSearchWithParams(complaintId.trim(), pin.trim());
  };

  const handleVote = async () => {
    if (!complaint?._apiId) return;
    setIsVoting(true);
    setVoteNotice("");
    try {
      await communityService.vote(complaint._apiId);
      setComplaint((prev) => prev ? { ...prev, communityVotes: prev.communityVotes + 1 } : null);
    } catch (err) {
      setVoteNotice(
        err instanceof Error
          ? err.message
          : t("track.voteError")
      );
    } finally {
      setIsVoting(false);
    }
  };

  const escalationLevel = complaint
    ? getEscalationLevel(complaint.createdAt, complaint.status)
    : 0;

  const priorityConfig = complaint ? getPriorityConfig(complaint.priority) : null;
  const categoryConfig = complaint
    ? CATEGORIES.find((c) => c.id === complaint.category)
    : null;

  /* Build timeline steps */
  const buildTimelineSteps = (c: Complaint): TimelineStep[] => {
    const allStatuses: ComplaintStatus[] = [
      "submitted",
      "verified",
      "assigned",
      "under_review",
      "action_taken",
      "resolved",
      "rejected",
    ];

    const statusLabels: Record<ComplaintStatus, string> = {
      submitted: t("track.tl.submitted"),
      verified: t("track.tl.verified"),
      assigned: t("track.tl.assigned"),
      under_review: t("track.tl.under_review"),
      action_taken: t("track.tl.action_taken"),
      resolved: t("track.tl.resolved"),
      rejected: t("track.tl.rejected"),
    };

    const currentIndex = allStatuses.indexOf(c.status);

    const steps: TimelineStep[] = allStatuses.map((status, i) => {
      const timelineEvent = c.timeline.find((t) => t.status === status);
      const isCurrent = i === currentIndex;
      const isCompleted = i < currentIndex;

      let description = timelineEvent?.note || undefined;
      // Make Assigned stage clearly visible
      if (status === "assigned" && c.assignedOfficer) {
        const assignedText = t("track.tl.assignedTo", { officer: c.assignedOfficer, dept: c.assignedDepartment || "" });
        description = description ? `${assignedText}. ${description}` : assignedText;
      }

      return {
        id: status,
        label: statusLabels[status],
        description: description,
        timestamp: timelineEvent ? formatDateTime(timelineEvent.timestamp) : undefined,
        icon: STATUS_ICONS[status],
        status: isCompleted ? "completed" as const : isCurrent ? "active" as const : "pending" as const,
      };
    });

    // Inject Escalation step if applicable
    const escLvl = getEscalationLevel(c.createdAt, c.status);
    if (escLvl > 0 && c.status !== "resolved" && c.status !== "rejected") {
      const daysSince = Math.floor((new Date().getTime() - new Date(c.createdAt).getTime()) / (1000 * 3600 * 24));
      
      // Insert right after current active step
      steps.splice(currentIndex + 1, 0, {
        id: "escalated",
        label: t("track.tl.escalated"),
        description: t("track.tl.escDesc", { days: daysSince, target: t(`escalation.level${escLvl}`) }),
        timestamp: formatDateTime(new Date().toISOString()),
        icon: <Megaphone size={16} />,
        status: "active",
      });
      // Mark original active step as completed
      steps[currentIndex].status = "completed";
    }

    return steps;
  };

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-10"
        >
          <h1 className="font-display text-2xl sm:text-3xl font-bold mb-2">
            {t("track.title")}
          </h1>
          <p className="text-text-secondary">
            {t("track.subtitle")}
          </p>
        </motion.div>

        {/* Search form */}
        <Card variant="glass" padding="lg" className="mb-8">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <Input
                inputSize="lg"
                placeholder={t("track.inputPh")}
                value={complaintId}
                onChange={(e) => setComplaintId(e.target.value.toUpperCase())}
                icon={<Search size={18} />}
                className="flex-1"
              />
            </div>
            <Input
              inputSize="lg"
              placeholder={t("track.pinPh")}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              type="password"
              maxLength={6}
              className="w-full sm:w-36"
            />
            <Button size="lg" onClick={handleSearch} loading={isSearching} icon={<Search size={18} />}>
              {t("track.btnShort")}
            </Button>
          </div>
          {error && (
            <p className="text-sm text-danger mt-3 flex items-center gap-1">
              <AlertTriangle size={14} /> {error}
            </p>
          )}
        </Card>

        {/* Results */}
        {searched && complaint && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Status header */}
            <Card variant="solid" padding="lg">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="font-mono text-sm text-text-muted">{complaint.id}</p>
                  <h2 className="text-lg font-semibold mt-1">
                    {t("track.complaintSuffix", { category: categoryConfig ? t(`cat.${categoryConfig.id}`) : complaint.category })}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" size="md" className="border-accent text-accent gap-1">
                    <ShieldCheck size={14} /> {t("track.anonProtected")}
                  </Badge>
                  {priorityConfig && (
                    <Badge
                      variant={
                        priorityConfig.id === "critical"
                          ? "danger"
                          : priorityConfig.id === "high"
                          ? "warning"
                          : "accent"
                      }
                      size="md"
                      pulse={priorityConfig.id === "critical"}
                    >
                      {t(`priority.${priorityConfig.id}`)}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-bg-primary border border-border">
                <p className="text-sm text-text-primary leading-relaxed">
                  {complaint.summary || complaint.rawText}
                </p>
              </div>

              {/* Safety Signals Layer */}
              <div className="mt-4 p-4 rounded-xl bg-bg-primary border border-border">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold flex items-center gap-2">
                    <Activity size={16} className="text-text-muted" /> {t("track.safetySignals")}
                  </span>
                  <Badge variant="outline" size="sm" className={getSafetySignals(complaint.category).color + " gap-1"}>
                    {getSafetySignals(complaint.category).icon} {getSafetySignals(complaint.category).level}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  {getSafetySignals(complaint.category).signals.map((signal, idx) => (
                    <Badge key={idx} variant="outline" size="sm" className="bg-bg-elevated text-text-secondary border-border">
                      {signal}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-4 mt-4 text-xs text-text-muted">
                <span className="flex items-center gap-1">
                  <Clock size={12} /> {t("track.filed", { date: formatDateTime(complaint.createdAt) })}
                </span>
                {complaint.affectedPeople && (
                  <span className="flex items-center gap-1">
                    <TrendingUp size={12} /> {t("track.affected", { count: complaint.affectedPeople })}
                  </span>
                )}
              </div>
            </Card>

            {/* Escalation banner */}
            {escalationLevel > 0 && complaint.status !== "resolved" && complaint.status !== "rejected" && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <Card variant="outline" padding="md" className="border-danger text-danger bg-danger/5 shadow-sm">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-danger/10 flex items-center justify-center shrink-0">
                      <ShieldAlert size={24} className="text-danger" />
                    </div>
                    <div className="flex-1">
                      <p className="font-bold text-lg mb-1">
                        {t("track.escTitle", { level: escalationLevel })}
                      </p>
                      <p className="text-sm font-medium opacity-90">
                        {(() => {
                          const days = Math.floor((new Date().getTime() - new Date(complaint.createdAt).getTime()) / (1000 * 3600 * 24));
                          return t("track.escDesc", { days, target: t(`escalation.level${escalationLevel}`) });
                        })()}
                      </p>
                    </div>
                  </div>
                </Card>
              </motion.div>
            )}

            {/* Responsible Authority */}
            <Card variant="outline" padding="lg" className="border-border">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold flex items-center gap-2">
                  <UserCheck size={18} className="text-accent" />
                  {t("track.authorityTitle")}
                </h3>
                <Badge variant="outline" size="sm" className="bg-bg-elevated text-text-secondary border-border">
                  {t(`status.${complaint.status}`)}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 rounded-xl bg-bg-primary border border-border">
                  <p className="text-xs text-text-muted mb-1 uppercase tracking-wider font-semibold">{t("track.department")}</p>
                  <p className="font-medium text-sm text-text-primary">{complaint.assignedDepartment}</p>
                </div>
                <div className="p-3 rounded-xl bg-bg-primary border border-border">
                  <p className="text-xs text-text-muted mb-1 uppercase tracking-wider font-semibold">{t("track.assignedOfficer")}</p>
                  <p className="font-medium text-sm text-text-primary">{complaint.assignedOfficer}</p>
                </div>
              </div>
            </Card>

            {/* Timeline */}
            <Card variant="solid" padding="lg">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-semibold flex items-center gap-2">
                  <Clock size={18} className="text-accent" />
                  {t("track.timelineTitle")}
                </h3>
                <Badge variant="outline" size="sm" className="border-success/30 text-success gap-1 bg-success/5">
                  <ShieldCheck size={12} /> {t("track.secureHistory")}
                </Badge>
              </div>
              <Timeline steps={buildTimelineSteps(complaint)} />
            </Card>

            {/* Proof of action */}
            {complaint.proofOfAction.length > 0 && (
              <Card variant="solid" padding="lg">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold flex items-center gap-2">
                    {t("track.proofTitle")}
                  </h3>
                  <Badge variant="success" size="sm" className="gap-1">
                    <CheckCircle2 size={12} /> {t("track.proofVerified")}
                  </Badge>
                </div>
                <div className="space-y-3">
                  {complaint.proofOfAction.map((proof) => (
                    <div
                      key={proof.id}
                      className="p-3 rounded-xl bg-bg-primary border border-border"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <Badge
                          variant={proof.type === "after" ? "success" : "default"}
                          size="sm"
                        >
                          {proof.type === "before" ? t("track.proof.before") : proof.type === "after" ? t("track.proof.after") : t("track.proof.note")}
                        </Badge>
                        <span className="text-xs text-text-muted">
                          {formatDateTime(proof.uploadedAt)}
                        </span>
                      </div>
                      <p className="text-sm text-text-primary">{proof.note}</p>
                      <p className="text-xs text-text-muted mt-1">{t("common.by")} {proof.uploadedBy}</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* Community Validation & Support */}
            <Card variant="outline" padding="lg" className="border-accent/20 bg-bg-surface/50">
              <div className="flex flex-col sm:flex-row gap-6">
                
                {/* Credibility Score & Validator Badge */}
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <ShieldAlert size={18} className="text-accent" />
                      <span className="text-sm font-medium">{t("track.credibility")}</span>
                    </div>
                    {complaint.validatorEndorsements > 0 && (
                      <Badge variant="success" size="sm" className="gap-1 animate-pulse">
                        <CheckCircle2 size={12} /> {t("track.trustedValidator")}
                      </Badge>
                    )}
                  </div>
                  
                  {/* Calculate credibility score: votes * 10 + validators * 50 (cap at 100) */}
                  {(() => {
                    const calculatedScore = Math.min(100, (complaint.communityVotes * 10) + (complaint.validatorEndorsements * 50) + (complaint.genuinenessScore || 0));
                    return (
                      <>
                        <div className="flex items-end gap-3 mb-2">
                          <span className="font-display text-4xl font-bold text-accent">
                            {calculatedScore}%
                          </span>
                          <span className="text-sm text-text-secondary mb-1">{t("track.confidence")}</span>
                        </div>
                        <div className="h-2 bg-bg-elevated rounded-full overflow-hidden">
                          <motion.div 
                            className="h-full bg-accent"
                            initial={{ width: 0 }}
                            animate={{ width: `${calculatedScore}%` }}
                            transition={{ duration: 1, ease: "easeOut" }}
                          />
                        </div>
                      </>
                    );
                  })()}
                  <p className="text-xs text-text-muted mt-2">
                    {t("track.credDesc")}
                  </p>
                </div>

                {/* Vertical Divider */}
                <div className="hidden sm:block w-px bg-border" />

                {/* Community Votes */}
                <div className="flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <TrendingUp size={18} className="text-text-primary" />
                      <span className="text-sm font-medium">{t("track.consensus")}</span>
                    </div>
                    <div className="flex items-center gap-4 text-sm mb-4">
                      <span className="flex items-center gap-1.5 text-text-secondary">
                        <Users size={16} /> {t("track.citizensAffected", { count: complaint.communityVotes })}
                      </span>
                      <span className="flex items-center gap-1.5 text-text-secondary">
                        <CheckCircle2 size={16} className="text-success" /> {t("track.validatorsCount", { count: complaint.validatorEndorsements })}
                      </span>
                    </div>
                  </div>
                  
                  {voteNotice && (
                    <p role="alert" className="text-xs text-warning mb-3">{voteNotice}</p>
                  )}

                  <Button 
                    variant="secondary" 
                    size="sm" 
                    className="w-full sm:w-auto mt-auto"
                    icon={<TrendingUp size={16} />}
                    loading={isVoting}
                    onClick={handleVote}
                  >
                    {t("track.voteBtn")}
                  </Button>
                </div>

              </div>
            </Card>

            {/* Optional Community Support Block for Escalated issues */}
            {relatedInitiatives.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                <Card variant="outline" padding="lg" className="border-success/25 bg-success/5">
                  <div className="flex items-center gap-2 mb-3">
                    <Sparkles size={18} className="text-success" />
                    <h3 className="font-bold text-base text-text-primary">
                      {t("comm.init.relatedActionsTitle")}
                    </h3>
                  </div>
                  <div className="space-y-2.5">
                    {relatedInitiatives.map((init) => (
                      <div
                        key={init.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-bg-elevated border border-border"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-text-primary">{init.title}</span>
                            {init.organization?.verified && (
                              <Badge variant="success" size="sm" icon={<ShieldCheck size={11} />}>
                                {t("comm.ngo.verifiedBadge")}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted">
                            <span className="inline-flex items-center gap-1">
                              <MapPin size={12} />
                              {init.location}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar size={12} />
                              {formatDateTime(init.starts_at)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users size={12} />
                              {init.volunteer_count + init.supporter_count}
                            </span>
                          </div>
                        </div>
                        <Link href={`/community?initiative=${encodeURIComponent(init.id)}`}>
                          <Button variant="primary" size="sm" iconRight={<ArrowUpRight size={14} />}>
                            {t("comm.init.viewDetails")}
                          </Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                </Card>
              </motion.div>
            )}

            {escalationLevel > 0 && complaint.status !== "resolved" && complaint.status !== "rejected" && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                <Card variant="solid" padding="lg" className="border-border">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 bg-bg-surface rounded-xl flex items-center justify-center shrink-0 text-text-primary">
                      <HeartHandshake size={24} />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-bold text-lg mb-1">{t("track.supportTitle")}</h3>
                      <p className="text-sm text-text-secondary mb-4 leading-relaxed">
                        {t("track.supportDesc")}
                      </p>
                      <Link href="/support">
                        <Button variant="outline">
                          {t("track.supportBtn")}
                        </Button>
                      </Link>
                    </div>
                  </div>
                </Card>
              </motion.div>
            )}

            {/* Resolution Follow-up Notice */}
            {complaint.status === "resolved" && (
              <Card variant="solid" padding="lg" className="border-accent border-2">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-lg flex items-center gap-2 mb-1">
                      <ShieldCheck size={20} className="text-success" />
                      {t("track.resolvedTitle")}
                    </h3>
                    <p className="text-sm text-text-secondary">
                      {t("track.resolvedDesc", { id: complaint.id })}
                    </p>
                  </div>
                  <Link href="/submit">
                    <Button variant="outline" size="sm">
                      {t("track.reportFollowup")}
                    </Button>
                  </Link>
                </div>
              </Card>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}

function TrackingFallback() {
  const { t } = useI18n();
  return <div className="min-h-screen flex items-center justify-center"><p className="text-text-muted">{t("common.loading")}</p></div>;
}

export default function TrackingPage() {
  return (
    <Suspense fallback={<TrackingFallback />}>
      <TrackingContent />
    </Suspense>
  );
}
