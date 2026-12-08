"use client";

import Link from "next/link";
import {
  Calendar,
  MapPin,
  Users,
  ShieldCheck,
  Sparkles,
  Megaphone,
  ArrowUpRight,
  Flag,
  CheckCircle2,
  Clock,
  FileEdit,
  Link2,
} from "lucide-react";
import type { CommunityInitiative, InitiativeStatus } from "@/lib/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n/I18nContext";

interface InitiativeCardProps {
  initiative: CommunityInitiative;
  isAuthenticated?: boolean;
  onViewDetails: (initiative: CommunityInitiative) => void;
  onJoinOrSupport: (initiative: CommunityInitiative) => void;
  onWithdraw?: (initiative: CommunityInitiative) => void;
  onEditDraft?: (initiative: CommunityInitiative) => void;
  onPublishDraft?: (initiative: CommunityInitiative) => void;
  onReport?: (initiative: CommunityInitiative) => void;
  busyId?: string | null;
}

const STATUS_BADGE_MAP: Record<
  InitiativeStatus,
  "default" | "accent" | "warning" | "danger" | "success" | "outline"
> = {
  draft: "outline",
  pending_review: "warning",
  approved: "success",
  flagged: "danger",
  rejected: "danger",
  completed: "accent",
  cancelled: "default",
};

export function InitiativeCard({
  initiative,
  isAuthenticated = true,
  onViewDetails,
  onJoinOrSupport,
  onWithdraw,
  onEditDraft,
  onPublishDraft,
  onReport,
  busyId,
}: InitiativeCardProps) {
  const { t, formatDateTime, formatNumber } = useI18n();
  const myStatus = initiative.my_participation?.status;
  const isPendingApproval = myStatus === "pending_approval";
  const isDeclined = myStatus === "rejected";
  const isApprovedJoined = myStatus === "approved" || myStatus === "registered" || myStatus === "attended";
  const isJoined = isPendingApproval || isApprovedJoined;
  const isBusy = busyId === initiative.id;
  const isFull =
    initiative.type === "event" &&
    Boolean(initiative.max_volunteers && initiative.volunteer_count >= initiative.max_volunteers);
  const canJoin = initiative.status === "approved" && !isJoined && !isFull;

  const isDraftOrRejected = initiative.status === "draft" || initiative.status === "rejected";

  return (
    <article className="bg-bg-elevated border border-border rounded-2xl p-5 sm:p-6 hover:border-border-hover shadow-sm transition-all flex flex-col gap-4">
      {/* Header Badges & Organizer */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={initiative.type === "event" ? "accent" : "warning"}
              icon={initiative.type === "event" ? <Sparkles size={12} /> : <Megaphone size={12} />}
            >
              {t(`comm.init.type.${initiative.type}`)}
            </Badge>
            <Badge variant="default">
              {t(`comm.init.action.${initiative.action_type}`)}
            </Badge>
            <Badge variant={STATUS_BADGE_MAP[initiative.status] || "default"}>
              {t(`comm.init.status.${initiative.status}`)}
            </Badge>
            {initiative.distance_km !== null && initiative.distance_km !== undefined && (
              <Badge variant="outline">
                {t("comm.init.distanceKm", { km: initiative.distance_km })}
              </Badge>
            )}
          </div>

          <h3 className="text-lg sm:text-xl font-display font-bold text-text-primary leading-snug">
            {initiative.title}
          </h3>

          <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
            <span className="font-semibold text-text-primary">
              {initiative.organization?.name || initiative.organization_name}
            </span>
            {initiative.organization?.verified && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/10 text-success border border-success/20 font-medium">
                <ShieldCheck size={12} />
                {t("comm.ngo.verifiedBadge")}
              </span>
            )}
            <span>•</span>
            <span className="capitalize">{t(`comm.init.cat.${initiative.category}`)}</span>
          </div>
        </div>

        {onReport && initiative.status === "approved" && (
          <button
            type="button"
            onClick={() => onReport(initiative)}
            title={t("comm.init.reportBtn")}
            className="p-2 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition-colors cursor-pointer shrink-0"
          >
            <Flag size={15} />
          </button>
        )}
      </div>

      {/* Preview Image */}
      {initiative.media_urls && initiative.media_urls.length > 0 && (
        <div className="w-full h-44 rounded-xl overflow-hidden border border-border bg-bg-surface">
          <img
            src={initiative.media_urls[0]}
            alt={initiative.title}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Description */}
      <p className="text-sm text-text-secondary leading-relaxed line-clamp-3">
        {initiative.description}
      </p>

      {/* Safety reminder for campaigns */}
      {initiative.type === "campaign" && (
        <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 px-3.5 py-2.5 text-xs text-text-secondary">
          <span className="font-semibold text-amber-600 dark:text-amber-400">
            {t("comm.init.peacefulNoticeTitle")}:{" "}
          </span>
          {t("comm.init.peacefulNoticeShort")}
        </div>
      )}

      {/* Metadata Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-text-secondary bg-bg-surface rounded-xl p-3 border border-border">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin size={14} className="text-accent shrink-0" />
          <span className="truncate">{initiative.location}</span>
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <Calendar size={14} className="text-accent shrink-0" />
          <span className="truncate">{formatDateTime(initiative.starts_at)}</span>
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <Users size={14} className="text-accent shrink-0" />
          <span className="truncate">
            {initiative.type === "event"
              ? initiative.max_volunteers
                ? t("comm.init.volunteersCap", {
                    count: formatNumber(initiative.volunteer_count),
                    max: formatNumber(initiative.max_volunteers),
                  })
                : t("comm.init.volunteersCount", {
                    count: formatNumber(initiative.volunteer_count),
                  })
              : t("comm.init.supportersCount", {
                  count: formatNumber(initiative.supporter_count + initiative.volunteer_count),
                })}
          </span>
        </div>
      </div>

      {/* Linked Complaint Issue */}
      {initiative.related_complaint && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-accent/5 border border-accent/20 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Link2 size={14} className="text-accent shrink-0" />
            <span className="text-text-muted shrink-0">{t("comm.init.linkedIssue")}:</span>
            <span className="font-semibold text-text-primary truncate">
              {initiative.related_complaint.complaint_code} — {initiative.related_complaint.title}
            </span>
          </div>
          <Link
            href={`/track?id=${encodeURIComponent(initiative.related_complaint.complaint_code)}`}
            className="inline-flex items-center gap-1 font-medium text-accent hover:underline shrink-0"
          >
            {t("comm.init.viewIssue")}
            <ArrowUpRight size={13} />
          </Link>
        </div>
      )}

      {/* Actions */}
      {isPendingApproval && (
        <div className="px-3 py-2 rounded-lg bg-warning/10 border border-warning/30 text-xs text-warning flex items-center gap-2">
          <Clock size={14} className="shrink-0" />
          <span>Pending Admin Verification — your mobile details are under review.</span>
        </div>
      )}

      {isApprovedJoined && (
        <div className="px-3 py-2 rounded-lg bg-success/10 border border-success/30 text-xs text-success flex items-center gap-2">
          <CheckCircle2 size={14} className="shrink-0" />
          <span>Verified &amp; Approved — your spot in this event is confirmed.</span>
        </div>
      )}

      {isDeclined && (
        <div className="px-3 py-2 rounded-lg bg-danger/10 border border-danger/30 text-xs text-danger space-y-0.5">
          <div className="font-medium">Application Disagreed by Admin</div>
          {initiative.my_participation?.verification_note && (
            <div className="text-text-secondary">
              Reason: {initiative.my_participation.verification_note}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onViewDetails(initiative)}
          >
            {t("comm.init.viewDetails")}
          </Button>

          {canJoin && (
            <Button
              variant="primary"
              size="sm"
              loading={isBusy}
              onClick={() => onJoinOrSupport(initiative)}
            >
              {!isAuthenticated
                ? "Login to Join"
                : isDeclined
                  ? "Re-apply with ID"
                  : initiative.type === "event"
                    ? t("comm.init.joinVolunteer")
                    : t("comm.init.supportCampaign")}
            </Button>
          )}

          {isJoined && onWithdraw && initiative.status === "approved" && (
            <Button
              variant="outline"
              size="sm"
              loading={isBusy}
              icon={
                isPendingApproval ? (
                  <Clock size={14} className="text-warning" />
                ) : (
                  <CheckCircle2 size={14} className="text-success" />
                )
              }
              onClick={() => onWithdraw(initiative)}
            >
              {isPendingApproval ? "Withdraw Application" : t("comm.init.joinedWithdraw")}
            </Button>
          )}

          {isFull && !isJoined && initiative.status === "approved" && (
            <span className="inline-flex items-center gap-1 text-xs text-warning font-medium px-2">
              <Clock size={13} />
              {t("comm.init.capacityFull")}
            </span>
          )}
        </div>

        {initiative.can_manage && isDraftOrRejected && (
          <div className="flex items-center gap-2">
            {onEditDraft && (
              <Button
                variant="outline"
                size="sm"
                icon={<FileEdit size={13} />}
                onClick={() => onEditDraft(initiative)}
              >
                {t("comm.init.editDraft")}
              </Button>
            )}
            {onPublishDraft && (
              <Button
                variant="primary"
                size="sm"
                loading={isBusy}
                onClick={() => onPublishDraft(initiative)}
              >
                {t("comm.init.publishBtn")}
              </Button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
