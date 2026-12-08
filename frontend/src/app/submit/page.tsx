"use client";

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mic,
  MicOff,
  Type,
  ImagePlus,
  X,
  EyeOff,
  User,
  Users,
  ArrowRight,
  ArrowLeft,
  Send,
  AlertCircle,
  Droplets,
  Construction,
  Trash2,
  ShieldAlert,
  Scale,
  Wheat,
  Siren,
  HeartCrack,
  MessageCircleQuestion,
  Volume2,
  Bot,
  MapPin,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Input";
import { AIVoiceAssistant } from "@/components/voice/AIVoiceAssistant";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useTextToSpeech } from "@/hooks/useTextToSpeech";
import { cn } from "@/lib/utils";
import { CATEGORIES } from "@/lib/constants";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useAuth } from "@/lib/auth/AuthContext";
import { complaintService } from "@/services/complaintService";
import { mapFrontendComplaintToApi } from "@/lib/apiTransformers";
import type { ComplaintCategory, ReportingMode, ProxyReporter } from "@/lib/types";

/* ============================================
   ICON MAP
   ============================================ */

const ICON_MAP: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  Droplets, Construction, Trash2, ShieldAlert, Scale, Wheat, Siren, HeartCrack, MessageCircleQuestion,
};

/* ============================================
   SUBMISSION PAGE — API Connected
   ============================================ */

type Step = "input" | "category" | "details" | "funding" | "review";

export default function SubmitPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();

  /* State */
  const [step, setStep] = useState<Step>("input");
  const [inputMode, setInputMode] = useState<"voice" | "text" | "ai_voice">("voice");
  const [complaintText, setComplaintText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<ComplaintCategory | null>(null);
  const [reportingMode, setReportingMode] = useState<ReportingMode>("self");
  const [proxyDetails, setProxyDetails] = useState<ProxyReporter>({
    name: "",
    relationship: "",
    organization: "",
    contact: "",
  });
  const [locationData, setLocationData] = useState("");
  const [locBusy, setLocBusy] = useState(false);
  const [locNotice, setLocNotice] = useState("");

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const { t, bcp47, language } = useI18n();

  /* Pre-fill from URL */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const textParam = params.get('text');
    if (!textParam) return;
    const timer = setTimeout(() => {
      setComplaintText(textParam);
      setInputMode('text');
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  /* Speech recognition */
  const speech = useSpeechRecognition(bcp47);
  
  /* Text to Speech */
  const tts = useTextToSpeech(bcp47);

  /* Combined transcript text */
  const fullText = speech.transcript + speech.interimTranscript;

  /* Ensure spoken voice input matches selected language */
  const normalizeSpokenText = useCallback(async (raw: string): Promise<string> => {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    const needsEn = language === "en" && /[^\x00-\x7F]/.test(trimmed);
    const needsNonEn = language !== "en" && /[A-Za-z]{2,}/.test(trimmed);
    if (!needsEn && !needsNonEn) return trimmed;
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed, to: language }),
      });
      if (!res.ok) return trimmed;
      const data = (await res.json()) as { translation?: string };
      return (data.translation || trimmed).trim();
    } catch {
      return trimmed;
    }
  }, [language]);

  /* Sync speech to complaint text */
  const handleToggleRecording = useCallback(() => {
    if (speech.isListening) {
      speech.stopListening();
      const captured = (speech.transcript + speech.interimTranscript).trim();
      if (captured) {
        void normalizeSpokenText(captured).then((translated) => {
          setComplaintText((prev) => (prev ? `${prev.trim()} ${translated}` : translated));
        });
      }
    } else {
      speech.resetTranscript();
      speech.startListening();
    }
  }, [speech, normalizeSpokenText]);

  const handleSwitchToText = () => {
    if (speech.isListening) speech.stopListening();
    const pending = fullText.trim();
    if (pending) {
      void normalizeSpokenText(pending).then((translated) => {
        setComplaintText((prev) => prev || translated);
      });
    }
    setInputMode("text");
  };

  /* Navigation */
  const canProceedToCategory = complaintText.trim().length > 10 || fullText.trim().length > 10;
  const canProceedToDetails = !!selectedCategory;
  const canSubmit = canProceedToCategory && canProceedToDetails;

  const goNext = async () => {
    if (step === "input") {
      if (inputMode === "voice") {
        const sourceText = (fullText || complaintText).trim();
        if (sourceText) {
          const translated = await normalizeSpokenText(sourceText);
          setComplaintText(translated);
        }
      }
      setStep("category");
    } else if (step === "category") setStep("details");
    else if (step === "details") setStep("review");
  };

  const goBack = () => {
    if (step === "category") setStep("input");
    else if (step === "details") setStep("category");
    else if (step === "review") setStep("details");
  };

  /* Submit — API Connected */
  const handleSubmit = async () => {
    setIsSubmitting(true);
    setSubmitError("");

    try {
      const rawText = complaintText.trim();
      const category = selectedCategory || "other";

      // Build API payload
      const payload = mapFrontendComplaintToApi({
        rawText,
        category,
        reportingMode,
        location: locationData,
        proxyReporter: reportingMode === "proxy" ? proxyDetails : undefined,
      });

      let result: { id?: string; complaint_code?: string; pin_code?: string } | undefined;
      if (isAuthenticated && reportingMode !== "anonymous") {
        // Authenticated submission
        result = await complaintService.create(payload);
      } else {
        // Anonymous/unauthenticated submission — use public endpoint
        const { default: api } = await import("@/services/api");
        const res = await api.post("/complaints/submit-anonymous", payload);
        // api interceptor unwraps to response.data, which is { success, data, message }
        const body = res as unknown as { data?: typeof result; success?: boolean };
        result = body?.data ?? (body as typeof result);
      }

      // Upload media files if any (only available for authenticated submissions)
      if (isAuthenticated && reportingMode !== "anonymous" && selectedFiles.length > 0 && result?.id) {
        try {
          await complaintService.uploadProof(result.id, selectedFiles);
        } catch {
          // Non-critical — complaint is already created
          console.warn("Media upload failed, complaint was still submitted");
        }
      }

      // Navigate to processing page with complaint code
      const complaintCode = result?.complaint_code || result?.id || "";
      router.push(`/processing?id=${complaintCode}&pin=${result?.pin_code || ""}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : t("submit.error.failed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  /* Steps indicator */
  const steps: { key: Step; label: string }[] = [
    { key: "input", label: t("submit.step.speak") },
    { key: "category", label: t("submit.step.category") },
    { key: "details", label: t("submit.step.details") },
    { key: "review", label: t("submit.step.submit") },
  ];

  const currentStepIndex = steps.findIndex((s) => s.key === step);

  const getStepInstructions = () => {
    switch (step) {
      case "input":
        return t("submit.instr.input");
      case "category":
        return t("submit.instr.category");
      case "details":
        return t("submit.instr.details");
      case "review":
        return t("submit.instr.review");
      default:
        return "";
    }
  };

  const handleReadAloud = () => {
    if (tts.isSpeaking) {
      tts.stop();
    } else {
      tts.speak(getStepInstructions());
    }
  };

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8 relative"
        >
          {tts.isSupported && (
            <div className="absolute right-0 top-0">
              <Button
                variant={tts.isSpeaking ? "primary" : "secondary"}
                size="lg"
                icon={<Volume2 size={24} className={tts.isSpeaking ? "animate-pulse" : ""} />}
                onClick={handleReadAloud}
                className="rounded-full shadow-md"
              >
                {tts.isSpeaking ? t("submit.stop") : t("submit.read")}
              </Button>
            </div>
          )}
          <h1 className="font-display text-2xl sm:text-3xl font-bold mb-2">
            {t("submit.title")}
          </h1>
          <p className="text-text-secondary">
            {t("submit.subtitle")}
          </p>
        </motion.div>

        {/* Step indicator */}
        <div className="flex items-center justify-center gap-2 mb-10">
          {steps.map((s, i) => (
            <div key={s.key} className="flex items-center gap-2">
              <div
                className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all",
                  i <= currentStepIndex
                    ? "bg-accent text-text-inverse"
                    : "bg-bg-elevated text-text-muted"
                )}
              >
                {i + 1}
              </div>
              <span
                className={cn(
                  "text-sm hidden sm:inline",
                  i <= currentStepIndex ? "text-text-primary" : "text-text-muted"
                )}
              >
                {s.label}
              </span>
              {i < steps.length - 1 && (
                <div
                  className={cn(
                    "w-8 h-0.5",
                    i < currentStepIndex ? "bg-accent" : "bg-border"
                  )}
                />
              )}
            </div>
          ))}
        </div>

        {/* Step content */}
        <AnimatePresence mode="wait">
          {/* ===== STEP 1: INPUT ===== */}
          {step === "input" && (
            <motion.div
              key="input"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
            >
              {/* Input mode toggle */}
              <div className="flex items-center justify-center gap-2 mb-8">
                <Button
                  variant={inputMode === "ai_voice" ? "primary" : "secondary"}
                  size="md"
                  icon={<Bot size={18} />}
                  onClick={() => setInputMode("ai_voice")}
                  className={inputMode === "ai_voice" ? "shadow-lg shadow-accent/20" : ""}
                >
                  {t("submit.input.ai")}
                </Button>
                <Button
                  variant={inputMode === "voice" ? "primary" : "secondary"}
                  size="md"
                  icon={<Mic size={18} />}
                  onClick={() => setInputMode("voice")}
                >
                  {t("submit.input.voice")}
                </Button>
                <Button
                  variant={inputMode === "text" ? "primary" : "secondary"}
                  size="md"
                  icon={<Type size={18} />}
                  onClick={handleSwitchToText}
                >
                  {t("submit.input.text")}
                </Button>
              </div>

              {inputMode === "ai_voice" ? (
                <AIVoiceAssistant
                  onComplete={(result) => {
                    const r = result as unknown as Record<string, unknown>;
                    // LLMs sometimes capitalize JSON keys, so we check both
                    const text = String(
                      r.translated_text || r.Translated_Text ||
                      r.summary || r.Summary ||
                      r.original_text || r.Original_Text ||
                      "Issue reported via Voice Assistant."
                    );
                    setComplaintText(text);
                    
                    const loc = String(r.location || r.Location || "").trim();
                    if (loc) setLocationData(loc);

                    const cat = String(r.category || r.Category || "other").toLowerCase();
                    if (["water","roads","sanitation","harassment","corruption","ration","safety","abuse","other"].includes(cat)) {
                      setSelectedCategory(cat as ComplaintCategory);
                    } else {
                      setSelectedCategory("other");
                    }
                    setStep("category");
                  }}
                  onCancel={() => setInputMode("voice")}
                />
              ) : inputMode === "voice" ? (
                <Card variant="glass" padding="lg" className="text-center">
                  {/* Mic button */}
                  <div className="flex justify-center mb-6">
                    <button
                      onClick={handleToggleRecording}
                      className={cn(
                        "w-28 h-28 rounded-full flex items-center justify-center transition-all duration-300 cursor-pointer",
                        speech.isListening
                          ? "bg-danger animate-mic-pulse"
                          : "bg-accent/10 border-2 border-accent/30 hover:bg-accent/15"
                      )}
                    >
                      {speech.isListening ? (
                        <MicOff size={40} className="text-white" />
                      ) : (
                        <Mic size={40} className="text-accent" />
                      )}
                    </button>
                  </div>

                  <p className="text-xl font-bold mb-2 text-text-primary">
                    {speech.isListening ? t("submit.voice.listening") : t("submit.voice.tapMic")}
                  </p>
                  <p className="text-base text-text-secondary mb-4 font-medium">
                    {t("submit.voice.hint")}
                  </p>

                  {/* Transcript preview */}
                  {(speech.transcript || speech.interimTranscript) && (
                    <div className="mt-4 p-4 rounded-xl bg-bg-primary border border-border text-left">
                      <p className="text-sm text-text-secondary mb-1 font-medium">{t("submit.voice.transcript")}</p>
                      <p className="text-text-primary leading-relaxed">
                        {speech.transcript}
                        <span className="text-text-muted">{speech.interimTranscript}</span>
                      </p>
                    </div>
                  )}

                  {speech.error && (
                    <div className="mt-4 flex items-center gap-2 text-danger text-sm">
                      <AlertCircle size={16} />
                      {speech.error}
                    </div>
                  )}
                </Card>
              ) : (
                <Card variant="glass" padding="lg">
                  <Textarea
                    label={t("submit.input.placeholder")}
                    placeholder={t("submit.input.textareaPlaceholder")}
                    value={complaintText}
                    onChange={(e) => setComplaintText(e.target.value)}
                    className="min-h-[200px]"
                    hint={t("submit.input.chars", { count: complaintText.length })}
                  />
                </Card>
              )}

              {/* Media upload */}
              <div className="relative mt-4">
                <Card variant="outline" padding="md" className="hover:border-accent transition-colors cursor-pointer">
                  <input 
                    type="file" 
                    multiple 
                    accept="image/*,video/*" 
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    onChange={(e) => {
                      if (e.target.files) {
                        setSelectedFiles(Array.from(e.target.files));
                      }
                    }}
                  />
                  <div className="flex items-center justify-between relative z-0">
                    <div className="flex items-center gap-3 text-text-secondary">
                      <ImagePlus size={20} className={selectedFiles.length > 0 ? "text-accent" : ""} />
                      <div>
                        <p className={`text-sm font-medium ${selectedFiles.length > 0 ? "text-accent" : ""}`}>
                          {selectedFiles.length > 0 ? t("submit.upload.selected", { count: selectedFiles.length }) : t("submit.upload.title")}
                        </p>
                        <p className="text-xs text-text-muted truncate max-w-[200px] sm:max-w-[300px]">
                          {selectedFiles.length > 0 ? selectedFiles.map(f => f.name).join(", ") : t("submit.upload.subtitle")}
                        </p>
                      </div>
                    </div>
                    {selectedFiles.length > 0 && (
                      <button 
                        className="p-1 rounded-md hover:bg-bg-elevated text-text-muted hover:text-danger relative z-20"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedFiles([]);
                        }}
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>
                </Card>
              </div>

              {/* Next button */}
              <div className="flex justify-end mt-8">
                <Button 
                  size="xl" 
                  onClick={goNext} 
                  disabled={!canProceedToCategory}
                  icon={<ArrowRight size={24} />}
                  className="w-full sm:w-auto shadow-lg"
                >
                  {t("submit.btn.next")}
                </Button>
              </div>
            </motion.div>
          )}

          {/* ===== STEP 2: CATEGORY ===== */}
          {step === "category" && (
            <motion.div
              key="category"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="text-lg font-semibold mb-4 text-center">{t("submit.category.title")}</h2>
              <div className="grid grid-cols-3 gap-3">
                {CATEGORIES.map((cat) => {
                  const IconComponent = ICON_MAP[cat.icon];
                  const isSelected = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(cat.id)}
                      className={cn(
                        "flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all duration-200 cursor-pointer",
                        isSelected
                          ? "border-accent bg-accent/10"
                          : "border-border bg-bg-surface hover:border-border-hover hover:bg-bg-elevated"
                      )}
                    >
                      {IconComponent && (
                        <IconComponent
                          size={28}
                          className={isSelected ? "text-accent" : cat.color}
                        />
                      )}
                      <span className={cn(
                        "text-sm font-medium",
                        isSelected ? "text-accent" : "text-text-primary"
                      )}>
                        {t(`cat.${cat.id}`)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 flex justify-between">
                <Button variant="ghost" size="lg" onClick={goBack} icon={<ArrowLeft size={18} />}>
                  {t("submit.btn.back")}
                </Button>
                <Button
                  size="lg"
                  disabled={!canProceedToDetails}
                  onClick={goNext}
                  iconRight={<ArrowRight size={18} />}
                >
                  {t("submit.btn.continue")}
                </Button>
              </div>
            </motion.div>
          )}

          {/* ===== STEP 3: DETAILS ===== */}
          {step === "details" && (
            <motion.div
              key="details"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="text-lg font-semibold mb-6 text-center">{t("submit.details.title")}</h2>

              <div className="grid grid-cols-3 gap-3 mb-8">
                {[
                  { mode: "self" as ReportingMode, icon: User, label: t("submit.details.self"), desc: t("submit.details.selfDesc") },
                  { mode: "anonymous" as ReportingMode, icon: EyeOff, label: t("submit.details.anon"), desc: t("submit.details.anonDesc") },
                  { mode: "proxy" as ReportingMode, icon: Users, label: t("submit.details.proxy"), desc: t("submit.details.proxyDesc") },
                ].map((opt) => (
                  <button
                    key={opt.mode}
                    onClick={() => setReportingMode(opt.mode)}
                    className={cn(
                      "flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all duration-200 cursor-pointer",
                      reportingMode === opt.mode
                        ? "border-accent bg-accent/10"
                        : "border-border bg-bg-surface hover:border-border-hover"
                    )}
                  >
                    <opt.icon size={24} className={reportingMode === opt.mode ? "text-accent" : "text-text-secondary"} />
                    <span className="text-sm font-medium">{opt.label}</span>
                    <span className="text-xs text-text-muted">{opt.desc}</span>
                  </button>
                ))}
              </div>

              {reportingMode === "anonymous" && (
                <Card variant="outline" padding="md" className="mb-6">
                  <div className="flex items-center gap-2 text-accent">
                    <EyeOff size={18} />
                    <p className="text-sm font-medium">{t("submit.details.anonTitle")}</p>
                  </div>
                  <p className="text-xs text-text-muted mt-1">
                    {t("submit.details.anonInfo")}
                  </p>
                </Card>
              )}

              {reportingMode === "proxy" && (
                <Card variant="outline" padding="md" className="mb-6 space-y-3">
                  <p className="text-sm font-medium text-text-primary mb-2">{t("submit.details.proxyTitle")}</p>
                  <Input
                    inputSize="lg"
                    label={t("submit.details.proxyName")}
                    placeholder={t("submit.details.proxyNamePh")}
                    value={proxyDetails.name}
                    onChange={(e) => setProxyDetails({ ...proxyDetails, name: e.target.value })}
                  />
                  <Input
                    inputSize="lg"
                    label={t("submit.details.proxyRel")}
                    placeholder={t("submit.details.proxyRelPh")}
                    value={proxyDetails.relationship}
                    onChange={(e) => setProxyDetails({ ...proxyDetails, relationship: e.target.value })}
                  />
                  <Input
                    inputSize="lg"
                    label={t("submit.details.proxyOrg")}
                    placeholder={t("submit.details.proxyOrgPh")}
                    value={proxyDetails.organization || ""}
                    onChange={(e) => setProxyDetails({ ...proxyDetails, organization: e.target.value })}
                  />
                </Card>
              )}

              <Card variant="outline" padding="md" className="mb-6 space-y-3 border-accent/30">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <p className="text-sm font-semibold text-text-primary flex items-center gap-2">
                    <MapPin size={18} className="text-accent" />
                    <span>Where did the issue happen? <span className="text-danger">*</span></span>
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={locBusy}
                      icon={<MapPin size={13} />}
                      onClick={() => {
                        setLocNotice("");
                        if (!navigator.geolocation) {
                          setLocNotice("GPS is unavailable in this browser. Please type the area or landmark.");
                          return;
                        }
                        setLocBusy(true);
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            setLocationData(
                              `GPS: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
                            );
                            setLocBusy(false);
                          },
                          () => {
                            setLocNotice("Location permission denied. Please enter the street, ward, or landmark manually.");
                            setLocBusy(false);
                          }
                        );
                      }}
                    >
                      Use GPS
                    </Button>
                    {reportingMode === "anonymous" && (
                      <Badge variant="warning" size="sm">{t("submit.details.privacyBadge")}</Badge>
                    )}
                  </div>
                </div>
                <p className="text-xs text-text-secondary">
                  {reportingMode === "anonymous"
                    ? `${t("submit.details.locationAnonHint")} Reports without a valid location are rejected by AI as spam.`
                    : `${t("submit.details.locationHint")} Reports without a valid location are rejected by AI as spam.`}
                </p>
                <Input
                  inputSize="lg"
                  placeholder={t("submit.details.locationPh")}
                  value={locationData}
                  onChange={(e) => {
                    setLocationData(e.target.value);
                    if (locNotice) setLocNotice("");
                  }}
                  icon={<Search size={16} />}
                  required
                />
                {locNotice && (
                  <p className="text-xs text-warning">{locNotice}</p>
                )}
                {locationData.trim().length < 3 && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning">
                    <AlertCircle size={14} className="shrink-0 mt-0.5" />
                    <span>
                      Please provide the exact street, area, ward, or landmark where the issue occurred — without a location, AI will reject the report as spam.
                    </span>
                  </div>
                )}
              </Card>

              <div className="mt-8 flex justify-between">
                <Button variant="ghost" size="lg" onClick={goBack} icon={<ArrowLeft size={18} />}>
                  {t("submit.btn.back")}
                </Button>
                <Button size="lg" onClick={goNext} iconRight={<ArrowRight size={18} />}>
                  {t("submit.btn.continue")}
                </Button>
              </div>
            </motion.div>
          )}



          {/* ===== STEP 4: REVIEW & SUBMIT ===== */}
          {step === "review" && (
            <motion.div
              key="review"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="text-lg font-semibold mb-6 text-center">{t("submit.review.title")}</h2>

              <Card variant="glass" padding="lg" className="space-y-4">
                <div>
                  <p className="text-xs text-text-muted uppercase tracking-wide">{t("submit.review.complaint")}</p>
                  <p className="text-text-primary mt-1 leading-relaxed">{complaintText}</p>
                </div>

                <div className="flex items-center gap-4">
                  <div>
                    <p className="text-xs text-text-muted uppercase tracking-wide">{t("submit.review.category")}</p>
                    <Badge variant="accent" size="md" className="mt-1">
                      {selectedCategory ? t(`cat.${selectedCategory}`) : t("cat.other")}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-xs text-text-muted uppercase tracking-wide">{t("submit.review.reportingAs")}</p>
                    <Badge
                      variant={reportingMode === "anonymous" ? "warning" : "default"}
                      size="md"
                      className="mt-1"
                    >
                      {reportingMode === "anonymous"
                        ? t("submit.review.anonBadge")
                        : reportingMode === "proxy"
                          ? t("submit.review.proxyBadge", { name: proxyDetails.name })
                          : t("submit.details.self")}
                    </Badge>
                  </div>
                </div>

                {reportingMode === "proxy" && proxyDetails.organization && (
                  <div>
                    <p className="text-xs text-text-muted">{t("submit.review.org", { org: proxyDetails.organization })}</p>
                  </div>
                )}

                <div className="pt-2 border-t border-border/50 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-text-muted uppercase tracking-wide flex items-center gap-1">
                      <MapPin size={12} /> {t("submit.details.locationTitle")}
                    </p>
                    {locationData.trim().length >= 3 ? (
                      <p className="text-sm font-medium text-text-primary mt-0.5">{locationData.trim()}</p>
                    ) : (
                      <p className="text-xs text-danger font-medium mt-0.5">
                        Not provided — AI will reject this report as spam without a valid location.
                      </p>
                    )}
                  </div>
                  {locationData.trim().length < 3 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setStep("details")}
                    >
                      Add Location
                    </Button>
                  )}
                </div>

              </Card>

              {!isAuthenticated && reportingMode !== "anonymous" && (
                <div className="mt-4 p-4 rounded-xl border border-warning/30 bg-warning/5">
                  <div className="flex items-start gap-2">
                    <AlertCircle size={16} className="text-warning mt-0.5 shrink-0" />
                    <p className="text-sm text-text-secondary">
                      {t("submit.review.notLoggedIn")}{" "}
                      <a href="/login" className="text-accent font-medium hover:underline">{t("submit.review.loginLink")}</a> {t("submit.review.loginSuffix")}
                    </p>
                  </div>
                </div>
              )}

              {submitError && (
                <div className="mt-4 p-3 rounded-xl bg-danger/10 border border-danger/20 flex items-center gap-2">
                  <AlertCircle size={16} className="text-danger shrink-0" />
                  <p className="text-sm text-danger">{submitError}</p>
                </div>
              )}

              <div className="mt-6 p-4 rounded-xl border border-accent/20 bg-accent/5">
                <div className="flex items-start gap-2">
                  <ShieldAlert size={18} className="text-accent mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-accent">{t("submit.review.afterTitle")}</p>
                    <p className="text-xs text-text-secondary mt-1">
                      {t("submit.review.afterDesc")}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex justify-between">
                <Button variant="ghost" size="lg" onClick={goBack} icon={<ArrowLeft size={18} />}>
                  {t("submit.btn.back")}
                </Button>
                <Button
                  size="lg"
                  loading={isSubmitting}
                  disabled={!canSubmit}
                  onClick={handleSubmit}
                  icon={<Send size={18} />}
                >
                  {t("submit.btn.submit")}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
