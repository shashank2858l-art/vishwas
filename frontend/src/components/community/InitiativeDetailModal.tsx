"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  MapPin,
  Users,
  ShieldCheck,
  Clock,
  CheckCircle2,
  Link2,
  ArrowUpRight,
  Flag,
  Send,
  Sparkles,
  Megaphone,
  Bell,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { initiativeService } from "@/services/initiativeService";
import type { CommunityInitiative } from "@/lib/types";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useAuth } from "@/lib/auth/AuthContext";

interface InitiativeDetailModalProps {
  open: boolean;
  initiativeId: string | null;
  onClose: () => void;
  onUpdated: (initiative: CommunityInitiative) => void;
}

export function InitiativeDetailModal({
  open,
  initiativeId,
  onClose,
  onUpdated,
}: InitiativeDetailModalProps) {
  const { t, formatDateTime, formatNumber } = useI18n();
  const { isAuthenticated, user } = useAuth();
  const router = useRouter();
  const [detail, setDetail] = useState<CommunityInitiative | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [shareNamePublicly, setShareNamePublicly] = useState(true);
  const [mobileNumber, setMobileNumber] = useState("");
  const [applyNote, setApplyNote] = useState("");
  const [joinBusy, setJoinBusy] = useState(false);

  // Organizer update/outcome forms
  const [updateTitle, setUpdateTitle] = useState("");
  const [updateContent, setUpdateContent] = useState("");
  const [updateType, setUpdateType] = useState<"update" | "reminder">("update");
  const [postingUpdate, setPostingUpdate] = useState(false);
  const [outcomeSummary, setOutcomeSummary] = useState("");
  const [completing, setCompleting] = useState(false);

  // Citizen report form
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportDetails, setReportDetails] = useState("");
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (!open || !initiativeId) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      setNotice("");
      setShowReportForm(false);
      setMobileNumber(user?.phone ? user.phone.replace(/\D/g, "").slice(0, 10) : "");
      setApplyNote("");

      initiativeService
        .getById(initiativeId)
        .then((res) => {
          if (!cancelled) setDetail(res);
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : t("comm.init.loadError"));
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, initiativeId, t]);

  const handleJoin = async (participationType: "volunteer" | "supporter") => {
    if (!detail) return;
    if (!isAuthenticated) {
      onClose();
      router.push("/login");
      return;
    }
    const cleanMobile = mobileNumber.replace(/\D/g, "");
    if (!/^[6-9]\d{9}$/.test(cleanMobile) && !/^\d{10}$/.test(cleanMobile)) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    setJoinBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await initiativeService.participate(detail.id, {
        participation_type: participationType,
        mobile_number: cleanMobile,
        share_name_publicly: shareNamePublicly,
        note: applyNote.trim() || undefined,
      });
      setDetail(res.initiative);
      onUpdated(res.initiative);
      setNotice(
        `Application submitted for "${res.confirmation.initiative_title}". Waiting for Admin identity verification.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t("comm.init.joinError"));
    } finally {
      setJoinBusy(false);
    }
  };

  const handleWithdraw = async () => {
    if (!detail) return;
    setJoinBusy(true);
    setError("");
    try {
      const res = await initiativeService.withdraw(detail.id);
      if (res.initiative) {
        setDetail(res.initiative);
        onUpdated(res.initiative);
      }
      setNotice(t("comm.init.withdrawnConfirm"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("comm.init.withdrawError"));
    } finally {
      setJoinBusy(false);
    }
  };

  const handlePostUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setPostingUpdate(true);
    setError("");
    try {
      await initiativeService.postUpdate(detail.id, {
        update_type: updateType,
        title: updateTitle,
        content: updateContent,
      });
      const fresh = await initiativeService.getById(detail.id);
      setDetail(fresh);
      onUpdated(fresh);
      setUpdateTitle("");
      setUpdateContent("");
      setNotice(t("comm.init.updatePosted"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("comm.init.updateError"));
    } finally {
      setPostingUpdate(false);
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setCompleting(true);
    setError("");
    try {
      const updated = await initiativeService.complete(detail.id, {
        outcome_summary: outcomeSummary,
      });
      setDetail(updated);
      onUpdated(updated);
      setOutcomeSummary("");
      setNotice(t("comm.init.completedConfirm"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("comm.init.completeError"));
    } finally {
      setCompleting(false);
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setReporting(true);
    setError("");
    try {
      await initiativeService.report(detail.id, {
        reason: reportReason,
        details: reportDetails || undefined,
      });
      setShowReportForm(false);
      setReportReason("");
      setReportDetails("");
      setNotice(t("comm.init.reportSuccess"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("comm.init.reportError"));
    } finally {
      setReporting(false);
    }
  };

  const myParticipationStatus = detail?.my_participation?.status;
  const isPendingApproval = myParticipationStatus === "pending_approval";
  const isDeclined = myParticipationStatus === "rejected";
  const isApprovedJoined =
    myParticipationStatus === "approved" ||
    myParticipationStatus === "registered" ||
    myParticipationStatus === "attended";
  const isJoined = isPendingApproval || isApprovedJoined;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={detail?.title || t("comm.init.detailsTitle")}
      size="xl"
    >
      {loading ? (
        <div className="py-12 text-center text-sm text-text-muted">{t("common.loading")}</div>
      ) : !detail ? (
        <div className="py-8 text-center text-sm text-danger">{error || t("comm.init.notFound")}</div>
      ) : (
        <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
          {notice && (
            <div className="p-3 rounded-xl bg-success/10 border border-success/30 text-sm text-success">
              {notice}
            </div>
          )}
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-sm text-danger">
              {error}
            </div>
          )}

          {/* Header badges & Organizer */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={detail.type === "event" ? "accent" : "warning"}
                icon={detail.type === "event" ? <Sparkles size={12} /> : <Megaphone size={12} />}
              >
                {t(`comm.init.type.${detail.type}`)}
              </Badge>
              <Badge variant="default">{t(`comm.init.action.${detail.action_type}`)}</Badge>
              <Badge variant="outline">{t(`comm.init.cat.${detail.category}`)}</Badge>
              <Badge variant={detail.status === "approved" ? "success" : "default"}>
                {t(`comm.init.status.${detail.status}`)}
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-text-primary">
                {detail.organization?.name || detail.organization_name}
              </span>
              {detail.organization?.verified && (
                <Badge variant="success" icon={<ShieldCheck size={12} />}>
                  {t("comm.ngo.verifiedBadge")}
                </Badge>
              )}
            </div>
          </div>

          {/* Safety Disclaimer for Campaigns */}
          {detail.type === "campaign" && (
            <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-3.5 text-xs text-text-secondary">
              <p className="font-semibold text-amber-600 dark:text-amber-400 mb-1">
                {t("comm.init.peacefulNoticeTitle")}
              </p>
              <p>{t("comm.init.peacefulNoticeFull")}</p>
            </div>
          )}

          {/* Media */}
          {detail.media_urls && detail.media_urls.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {detail.media_urls.map((url, idx) => (
                <div key={idx} className="h-44 rounded-xl overflow-hidden border border-border bg-bg-surface">
                  <img src={url} alt={detail.title} className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
          )}

          {/* Objective & Description */}
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-bg-surface border border-border">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-1">
                {t("comm.init.form.objective")}
              </p>
              <p className="text-sm text-text-primary font-medium">{detail.objective}</p>
            </div>
            <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-line">
              {detail.description}
            </p>
          </div>

          {/* Logistics Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-bg-surface rounded-xl p-4 border border-border">
            <div className="flex items-start gap-2">
              <MapPin size={15} className="text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-text-muted">{t("comm.init.form.location")}</p>
                <p className="text-text-primary font-medium">{detail.location}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Calendar size={15} className="text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-text-muted">{t("comm.init.form.startsAt")}</p>
                <p className="text-text-primary font-medium">{formatDateTime(detail.starts_at)}</p>
              </div>
            </div>
            {detail.expected_duration && (
              <div className="flex items-start gap-2">
                <Clock size={15} className="text-accent shrink-0 mt-0.5" />
                <div>
                  <p className="text-text-muted">{t("comm.init.form.duration")}</p>
                  <p className="text-text-primary font-medium">{detail.expected_duration}</p>
                </div>
              </div>
            )}
            {detail.registration_deadline && (
              <div className="flex items-start gap-2">
                <Clock size={15} className="text-warning shrink-0 mt-0.5" />
                <div>
                  <p className="text-text-muted">{t("comm.init.form.deadline")}</p>
                  <p className="text-text-primary font-medium">
                    {formatDateTime(detail.registration_deadline)}
                  </p>
                </div>
              </div>
            )}
          </div>

          {(detail.volunteer_requirements || detail.participation_instructions || detail.contact_info) && (
            <div className="space-y-2.5 text-sm p-4 rounded-xl bg-bg-surface border border-border">
              {detail.volunteer_requirements && (
                <div>
                  <p className="text-xs font-semibold text-text-muted">{t("comm.init.form.requirements")}</p>
                  <p className="text-text-primary">{detail.volunteer_requirements}</p>
                </div>
              )}
              {detail.participation_instructions && (
                <div>
                  <p className="text-xs font-semibold text-text-muted">{t("comm.init.form.instructions")}</p>
                  <p className="text-text-primary whitespace-pre-line">{detail.participation_instructions}</p>
                </div>
              )}
              {detail.contact_info && (
                <div>
                  <p className="text-xs font-semibold text-text-muted">{t("comm.init.form.contactInfo")}</p>
                  <p className="text-text-primary">{detail.contact_info}</p>
                </div>
              )}
            </div>
          )}

          {/* Linked Original Community Issue */}
          {detail.related_complaint && (
            <div className="rounded-xl bg-accent/5 border border-accent/20 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-accent uppercase tracking-wide">
                  <Link2 size={14} />
                  {t("comm.init.linkedIssue")}
                </div>
                <p className="text-sm font-semibold text-text-primary">
                  {detail.related_complaint.complaint_code} — {detail.related_complaint.title}
                </p>
                <p className="text-xs text-text-muted">
                  {t(`cat.${detail.related_complaint.category}`)} • {t(`status.${detail.related_complaint.status}`)}
                  {detail.related_complaint.location ? ` • ${detail.related_complaint.location}` : ""}
                </p>
              </div>
              <Link href={`/track?id=${encodeURIComponent(detail.related_complaint.complaint_code)}`}>
                <Button variant="outline" size="sm" iconRight={<ArrowUpRight size={14} />}>
                  {t("comm.init.viewIssue")}
                </Button>
              </Link>
            </div>
          )}

          {/* Post-event Outcomes */}
          {detail.outcome_summary && (
            <div className="rounded-xl bg-success/5 border border-success/25 p-4 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-success flex items-center gap-1.5">
                <CheckCircle2 size={14} />
                {t("comm.init.outcomeTitle")}
              </p>
              <p className="text-sm text-text-primary whitespace-pre-line">{detail.outcome_summary}</p>
            </div>
          )}

          {/* Volunteer / Support Participation Box */}
          {detail.status === "approved" && (
            <div className="p-4 rounded-xl bg-bg-surface border border-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users size={16} className="text-accent" />
                  <span className="text-sm font-semibold text-text-primary">
                    {t("comm.init.participationBoxTitle")}
                  </span>
                </div>
                <span className="text-xs text-text-muted">
                  {t("comm.init.volunteersCount", { count: formatNumber(detail.volunteer_count) })} •{" "}
                  {t("comm.init.supportersCount", { count: formatNumber(detail.supporter_count) })}
                </span>
              </div>

              {isPendingApproval && (
                <div className="px-3 py-2 rounded-lg bg-warning/10 border border-warning/30 text-xs text-warning flex items-center gap-2">
                  <Clock size={14} className="shrink-0" />
                  <span>Pending Admin Verification — your mobile details are under review.</span>
                </div>
              )}

              {isApprovedJoined && (
                <div className="px-3 py-2 rounded-lg bg-success/10 border border-success/30 text-xs text-success flex items-center gap-2">
                  <CheckCircle2 size={14} className="shrink-0" />
                  <span>Verified &amp; Approved by Admin — your spot in this event is confirmed.</span>
                </div>
              )}

              {isDeclined && (
                <div className="px-3 py-2 rounded-lg bg-danger/10 border border-danger/30 text-xs text-danger space-y-0.5">
                  <div className="font-medium">Application Disagreed by Admin</div>
                  {detail.my_participation?.verification_note && (
                    <div className="text-text-secondary">
                      Reason: {detail.my_participation.verification_note}
                    </div>
                  )}
                </div>
              )}

              {!isJoined && isAuthenticated && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs text-text-secondary">
                    Enter a mobile number the administrator can use to contact you about your application.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      label="Mobile Number (10 digits) *"
                      placeholder="10-digit mobile number"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      maxLength={10}
                      inputMode="numeric"
                      inputSize="md"
                    />
                  </div>
                  <Input
                    label="Note (Optional)"
                    placeholder="Availability or brief note for admin"
                    value={applyNote}
                    onChange={(e) => setApplyNote(e.target.value)}
                    maxLength={400}
                    inputSize="md"
                  />
                  <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={shareNamePublicly}
                      onChange={(e) => setShareNamePublicly(e.target.checked)}
                      className="rounded border-border"
                    />
                    <span>{t("comm.init.shareNameConsent")}</span>
                  </label>
                </div>
              )}

              {!isJoined && !isAuthenticated && (
                <p className="text-xs text-text-secondary">
                  {t("comm.init.loginToJoin")}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {!isJoined ? (
                  !isAuthenticated ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        onClose();
                        router.push("/login");
                      }}
                    >
                      Login to Join
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={joinBusy}
                        onClick={() => {
                          void handleJoin("volunteer");
                        }}
                      >
                        {isDeclined ? "Re-apply with ID" : t("comm.init.joinVolunteer")}
                      </Button>
                      {detail.type === "campaign" && (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={joinBusy}
                          onClick={() => {
                            void handleJoin("supporter");
                          }}
                        >
                          {t("comm.init.supportCampaign")}
                        </Button>
                      )}
                    </>
                  )
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    loading={joinBusy}
                    icon={
                      isPendingApproval ? (
                        <Clock size={14} className="text-warning" />
                      ) : (
                        <CheckCircle2 size={14} className="text-success" />
                      )
                    }
                    onClick={() => {
                      void handleWithdraw();
                    }}
                  >
                    {isPendingApproval ? "Withdraw Application" : t("comm.init.joinedWithdraw")}
                  </Button>
                )}

                <button
                  type="button"
                  onClick={() => setShowReportForm(!showReportForm)}
                  className="ml-auto inline-flex items-center gap-1 text-xs text-text-muted hover:text-danger cursor-pointer"
                >
                  <Flag size={13} />
                  {t("comm.init.reportBtn")}
                </button>
              </div>
            </div>
          )}

          {/* Citizen Report Form */}
          {showReportForm && (
            <form onSubmit={handleReport} className="p-4 rounded-xl bg-danger/5 border border-danger/20 space-y-3">
              <p className="text-xs font-semibold text-danger">{t("comm.init.reportTitle")}</p>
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
                className="min-h-[72px]"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowReportForm(false)}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" variant="danger" size="sm" loading={reporting}>
                  {t("comm.init.submitReport")}
                </Button>
              </div>
            </form>
          )}

          {/* Privacy-Safe Participant Roster */}
          {detail.participants && detail.participants.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                {t("comm.init.participantsListTitle", { count: detail.participants.length })}
              </p>
              <div className="flex flex-wrap gap-2">
                {detail.participants.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-bg-surface border border-border text-xs text-text-secondary"
                  >
                    <span className="font-medium text-text-primary">{p.display_name}</span>
                    <span className="text-[11px] text-text-muted">
                      ({t(`comm.init.partType.${p.participation_type}`)})
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Updates / Reminders Feed */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <Bell size={13} />
              {t("comm.init.updatesTitle")}
            </p>
            {(!detail.updates || detail.updates.length === 0) ? (
              <p className="text-xs text-text-muted">{t("comm.init.noUpdates")}</p>
            ) : (
              <div className="space-y-2.5">
                {detail.updates.map((upd) => (
                  <div key={upd.id} className="p-3.5 rounded-xl bg-bg-surface border border-border space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-text-primary">{upd.title}</span>
                      <Badge variant={upd.update_type === "outcome" ? "success" : "accent"}>
                        {t(`comm.init.updateType.${upd.update_type}`)}
                      </Badge>
                    </div>
                    <p className="text-xs text-text-secondary whitespace-pre-line">{upd.content}</p>
                    <p className="text-[11px] text-text-muted">{formatDateTime(upd.created_at)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Organizer Post Update & Completion Controls */}
          {detail.can_manage && (detail.status === "approved" || detail.status === "pending_review") && (
            <div className="space-y-4 pt-3 border-t border-border">
              <form onSubmit={handlePostUpdate} className="p-4 rounded-xl bg-bg-surface border border-border space-y-3">
                <p className="text-xs font-semibold text-text-primary">{t("comm.init.postUpdateTitle")}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={updateType}
                    onChange={(e) => setUpdateType(e.target.value as "update" | "reminder")}
                    className="h-10 rounded-xl bg-bg-elevated border border-border px-3 text-sm text-text-primary"
                  >
                    <option value="update">{t("comm.init.updateType.update")}</option>
                    <option value="reminder">{t("comm.init.updateType.reminder")}</option>
                  </select>
                  <div className="sm:col-span-2">
                    <Input
                      placeholder={t("comm.init.updateTitlePh")}
                      value={updateTitle}
                      onChange={(e) => setUpdateTitle(e.target.value)}
                      inputSize="md"
                      required
                    />
                  </div>
                </div>
                <Textarea
                  placeholder={t("comm.init.updateContentPh")}
                  value={updateContent}
                  onChange={(e) => setUpdateContent(e.target.value)}
                  className="min-h-[72px]"
                  required
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" loading={postingUpdate} icon={<Send size={14} />}>
                    {t("comm.init.postUpdateBtn")}
                  </Button>
                </div>
              </form>

              {detail.status === "approved" && (
                <form onSubmit={handleComplete} className="p-4 rounded-xl bg-success/5 border border-success/20 space-y-3">
                  <p className="text-xs font-semibold text-success">{t("comm.init.markCompleteTitle")}</p>
                  <Textarea
                    placeholder={t("comm.init.outcomePh")}
                    value={outcomeSummary}
                    onChange={(e) => setOutcomeSummary(e.target.value)}
                    className="min-h-[72px]"
                    required
                  />
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" size="sm" loading={completing} icon={<CheckCircle2 size={14} />}>
                      {t("comm.init.markCompleteBtn")}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
