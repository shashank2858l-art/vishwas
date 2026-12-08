"use client";

import { useState } from "react";
import { ShieldCheck, Phone, User } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { initiativeService } from "@/services/initiativeService";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import type { CommunityInitiative } from "@/lib/types";

interface ApplyEventModalProps {
  open: boolean;
  initiative: CommunityInitiative | null;
  onClose: () => void;
  onApplied: (updated: CommunityInitiative, title: string) => void;
}

export function ApplyEventModal({
  open,
  initiative,
  onClose,
  onApplied,
}: ApplyEventModalProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [mobileNumber, setMobileNumber] = useState(user?.phone || "");
  const [note, setNote] = useState("");
  const [shareNamePublicly, setShareNamePublicly] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!initiative) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMobile = mobileNumber.replace(/[\s-]/g, "").replace(/^\+91/, "");

    if (!/^\d{10}$/.test(cleanMobile)) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const res = await initiativeService.participate(initiative.id, {
        participation_type: initiative.type === "campaign" ? "supporter" : "volunteer",
        mobile_number: cleanMobile,
        share_name_publicly: shareNamePublicly,
        note: note.trim() || undefined,
      });
      setNote("");
      onApplied(res.initiative, res.confirmation.initiative_title);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("comm.init.joinError"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Apply to Join: ${initiative.title}`}
      description="Provide your identity details for admin verification before joining this event."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-sm text-danger">
            {error}
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-bg-surface border border-border flex items-center gap-3 text-sm">
          <User size={18} className="text-accent shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold text-text-primary truncate">{user?.name || "Citizen"}</p>
            {user?.email && <p className="text-xs text-text-muted truncate">{user.email}</p>}
          </div>
        </div>

        <Input
          label="Mobile Number (10 digits)"
          placeholder="e.g., 9876543210"
          value={mobileNumber}
          onChange={(e) => setMobileNumber(e.target.value)}
          icon={<Phone size={15} />}
          inputSize="md"
          maxLength={14}
          required
        />


        <Textarea
          label="Message / Availability Note (optional)"
          placeholder="Share any relevant details or availability..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="min-h-[72px]"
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

        <div className="rounded-xl bg-accent/5 border border-accent/20 p-3 text-xs text-text-secondary flex items-start gap-2">
          <ShieldCheck size={16} className="text-accent shrink-0 mt-0.5" />
          <span>
            Your mobile details are shared strictly with the administrator to verify and approve your participation. They are never displayed publicly.
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={submitting}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={submitting}>
            Submit Application
          </Button>
        </div>
      </form>
    </Modal>
  );
}
