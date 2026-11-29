"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RotateCcw,
  Scan,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAuth } from "@/lib/auth/AuthContext";
import { ApiError } from "@/services/api";
import { authService, type FaceChallenge } from "@/services/authService";
import { useI18n } from "@/lib/i18n/I18nContext";

function clearPendingLogin() {
  sessionStorage.removeItem("vishwas_temp_token");
  sessionStorage.removeItem("vishwas_face_enroll");
}

export function AdminFaceCapture({ purpose }: { purpose: "enroll" | "verify" | "replace" }) {
  const { t } = useI18n();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const prompts = {
    center: t("face.prompt.center"),
    left: t("face.prompt.left"),
    right: t("face.prompt.right"),
  };

  const directionBadges = {
    center: t("face.dir.center"),
    left: t("face.dir.left"),
    right: t("face.dir.right"),
  };

  const captureButtonLabels = {
    center: t("face.btn.center"),
    left: t("face.btn.left"),
    right: t("face.btn.right"),
  };

  const enrolling = purpose !== "verify";
  const replacing = purpose === "replace";
  const router = useRouter();
  const { adminLoginStep2, logout } = useAuth();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const meterCanvas = useRef<HTMLCanvasElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const redirect = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(false);

  const [challenge, setChallenge] = useState<FaceChallenge | null>(null);
  const [codeVerified, setCodeVerified] = useState(!enrolling);
  const [consent, setConsent] = useState(false);
  const [enrollmentCode, setEnrollmentCode] = useState("");
  const [showEnrollmentCode, setShowEnrollmentCode] = useState(false);
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [showRecoveryCode, setShowRecoveryCode] = useState(false);
  const [sendingRecoveryCode, setSendingRecoveryCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [lightingHint, setLightingHint] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const validEnrollmentCode = !enrolling || /^\d{10}$/.test(enrollmentCode);
  const totalSteps = challenge?.totalSteps ?? (enrolling ? 3 : 1);
  const completedSteps = challenge
    ? challenge.completed
      ? totalSteps
      : (challenge.step ?? (challenge.direction === "center" ? 0 : 1))
    : 0;

  const stopCamera = useCallback(() => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  const pendingToken = useCallback(() => {
    const token = sessionStorage.getItem("vishwas_temp_token");
    if (!token) throw new ApiError(tRef.current("face.expired"), 401);
    return token;
  }, []);

  const showError = useCallback((cause: unknown) => {
    const message = cause instanceof Error ? cause.message : tRef.current("face.failedDefault");
    setError(message);
    if (cause instanceof ApiError && cause.status === 401) {
      clearPendingLogin();
      stopCamera();
      setCameraReady(false);
      setChallenge(null);
    }
  }, [stopCamera]);

  const beginChallenge = useCallback(async (consentFlag = consent, codeOverride?: string) => {
    const codeToCheck = enrolling ? (codeOverride ?? enrollmentCode) : undefined;
    const current = await authService.beginFaceChallenge(pendingToken(), purpose, consentFlag, codeToCheck);
    if (!mounted.current) return;
    setChallenge(current);
    setError("");
    setNotice(
      enrolling
        ? tRef.current("face.readyEnroll")
        : tRef.current("face.readyVerify")
    );
  }, [consent, enrolling, enrollmentCode, pendingToken, purpose]);

  const startCamera = useCallback(async (consentOverride?: boolean) => {
    const effectiveConsent = consentOverride ?? consent;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      pendingToken();
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(tRef.current("face.cameraUnavailable"));
      }
      let opened: MediaStream;
      try {
        opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "NotFoundError") {
          throw new Error(tRef.current("face.noCamera"));
        }
        throw new Error(tRef.current("face.cameraFailed"));
      }
      if (!mounted.current || !video.current) {
        opened.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = opened;
      video.current.srcObject = opened;
      await video.current.play();
      if (!mounted.current) return;
      setCameraReady(true);
      if (!enrolling || (effectiveConsent && validEnrollmentCode)) {
        await beginChallenge(effectiveConsent);
      }
    } catch (cause) {
      stopCamera();
      setCameraReady(false);
      setChallenge(null);
      showError(cause);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [beginChallenge, consent, enrolling, pendingToken, showError, stopCamera, validEnrollmentCode]);

  useEffect(() => {
    mounted.current = true;
    const token = sessionStorage.getItem("vishwas_temp_token");
    if (!token) {
      router.replace("/login");
      return () => {
        mounted.current = false;
      };
    }

    return () => {
      mounted.current = false;
      stopCamera();
      if (redirect.current) clearTimeout(redirect.current);
    };
  }, [router, stopCamera]);

  // Local-only brightness pre-check so the user gets lighting feedback before clicking Capture.
  useEffect(() => {
    if (!cameraReady || success) return;
    if (!meterCanvas.current) {
      meterCanvas.current = document.createElement("canvas");
      meterCanvas.current.width = 48;
      meterCanvas.current.height = 36;
    }
    const timer = setInterval(() => {
      const frame = video.current;
      const meter = meterCanvas.current;
      if (!frame?.videoWidth || !meter) return;
      const ctx = meter.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(frame, 0, 0, meter.width, meter.height);
      const { data } = ctx.getImageData(12, 6, 24, 24);
      let luma = 0;
      const pixels = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        luma += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const avg = luma / pixels;
      if (avg < 38) setLightingHint("DARK");
      else if (avg > 235) setLightingHint("GLARE");
      else setLightingHint("");
    }, 600);
    return () => clearInterval(timer);
  }, [cameraReady, success]);

  async function verifyCodeStep(event: React.FormEvent) {
    event.preventDefault();
    if (!enrolling || !validEnrollmentCode || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const token = pendingToken();
      await authService.verifyAdminFaceCode(token, replacing ? "replace" : "enroll", enrollmentCode);
      if (!mounted.current) return;
      setCodeVerified(true);
      setNotice(t("face.codeVerifiedNotice"));
    } catch (cause) {
      showError(cause);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function startChallenge() {
    if (!cameraReady || !validEnrollmentCode) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await beginChallenge(consent);
    } catch (cause) {
      showError(cause);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  function captureImage() {
    const frame = video.current;
    const surface = canvas.current;
    if (!frame?.videoWidth || !frame.videoHeight || !surface) {
      throw new Error(t("face.waitPreview"));
    }
    const scale = Math.min(1, 640 / Math.max(frame.videoWidth, frame.videoHeight));
    surface.width = Math.round(frame.videoWidth * scale);
    surface.height = Math.round(frame.videoHeight * scale);
    const context = surface.getContext("2d");
    if (!context) throw new Error(t("face.captureFailed"));
    context.drawImage(frame, 0, 0, surface.width, surface.height);
    const image = surface.toDataURL("image/jpeg", 0.82);
    surface.width = 0;
    surface.height = 0;
    return image;
  }

  async function capture() {
    if (!challenge || !validEnrollmentCode || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    let finished = challenge.completed;
    try {
      const token = pendingToken();
      const next = finished
        ? challenge
        : await authService.submitFaceFrame(token, challenge.challengeId, captureImage());
      if (!mounted.current) return;
      finished = next.completed;
      setChallenge(next);
      if (!finished) {
        const stepNum = next.step ?? 1;
        setNotice(
          next.direction
            ? t("face.stepCaptured", {
                step: stepNum,
                total: next.totalSteps ?? 3,
                prompt: prompts[next.direction],
              })
            : t("face.nextPrompt")
        );
        return;
      }
      if (enrolling) {
        const result = await authService.registerAdminFace(token, next.challengeId, consent, enrollmentCode);
        if (replacing) logout();
        sessionStorage.setItem("vishwas_temp_token", result.tempToken);
        sessionStorage.removeItem("vishwas_face_enroll");
        setSuccess(replacing ? t("face.successReplaced") : t("face.successEnrolled"));
        redirect.current = setTimeout(() => router.replace("/admin/verify-face"), 1000);
      } else {
        await adminLoginStep2(token, next.challengeId);
        clearPendingLogin();
        setSuccess(t("face.successVerified"));
        redirect.current = setTimeout(() => router.replace("/admin"), 900);
      }
      stopCamera();
    } catch (cause) {
      if (finished && !enrolling) {
        try {
          await beginChallenge(consent);
        } catch {
          setChallenge(null);
        }
      }
      showError(cause);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  function openRecovery() {
    stopCamera();
    setCameraReady(false);
    setError("");
    setNotice("");
    setUseBackupCode(true);
  }

  async function emailRecoveryCode() {
    setSendingRecoveryCode(true);
    setNotice("");
    setError("");
    try {
      await authService.emailAdminRecoveryCode(pendingToken());
      setNotice(tRef.current("face.emailRecoverySent"));
    } catch (cause) {
      showError(cause);
    } finally {
      setSendingRecoveryCode(false);
    }
  }

  async function loginWithRecovery(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\d{10}$/.test(recoveryCode) || busy || sendingRecoveryCode) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const token = pendingToken();
      await authService.recoverAdmin(token, recoveryCode);
      clearPendingLogin();
      stopCamera();
      window.location.assign("/admin");
    } catch (cause) {
      showError(cause);
    } finally {
      setRecoveryCode("");
      if (mounted.current) setBusy(false);
    }
  }

  const cameraPanel = (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] border border-border/60 shadow-inner">
        <video
          ref={video}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
          style={{ transform: "scaleX(-1)" }}
        />
        <canvas ref={canvas} className="hidden" />
        {!cameraReady && !busy && !success && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-white/80 px-4 text-center">
            <Camera size={36} className="mb-2 text-accent" />
            <p className="text-sm font-medium">
              {enrolling && !consent
                ? t("face.cameraConsentPrompt")
                : t("face.cameraStartPrompt")}
            </p>
          </div>
        )}
        {!busy && !success && cameraReady && (
          <div aria-hidden className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-44 h-56 border-2 border-accent/80 rounded-[50%] shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
          </div>
        )}
        {cameraReady && challenge?.direction && !busy && !success && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-black/80 text-white text-xs font-medium flex items-center gap-2 pointer-events-none whitespace-nowrap">
            {challenge.direction === "left" && <ArrowLeft size={14} className="text-accent" />}
            <span>{t("face.holdSteady", { direction: directionBadges[challenge.direction] })}</span>
            {challenge.direction === "right" && <ArrowRight size={14} className="text-accent" />}
          </div>
        )}
        {busy && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-white">
            <Loader2 size={34} className="animate-spin text-accent" />
            <p className="mt-2 text-sm">{t("face.checking")}</p>
          </div>
        )}
        {success && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-green-500/20 backdrop-blur-sm text-green-100 px-4 text-center">
            <CheckCircle2 size={52} className="text-green-500" />
            <p className="font-bold mt-3">{success}</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="outline"
          size="lg"
          icon={<ArrowLeft size={18} />}
          disabled={busy}
          onClick={() => {
            clearPendingLogin();
            stopCamera();
            router.replace("/login");
          }}
        >
          {t("common.back")}
        </Button>
        {!cameraReady && !success && (
          <Button
            className="flex-1"
            size="lg"
            icon={<Camera size={18} />}
            onClick={() => { void startCamera(); }}
            disabled={busy || (enrolling && !consent)}
          >
            {t("face.startCamera")}
          </Button>
        )}
        {cameraReady && !challenge && !success && (
          <Button
            className="flex-1"
            size="lg"
            icon={<Scan size={18} />}
            onClick={() => { void startChallenge(); }}
            disabled={busy || !validEnrollmentCode}
          >
            {replacing ? t("face.beginReplace") : enrolling ? t("face.beginEnroll") : t("face.startVerify")}
          </Button>
        )}
        {challenge && !success && (
          <>
            {enrolling && (
              <Button
                variant="outline"
                size="lg"
                icon={<RotateCcw size={16} />}
                disabled={busy || !validEnrollmentCode}
                onClick={() => { void startChallenge(); }}
              >
                {t("face.restart")}
              </Button>
            )}
            <Button
              className="flex-1"
              size="lg"
              icon={<Scan size={18} />}
              disabled={busy || !validEnrollmentCode}
              onClick={capture}
            >
              {challenge.completed
                ? t("face.retryReg")
                : !enrolling
                  ? t("face.verifyBtn")
                  : challenge.direction
                    ? captureButtonLabels[challenge.direction]
                    : t("face.captureBtn")}
            </Button>
          </>
        )}
      </div>
    </div>
  );

  const renderedLightingHint = lightingHint === "DARK" ? t("face.lightDark") : lightingHint === "GLARE" ? t("face.lightGlare") : lightingHint;

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-6 px-4 bg-gradient-to-br from-bg-primary via-bg-primary to-bg-elevated">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className={enrolling && codeVerified ? "w-full max-w-4xl" : "w-full max-w-lg"}
      >
        <div className="flex items-center justify-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-xl bg-accent/10 flex items-center justify-center shrink-0">
            {enrolling ? <UserPlus size={22} className="text-accent" /> : <ShieldCheck size={22} className="text-accent" />}
          </div>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-text-primary leading-tight">
              {useBackupCode
                ? t("face.title.recovery")
                : replacing
                  ? t("face.title.replace")
                  : enrolling
                    ? t("face.title.enroll")
                    : t("face.title.verify")}
            </h1>
            <p className="text-text-secondary text-xs sm:text-sm">
              {useBackupCode
                ? t("face.sub.recovery")
                : replacing
                ? codeVerified
                  ? t("face.sub.replace2")
                  : t("face.sub.replace1")
                : enrolling
                  ? codeVerified
                    ? t("face.sub.enroll2")
                    : t("face.sub.enroll1")
                  : t("face.sub.verify2")}
            </p>
          </div>
        </div>

        <Card variant="glass" padding="lg">
          {enrolling && !codeVerified && !useBackupCode ? (
            <form onSubmit={verifyCodeStep} className="space-y-4">
              <Badge variant="accent" size="sm" className="w-full justify-center">
                {replacing ? t("face.codeReqReplace") : t("face.codeReqEnroll")}
              </Badge>

              <label className="block text-sm text-text-secondary">
                <span className="font-medium text-text-primary">
                  {replacing ? t("face.replaceCodeLabel") : t("face.enrollCodeLabel")}
                </span>
                <div className="relative mt-1.5">
                  <input
                    className="w-full rounded-xl border border-border bg-bg-surface p-3 pr-10 text-text-primary font-mono text-base tracking-widest focus:outline-none focus:border-accent"
                    type={showEnrollmentCode ? "text" : "password"}
                    inputMode="numeric"
                    placeholder={t("face.codePh")}
                    value={enrollmentCode}
                    onChange={(event) => {
                      setEnrollmentCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 10));
                      setError("");
                    }}
                    autoComplete="off"
                    maxLength={10}
                    disabled={busy}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowEnrollmentCode((visible) => !visible)}
                    aria-label={showEnrollmentCode ? t("auth.login.hidePass") : t("auth.login.showPass")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                  >
                    {showEnrollmentCode ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <p className="text-xs text-text-muted">
                {replacing
                  ? t("face.replaceHint")
                  : t("face.enrollHint")}
              </p>

              {error && (
                <p role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-sm text-danger">
                  {error}
                </p>
              )}

              <div className="flex gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  icon={<ArrowLeft size={18} />}
                  disabled={busy}
                  onClick={() => {
                    if (replacing) {
                      router.replace("/admin/verify-face");
                    } else {
                      clearPendingLogin();
                      router.replace("/login");
                    }
                  }}
                >
                  {t("common.back")}
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  size="lg"
                  loading={busy}
                  disabled={!validEnrollmentCode || busy}
                  icon={<KeyRound size={18} />}
                >
                  {t("face.verifyCodeBtn")}
                </Button>
              </div>
              {!replacing && (
                <button type="button" disabled={busy} onClick={openRecovery} className="text-xs text-text-muted hover:text-text-primary underline">
                  {t("face.useBackup")}
                </button>
              )}
            </form>
          ) : enrolling && !useBackupCode ? (
            <div className="grid grid-cols-1 md:grid-cols-[1.15fr_0.85fr] gap-6 items-start">
              <div>{cameraPanel}</div>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-green-500/10 border border-green-500/30 text-green-400 text-xs font-medium">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 size={15} />
                    {t("face.codeVerified")}
                  </span>
                  {!challenge && !success && (
                    <button
                      type="button"
                      className="underline hover:text-green-300"
                      onClick={() => {
                        stopCamera();
                        setCameraReady(false);
                        setCodeVerified(false);
                        setConsent(false);
                        setNotice("");
                        setError("");
                      }}
                    >
                      {t("face.changeCode")}
                    </button>
                  )}
                </div>

                <label className="flex gap-2.5 items-start text-xs sm:text-sm text-text-secondary p-3 rounded-xl bg-bg-surface/70 border border-border/60 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-accent shrink-0"
                    checked={consent}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setConsent(checked);
                      if (!checked) {
                        stopCamera();
                        setCameraReady(false);
                        setChallenge(null);
                      } else if (!cameraReady && !busy) {
                        void startCamera(true);
                      }
                    }}
                    disabled={busy || !!challenge}
                  />
                  <span>{t("face.consent")}</span>
                </label>

                {challenge && !success && totalSteps > 1 && (
                  <div className="grid grid-cols-3 gap-2">
                    {[0, 1, 2].map((index) => {
                      const isDone = completedSteps > index;
                      const isCurrent = completedSteps === index && !challenge.completed;
                      const label = index === 0
                        ? t("face.stepLabel.straight")
                        : isCurrent && challenge.direction
                          ? t("face.stepLabel.dir", { step: index + 1, dir: directionBadges[challenge.direction] })
                          : t("face.stepLabel.turn", { step: index + 1 });
                      return (
                        <div
                          key={index}
                          className={`rounded-lg px-2 py-1.5 text-center text-xs font-medium border transition-colors ${
                            isDone
                              ? "bg-green-500/15 border-green-500/40 text-green-400"
                              : isCurrent
                                ? "bg-accent/15 border-accent text-accent"
                                : "bg-bg-primary/60 border-text-muted/20 text-text-muted"
                          }`}
                        >
                          {isDone ? "✓ " : ""}{label}
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="text-sm font-medium text-text-primary" aria-live="polite">
                  {challenge?.direction ? prompts[challenge.direction] : success || (
                    !consent ? t("face.consentStart") : t("face.clickStart")
                  )}
                </p>
                {notice && <p role="status" className="text-sm text-green-500">{notice}</p>}
                {renderedLightingHint && !error && <p role="status" className="text-sm text-amber-400">{renderedLightingHint}</p>}
                {error && <p role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-sm text-danger">{error}</p>}
              </div>
            </div>
          ) : useBackupCode ? (
            <form onSubmit={loginWithRecovery} className="space-y-4">
              <p className="text-sm text-text-secondary">
                {t("face.backupDesc")}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => { void emailRecoveryCode(); }}
                loading={sendingRecoveryCode}
                disabled={busy || sendingRecoveryCode}
              >
                {t("face.emailRecoveryBtn")}
              </Button>
              {notice && <p role="status" className="text-sm text-green-500">{notice}</p>}
              <label className="block text-sm">
                <span className="font-medium text-text-primary">{t("face.backupLabel")}</span>
                <div className="relative mt-1.5">
                  <input
                    className="w-full rounded-xl border border-border bg-bg-surface p-3 pr-10 text-sm text-text-primary font-mono tracking-widest focus:outline-none focus:border-accent"
                    type={showRecoveryCode ? "text" : "password"}
                    inputMode="numeric"
                    placeholder={t("face.codePh")}
                    value={recoveryCode}
                    onChange={(event) => setRecoveryCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 10))}
                    autoComplete="off"
                    maxLength={10}
                    disabled={busy}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowRecoveryCode((visible) => !visible)}
                    aria-label={showRecoveryCode ? t("auth.login.hidePass") : t("auth.login.showPass")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                  >
                    {showRecoveryCode ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              {error && (
                <p role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-sm text-danger">
                  {error}
                </p>
              )}
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={busy || sendingRecoveryCode}
                  onClick={() => {
                    setUseBackupCode(false);
                    setNotice("");
                    setError("");
                    if (!enrolling) void startCamera(false);
                  }}
                >
                  {enrolling ? t("common.back") : t("face.useCamera")}
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  size="lg"
                  loading={busy}
                  disabled={busy || sendingRecoveryCode || !/^\d{10}$/.test(recoveryCode)}
                  icon={<KeyRound size={18} />}
                >
                  {t("face.signInBackup")}
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-medium text-text-primary text-center" aria-live="polite">
                {challenge?.direction
                  ? t("face.verifyPrompt")
                  : success || t("face.goodLightPrompt")}
              </p>
              {notice && <p role="status" className="text-sm text-green-500 text-center">{notice}</p>}
              {renderedLightingHint && !error && <p role="status" className="text-sm text-amber-400 text-center">{renderedLightingHint}</p>}
              {error && <p role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-sm text-danger">{error}</p>}
              {cameraPanel}
              {!success && (
                <div className="pt-2 border-t border-border/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      stopCamera();
                      router.push("/admin/replace-face");
                    }}
                    className="text-accent font-medium hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {t("face.changeFaceLink")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={openRecovery}
                    className="text-text-muted hover:text-text-primary underline cursor-pointer disabled:opacity-50"
                  >
                    {t("face.useBackup")}
                  </button>
                </div>
              )}
            </div>
          )}
        </Card>
        <p className="text-center text-xs text-text-muted mt-3">{t("face.privacyNote")}</p>
      </motion.div>
    </div>
  );
}
