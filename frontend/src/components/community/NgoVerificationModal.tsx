"use client";

import { useState } from "react";
import { ShieldCheck, UploadCloud, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input, Textarea } from "@/components/ui/Input";
import { ngoService } from "@/services/ngoService";
import type { NgoOrganization } from "@/lib/types";
import { useI18n } from "@/lib/i18n/I18nContext";

interface NgoVerificationModalProps {
  open: boolean;
  onClose: () => void;
  existingOrg: NgoOrganization | null;
  onSuccess: (org: NgoOrganization) => void;
}

const FOCUS_OPTIONS = [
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
];

export function NgoVerificationModal({
  open,
  onClose,
  existingOrg,
  onSuccess,
}: NgoVerificationModalProps) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("comm.ngo.modalTitle")}
      description={t("comm.ngo.modalDesc")}
      size="lg"
    >
      {open && (
        <NgoVerificationForm
          key={`${existingOrg?.id || "new"}-${existingOrg?.updated_at || existingOrg?.verification_status || "init"}`}
          onClose={onClose}
          existingOrg={existingOrg}
          onSuccess={onSuccess}
        />
      )}
    </Modal>
  );
}

function NgoVerificationForm({
  onClose,
  existingOrg,
  onSuccess,
}: Omit<NgoVerificationModalProps, "open">) {
  const { t } = useI18n();
  const [name, setName] = useState(existingOrg?.name || "");
  const [registrationNumber, setRegistrationNumber] = useState(existingOrg?.registration_number || "");
  const [description, setDescription] = useState(existingOrg?.description || "");
  const [contactEmail, setContactEmail] = useState(existingOrg?.contact_email || "");
  const [contactPhone, setContactPhone] = useState(existingOrg?.contact_phone || "");
  const [cityState, setCityState] = useState(existingOrg?.city_state || "");
  const [website, setWebsite] = useState(existingOrg?.website || "");
  const [focusAreas, setFocusAreas] = useState<string[]>(
    existingOrg?.focus_areas?.length ? existingOrg.focus_areas : ["community"]
  );
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const toggleFocus = (area: string) => {
    setFocusAreas((prev) =>
      prev.includes(area) ? prev.filter((item) => item !== area) : [...prev, area]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      let org = await ngoService.apply({
        name,
        registration_number: registrationNumber || undefined,
        description,
        contact_email: contactEmail,
        contact_phone: contactPhone || undefined,
        city_state: cityState || undefined,
        website: website || undefined,
        focus_areas: focusAreas,
      });

      if (proofFile) {
        org = await ngoService.uploadProof(proofFile);
      }

      onSuccess(org);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("comm.ngo.applyError"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
      <div className="space-y-5">
        {existingOrg && (
          <div className="rounded-xl p-4 bg-bg-surface border border-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {existingOrg.verification_status === "verified" ? (
                <CheckCircle2 size={18} className="text-success" />
              ) : existingOrg.verification_status === "pending" ? (
                <Clock size={18} className="text-warning" />
              ) : (
                <AlertTriangle size={18} className="text-danger" />
              )}
              <div>
                <p className="text-sm font-semibold text-text-primary">{existingOrg.name}</p>
                <p className="text-xs text-text-muted">
                  {t(`comm.ngo.statusDesc.${existingOrg.verification_status}`)}
                </p>
                {existingOrg.rejection_reason && (
                  <p className="text-xs text-danger mt-1">{existingOrg.rejection_reason}</p>
                )}
              </div>
            </div>
            <Badge
              variant={
                existingOrg.verification_status === "verified"
                  ? "success"
                  : existingOrg.verification_status === "pending"
                    ? "warning"
                    : "danger"
              }
            >
              {t(`comm.ngo.status.${existingOrg.verification_status}`)}
            </Badge>
          </div>
        )}

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-sm text-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t("comm.ngo.orgNameLabel")}
              placeholder={t("comm.ngo.orgNamePh")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              inputSize="md"
              required
            />
            <Input
              label={t("comm.ngo.regNumberLabel")}
              placeholder={t("comm.ngo.regNumberPh")}
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              inputSize="md"
            />
          </div>

          <Textarea
            label={t("comm.ngo.descLabel")}
            placeholder={t("comm.ngo.descPh")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="min-h-[96px]"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t("comm.ngo.emailLabel")}
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              inputSize="md"
              required
            />
            <Input
              label={t("comm.ngo.phoneLabel")}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              inputSize="md"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t("comm.ngo.cityLabel")}
              value={cityState}
              onChange={(e) => setCityState(e.target.value)}
              inputSize="md"
            />
            <Input
              label={t("comm.ngo.websiteLabel")}
              placeholder="https://"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              inputSize="md"
            />
          </div>

          <div>
            <p className="text-sm font-medium text-text-secondary mb-2">{t("comm.ngo.focusLabel")}</p>
            <div className="flex flex-wrap gap-2">
              {FOCUS_OPTIONS.map((area) => {
                const selected = focusAreas.includes(area);
                return (
                  <button
                    key={area}
                    type="button"
                    onClick={() => toggleFocus(area)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors ${
                      selected
                        ? "bg-accent text-white border-accent"
                        : "bg-bg-surface text-text-secondary border-border hover:border-border-hover"
                    }`}
                  >
                    {t(`comm.init.cat.${area}`)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1.5">
              {t("comm.ngo.proofLabel")}
            </label>
            <label className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-border hover:border-accent bg-bg-surface cursor-pointer transition-colors">
              <UploadCloud size={18} className="text-accent shrink-0" />
              <span className="text-xs text-text-secondary truncate">
                {proofFile
                  ? proofFile.name
                  : existingOrg?.proof_document_url
                    ? t("comm.ngo.proofUploaded")
                    : t("comm.ngo.proofHint")}
              </span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => setProofFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={submitting}
              icon={<ShieldCheck size={15} />}
            >
              {existingOrg ? t("comm.ngo.updateSubmitBtn") : t("comm.ngo.submitBtn")}
            </Button>
          </div>
        </form>
      </div>
  );
}
