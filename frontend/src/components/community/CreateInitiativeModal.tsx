"use client";

import { useState } from "react";
import { MapPin, UploadCloud, Sparkles, Megaphone, Shield } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { initiativeService, type CreateInitiativePayload } from "@/services/initiativeService";
import type {
  CommunityInitiative,
  Complaint,
  InitiativeActionType,
  InitiativeCategory,
  InitiativeType,
  NgoOrganization,
} from "@/lib/types";
import { useI18n } from "@/lib/i18n/I18nContext";

interface CreateInitiativeModalProps {
  open: boolean;
  onClose: () => void;
  editing?: CommunityInitiative | null;
  organization: NgoOrganization | null;
  availableComplaints: Complaint[];
  defaultComplaintId?: string | null;
  onSaved: (initiative: CommunityInitiative) => void;
}

const EVENT_ACTIONS: InitiativeActionType[] = [
  "cleaning_drive",
  "waste_management",
  "drainage_cleanup",
  "tree_plantation",
  "neighborhood_improvement",
  "awareness_drive",
];

const CAMPAIGN_ACTIONS: InitiativeActionType[] = [
  "peaceful_protest",
  "candlelight_vigil",
  "solidarity_gathering",
  "petition_drive",
  "peaceful_march",
  "public_meeting",
];

const CATEGORIES: InitiativeCategory[] = [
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
];

function toLocalDateTimeInput(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function CreateInitiativeModal({
  open,
  onClose,
  editing,
  organization,
  availableComplaints,
  defaultComplaintId,
  onSaved,
}: CreateInitiativeModalProps) {
  const { t } = useI18n();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? t("comm.init.editModalTitle") : t("comm.init.createModalTitle")}
      description={t("comm.init.createModalDesc")}
      size="xl"
    >
      {open && (
        <CreateInitiativeForm
          key={`${editing?.id || "new"}-${defaultComplaintId || "none"}-${organization?.id || "noorg"}`}
          onClose={onClose}
          editing={editing}
          organization={organization}
          availableComplaints={availableComplaints}
          defaultComplaintId={defaultComplaintId}
          onSaved={onSaved}
        />
      )}
    </Modal>
  );
}

function CreateInitiativeForm({
  onClose,
  editing,
  organization,
  availableComplaints,
  defaultComplaintId,
  onSaved,
}: Omit<CreateInitiativeModalProps, "open">) {
  const { t } = useI18n();
  const [title, setTitle] = useState(editing?.title || "");
  const [type, setType] = useState<InitiativeType>(editing?.type || "event");
  const [actionType, setActionType] = useState<InitiativeActionType>(editing?.action_type || "cleaning_drive");
  const [category, setCategory] = useState<InitiativeCategory>(editing?.category || "sanitation");
  const [relatedComplaintId, setRelatedComplaintId] = useState(editing?.related_complaint_id || defaultComplaintId || "");
  const [description, setDescription] = useState(editing?.description || "");
  const [organizationName, setOrganizationName] = useState(editing?.organization_name || organization?.name || "");
  const [objective, setObjective] = useState(editing?.objective || "");
  const [location, setLocation] = useState(editing?.location || "");
  const [latitude, setLatitude] = useState<string>(
    editing?.latitude !== null && editing?.latitude !== undefined ? String(editing.latitude) : ""
  );
  const [longitude, setLongitude] = useState<string>(
    editing?.longitude !== null && editing?.longitude !== undefined ? String(editing.longitude) : ""
  );
  const [startsAt, setStartsAt] = useState(editing ? toLocalDateTimeInput(editing.starts_at) : "");
  const [expectedDuration, setExpectedDuration] = useState(editing?.expected_duration || "2 hours");
  const [registrationDeadline, setRegistrationDeadline] = useState(
    editing ? toLocalDateTimeInput(editing.registration_deadline) : ""
  );
  const [volunteerRequirements, setVolunteerRequirements] = useState(editing?.volunteer_requirements || "");
  const [maxVolunteers, setMaxVolunteers] = useState(editing?.max_volunteers ? String(editing.max_volunteers) : "");
  const [contactInfo, setContactInfo] = useState(editing?.contact_info || organization?.contact_email || "");
  const [participationInstructions, setParticipationInstructions] = useState(editing?.participation_instructions || "");
  const [files, setFiles] = useState<File[]>([]);
  const [peacefulPledge, setPeacefulPledge] = useState(true);
  const [savingMode, setSavingMode] = useState<"draft" | "publish" | null>(null);
  const [error, setError] = useState("");

  const handleTypeChange = (nextType: InitiativeType) => {
    setType(nextType);
    setActionType(nextType === "event" ? "cleaning_drive" : "peaceful_march");
  };

  const handleCaptureCoords = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
      },
      () => setError(t("comm.init.geoDenied"))
    );
  };

  const handleSave = async (publish: boolean) => {
    if (type === "campaign" && !peacefulPledge) {
      setError(t("comm.init.pledgeRequired"));
      return;
    }
    if (!startsAt) {
      setError(t("comm.init.startRequired"));
      return;
    }

    setSavingMode(publish ? "publish" : "draft");
    setError("");

    const payload: CreateInitiativePayload = {
      title,
      type,
      action_type: actionType,
      category,
      related_complaint_id: relatedComplaintId || null,
      description,
      organization_name: organizationName || undefined,
      objective,
      location,
      latitude: latitude ? parseFloat(latitude) : null,
      longitude: longitude ? parseFloat(longitude) : null,
      starts_at: new Date(startsAt).toISOString(),
      expected_duration: expectedDuration || undefined,
      registration_deadline: registrationDeadline ? new Date(registrationDeadline).toISOString() : null,
      volunteer_requirements: volunteerRequirements || undefined,
      max_volunteers: maxVolunteers ? parseInt(maxVolunteers, 10) : null,
      contact_info: contactInfo || undefined,
      participation_instructions: participationInstructions || undefined,
      publish,
    };

    try {
      let saved = editing
        ? await initiativeService.update(editing.id, payload)
        : await initiativeService.create(payload);

      if (files.length > 0) {
        const uploaded = await initiativeService.uploadMedia(saved.id, files);
        saved = uploaded.initiative;
      }

      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("comm.init.saveError"));
    } finally {
      setSavingMode(null);
    }
  };

  const actionOptions = type === "event" ? EVENT_ACTIONS : CAMPAIGN_ACTIONS;

  return (
      <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        {error && (
          <div role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-sm text-danger">
            {error}
          </div>
        )}

        {/* Initiative Type Selector */}
        <div>
          <label className="block text-sm font-medium text-text-secondary mb-2">
            {t("comm.init.form.typeLabel")}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleTypeChange("event")}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                type === "event"
                  ? "bg-accent/10 border-accent text-text-primary"
                  : "bg-bg-surface border-border text-text-secondary hover:border-border-hover"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Sparkles size={16} className="text-accent" />
                {t("comm.init.type.event")}
              </div>
              <p className="text-xs text-text-muted mt-1">{t("comm.init.typeDesc.event")}</p>
            </button>

            <button
              type="button"
              onClick={() => handleTypeChange("campaign")}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                type === "campaign"
                  ? "bg-amber-500/10 border-amber-500 text-text-primary"
                  : "bg-bg-surface border-border text-text-secondary hover:border-border-hover"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Megaphone size={16} className="text-amber-500" />
                {t("comm.init.type.campaign")}
              </div>
              <p className="text-xs text-text-muted mt-1">{t("comm.init.typeDesc.campaign")}</p>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label={t("comm.init.form.title")}
            placeholder={t("comm.init.form.titlePh")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            inputSize="md"
            required
          />
          <Input
            label={t("comm.init.form.orgName")}
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            inputSize="md"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1.5">
              {t("comm.init.form.actionType")}
            </label>
            <select
              value={actionType}
              onChange={(e) => setActionType(e.target.value as InitiativeActionType)}
              className="w-full h-10 rounded-xl bg-bg-surface border border-border px-3 text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              {actionOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {t(`comm.init.action.${opt}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1.5">
              {t("comm.init.form.category")}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as InitiativeCategory)}
              className="w-full h-10 rounded-xl bg-bg-surface border border-border px-3 text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {t(`comm.init.cat.${cat}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-1.5">
              {t("comm.init.form.linkedComplaint")}
            </label>
            <select
              value={relatedComplaintId}
              onChange={(e) => setRelatedComplaintId(e.target.value)}
              className="w-full h-10 rounded-xl bg-bg-surface border border-border px-3 text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="">{t("comm.init.form.noLinkedComplaint")}</option>
              {availableComplaints
                .filter((c) => Boolean(c._apiId))
                .map((c) => (
                  <option key={c._apiId} value={c._apiId}>
                    {c.id} — {(c.summary || c.rawText).slice(0, 48)}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <Input
          label={t("comm.init.form.objective")}
          placeholder={t("comm.init.form.objectivePh")}
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
          inputSize="md"
          required
        />

        <Textarea
          label={t("comm.init.form.description")}
          placeholder={t("comm.init.form.descriptionPh")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="min-h-[100px]"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="sm:col-span-2">
            <Input
              label={t("comm.init.form.location")}
              placeholder={t("comm.init.form.locationPh")}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              icon={<MapPin size={15} />}
              inputSize="md"
              required
            />
          </div>
          <Button type="button" variant="outline" size="md" onClick={handleCaptureCoords}>
            {t("comm.init.form.useCoords")}
          </Button>
        </div>

        {latitude && longitude && (
          <p className="text-xs text-text-muted">
            GPS: {latitude}, {longitude}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            label={t("comm.init.form.startsAt")}
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            inputSize="md"
            required
          />
          <Input
            label={t("comm.init.form.duration")}
            placeholder="e.g. 3 hours"
            value={expectedDuration}
            onChange={(e) => setExpectedDuration(e.target.value)}
            inputSize="md"
          />
          <Input
            label={t("comm.init.form.deadline")}
            type="datetime-local"
            value={registrationDeadline}
            onChange={(e) => setRegistrationDeadline(e.target.value)}
            inputSize="md"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            label={t("comm.init.form.requirements")}
            placeholder={t("comm.init.form.requirementsPh")}
            value={volunteerRequirements}
            onChange={(e) => setVolunteerRequirements(e.target.value)}
            inputSize="md"
          />
          <Input
            label={t("comm.init.form.maxVolunteers")}
            type="number"
            min="1"
            value={maxVolunteers}
            onChange={(e) => setMaxVolunteers(e.target.value)}
            inputSize="md"
          />
          <Input
            label={t("comm.init.form.contactInfo")}
            value={contactInfo}
            onChange={(e) => setContactInfo(e.target.value)}
            inputSize="md"
          />
        </div>

        <Textarea
          label={t("comm.init.form.instructions")}
          placeholder={t("comm.init.form.instructionsPh")}
          value={participationInstructions}
          onChange={(e) => setParticipationInstructions(e.target.value)}
          className="min-h-[84px]"
        />

        <div>
          <label className="block text-sm font-medium text-text-secondary mb-1.5">
            {t("comm.init.form.mediaLabel")}
          </label>
          <label className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-border hover:border-accent bg-bg-surface cursor-pointer transition-colors">
            <UploadCloud size={18} className="text-accent shrink-0" />
            <span className="text-xs text-text-secondary">
              {files.length > 0
                ? t("comm.init.form.filesSelected", { count: files.length })
                : t("comm.init.form.mediaHint")}
            </span>
            <input
              type="file"
              multiple
              accept=".png,.jpg,.jpeg,.webp,.pdf"
              className="hidden"
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
            />
          </label>
        </div>

        {type === "campaign" && (
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs text-text-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={peacefulPledge}
              onChange={(e) => setPeacefulPledge(e.target.checked)}
              className="mt-0.5 rounded border-border"
            />
            <span>
              <strong className="text-text-primary inline-flex items-center gap-1">
                <Shield size={13} className="text-amber-500" />
                {t("comm.init.peacefulPledgeTitle")}:
              </strong>{" "}
              {t("comm.init.peacefulPledgeDesc")}
            </span>
          </label>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={savingMode === "draft"}
            disabled={savingMode !== null}
            onClick={() => {
              void handleSave(false);
            }}
          >
            {t("comm.init.saveDraftBtn")}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={savingMode === "publish"}
            disabled={savingMode !== null}
            onClick={() => {
              void handleSave(true);
            }}
          >
            {t("comm.init.publishBtn")}
          </Button>
        </div>
      </div>
  );
}
