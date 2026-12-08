"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Heart,
  Share2,
  Activity,
  Loader2,
  Check,
  Building2,
  PlusCircle,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import api from "@/services/api";
import type { ApiResponse } from "@/services/api";
import { useI18n } from "@/lib/i18n/I18nContext";
import { useAuth } from "@/lib/auth/AuthContext";

interface ApiFundraiser {
  id: string;
  title: string;
  description: string;
  category: string;
  goal_amount: number;
  raised_amount: number;
  creator_name: string;
  creator_email: string | null;
  status: string;
  donor_count: number;
  demo_raised_amount?: number;
  demo_donor_count?: number;
  image_url?: string;
  created_at: string;
}

interface RazorpayOrderResponse {
  order_id: string;
  amount: number;
  amount_rupees: number;
  currency: string;
  key_id: string;
  recovery_token?: string;
  fundraiser: {
    id: string;
    title: string;
  };
}

interface TestPaymentReceipt {
  id: string;
  amount: number;
  completed_at: string;
}

interface PendingCheckout {
  fundraiserId: string;
  title: string;
  token: string;
  owner: string;
  testAmount?: number;
}

interface RazorpayVerifyResponse {
  donation: {
    id: string;
    amount: number;
    razorpay_payment_id: string;
    payment_status: string;
  };
  duplicate: boolean;
  new_total: number;
}

interface RazorpayCheckoutResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const testCheckoutEnabled = process.env.NEXT_PUBLIC_RAZORPAY_MODE === "test";
const pendingCheckoutKey = "vishwas-pending-razorpay-checkout";

function readPendingCheckout(): PendingCheckout | null {
  try {
    const checkout = JSON.parse(sessionStorage.getItem(pendingCheckoutKey) ?? "null");
    return checkout?.fundraiserId && checkout?.title && checkout?.token && typeof checkout?.owner === "string"
      ? checkout : null;
  } catch {
    return null;
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout requires a browser environment"));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        razorpayScriptPromise = null;
        reject(new Error("Failed to load Razorpay Checkout. Check your internet connection."));
      };
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
}

interface FundraiserFeedProps {
  categoryFilter?: string;
  onCreateClick?: () => void;
  onDonationSuccess?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function FundraiserFeed({
  categoryFilter,
  onCreateClick,
  onDonationSuccess,
  emptyTitle,
  emptyDescription,
}: FundraiserFeedProps) {
  const { t, formatCurrency } = useI18n();
  const { user } = useAuth();
  const [fundraisers, setFundraisers] = useState<ApiFundraiser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedCampaign, setSelectedCampaign] = useState<ApiFundraiser | null>(null);
  const [donationAmount, setDonationAmount] = useState("100");
  const [donorName, setDonorName] = useState("");
  const [donating, setDonating] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [donateError, setDonateError] = useState("");
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [recoveryError, setRecoveryError] = useState("");
  const checkoutOwner = user?.id ?? "";
  const recoverableCheckout = pendingCheckout?.owner === checkoutOwner ? pendingCheckout : null;

  useEffect(() => {
    const timer = setTimeout(() => setPendingCheckout(readPendingCheckout()), 0);
    return () => clearTimeout(timer);
  }, []);
  const [notice, setNotice] = useState("");
  const [testReceipt, setTestReceipt] = useState<(TestPaymentReceipt & { title: string }) | null>(null);
  const pendingTestRequest = useRef<{ key: string; id: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchFundraisers = useCallback(async () => {
    setLoadError("");
    try {
      const query = categoryFilter
        ? `/fundraisers?status=active&category=${encodeURIComponent(categoryFilter)}`
        : "/fundraisers?status=active";
      const res = (await api.get(query)) as ApiResponse<{ data: ApiFundraiser[]; count: number }>;
      setFundraisers(res.data?.data || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : t("support.feed.loadError"));
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchFundraisers();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchFundraisers]);

  const finishCheckout = (token?: string) => {
    if (token) {
      if (readPendingCheckout()?.token === token) sessionStorage.removeItem(pendingCheckoutKey);
      setPendingCheckout(checkout => checkout?.token === token ? null : checkout);
    }
    setSelectedCampaign(null);
    setDonationAmount("100");
    setDonateError("");
    setRecoveryError("");
  };

  const completeTestPayment = async (fundraiserId: string, title: string, amount: number, token?: string) => {
    if (!testCheckoutEnabled || donating || verifying || !Number.isSafeInteger(amount) || amount < 1 || amount > 10_000_000) return;
    setVerifying(true);
    setDonateError("");
    setRecoveryError("");
    const key = JSON.stringify([fundraiserId, amount, checkoutOwner]);
    if (pendingTestRequest.current?.key !== key) {
      pendingTestRequest.current = { key, id: crypto.randomUUID() };
    }

    try {
      const response = (await api.post(`/fundraisers/${fundraiserId}/razorpay/test-complete`, {
        request_id: pendingTestRequest.current.id,
        amount,
        donor_name: donorName.trim() || user?.name || "Anonymous",
      })) as ApiResponse<TestPaymentReceipt>;
      setTestReceipt({ ...response.data, title });
      setNotice("");
      finishCheckout(token);
      pendingTestRequest.current = null;
      await fetchFundraisers();
      onDonationSuccess?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not complete the test payment. Try again.";
      if (selectedCampaign) setDonateError(message);
      else setRecoveryError(message);
    } finally {
      setVerifying(false);
    }
  };

  const completeDonation = async (result: RazorpayVerifyResponse, token?: string) => {
    const { amount, razorpay_payment_id: paymentId, payment_status: status } = result.donation;
    finishCheckout(token);
    setNotice(
      status === "test_verified"
        ? `Test payment verified (${formatCurrency(amount)} • Payment ID: ${paymentId}). No money was collected.`
        : `${t("support.feed.donationRecorded")} (${formatCurrency(amount)} • Payment ID: ${paymentId})`
    );
    await fetchFundraisers();
    onDonationSuccess?.();
  };

  const recoverPayment = async () => {
    if (!recoverableCheckout || donating || verifying) return;
    setRecoveryError("");
    setDonateError("");
    setVerifying(true);
    try {
      const response = (await api.post(
        `/fundraisers/${recoverableCheckout.fundraiserId}/razorpay/recover`,
        { recovery_token: recoverableCheckout.token },
      )) as ApiResponse<RazorpayVerifyResponse>;
      await completeDonation(response.data, recoverableCheckout.token);
    } catch (err) {
      setRecoveryError(err instanceof Error ? err.message : "Payment verification failed. Try checking again.");
    } finally {
      setVerifying(false);
    }
  };

  const handleRazorpayPay = async () => {
    if (!selectedCampaign) return;
    const amount = parseInt(donationAmount, 10);
    if (!Number.isInteger(amount) || amount < 1) {
      setDonateError("Please enter a whole rupee amount of ₹1 or more.");
      return;
    }

    setDonating(true);
    setDonateError("");

    try {
      await loadRazorpayCheckoutScript();
      const orderRes = (await api.post(`/fundraisers/${selectedCampaign.id}/razorpay/order`, {
        amount,
        donor_name: donorName.trim() || user?.name || "Anonymous Donor",
      })) as ApiResponse<RazorpayOrderResponse>;

      const order = orderRes.data;
      if (!order?.order_id || !order?.key_id || !window.Razorpay) {
        throw new Error("Razorpay payment gateway is not configured on the server yet.");
      }

      if (order.key_id.startsWith("rzp_test_") && !testCheckoutEnabled) {
        throw new Error("Test checkout is unavailable on this deployment.");
      }

      const campaignSnapshot = selectedCampaign;
      if (order.recovery_token) {
        const checkout = {
          fundraiserId: campaignSnapshot.id, title: campaignSnapshot.title,
          token: order.recovery_token, owner: checkoutOwner,
          testAmount: order.key_id.startsWith("rzp_test_") ? order.amount / 100 : undefined,
        };
        setPendingCheckout(checkout);
        try {
          sessionStorage.setItem(pendingCheckoutKey, JSON.stringify(checkout));
        } catch {
          // Recovery is still available while the page stays open.
        }
      }
      const resolvedDonorName = donorName.trim() || user?.name || "Anonymous Donor";

      const rzp = new window.Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency || "INR",
        name: "VISHWAS Charity Trust",
        description: campaignSnapshot.title,
        order_id: order.order_id,
        prefill: {
          name: resolvedDonorName,
          email: user?.email || undefined,
        },
        theme: {
          color: "#0ea5e9",
        },
        modal: {
          ondismiss: () => {
            setDonating(false);
          },
        },
        handler: async (response: RazorpayCheckoutResponse) => {
          setVerifying(true);
          setDonateError("");
          try {
            const verifyRes = (await api.post(`/fundraisers/${campaignSnapshot.id}/razorpay/verify`, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              donor_name: resolvedDonorName,
            })) as ApiResponse<RazorpayVerifyResponse>;

            await completeDonation(verifyRes.data, order.recovery_token);
          } catch (err) {
            setDonateError(err instanceof Error ? err.message : t("support.feed.donateError"));
          } finally {
            setVerifying(false);
            setDonating(false);
          }
        },
      });

      rzp.on("payment.failed", (resp) => {
        setDonateError(resp?.error?.description || "Payment failed or was cancelled.");
        setDonating(false);
      });

      rzp.open();
    } catch (err) {
      setDonateError(err instanceof Error ? err.message : t("support.feed.donateError"));
      setDonating(false);
    }
  };

  const handleShare = async (campaign: ApiFundraiser) => {
    const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/support` : "";
    try {
      if (navigator.share) {
        await navigator.share({
          title: campaign.title,
          text: campaign.description.slice(0, 120),
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${campaign.title} — ${shareUrl}`);
        setCopiedId(campaign.id);
        setTimeout(() => setCopiedId(null), 2000);
      }
    } catch {
      // User dismissed share sheet
    }
  };

  const savedTestAmount = recoverableCheckout?.testAmount;
  const recoveryPanel = recoverableCheckout && (
    <div className="space-y-2 rounded-xl border border-border bg-bg-surface p-4">
      <p className="text-sm text-text-secondary">
        Already paid for <strong>{recoverableCheckout.title}</strong>? Check this payment before trying again.
      </p>
      <Button variant="outline" size="sm" disabled={donating || verifying} loading={verifying}
        onClick={() => { void recoverPayment(); }}>
        Payment completed
      </Button>
      {testCheckoutEnabled && !selectedCampaign && typeof savedTestAmount === "number" && (
        <Button variant="outline" size="sm" disabled={donating || verifying}
          onClick={() => { void completeTestPayment(recoverableCheckout.fundraiserId,
            recoverableCheckout.title, savedTestAmount, recoverableCheckout.token); }}>
          Complete test payment
        </Button>
      )}
      {recoveryError && <p role="alert" className="text-sm text-danger">{recoveryError}</p>}
    </div>
  );

  if (loading && !recoverableCheckout) {
    return (
      <div className="text-center py-16">
        <Loader2 className="mx-auto text-accent mb-4 animate-spin" size={32} />
        <p className="text-text-secondary">{t("support.feed.loading")}</p>
      </div>
    );
  }

  if (loadError && !recoverableCheckout && !notice && !testReceipt) {
    return (
      <div className="text-center py-16 max-w-md mx-auto">
        <p className="text-sm text-danger mb-4">{loadError}</p>
        <Button variant="outline" size="sm" onClick={() => { setLoading(true); void fetchFundraisers(); }}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  if (fundraisers.length === 0 && !recoverableCheckout && !notice && !testReceipt) {
    return (
      <div className="text-center py-16 max-w-md mx-auto">
        <Heart className="mx-auto text-text-muted mb-4 opacity-50" size={48} />
        <h3 className="text-lg font-bold text-text-primary">{emptyTitle || t("support.feed.emptyTitle")}</h3>
        <p className="text-text-secondary mt-2 mb-6">{emptyDescription || t("support.feed.emptyDesc")}</p>
        {onCreateClick && (
          <Button variant="primary" size="md" icon={<PlusCircle size={16} />} onClick={onCreateClick}>
            {t("support.tab.create")}
          </Button>
        )}
      </div>
    );
  }

  const categoryMap: Record<string, string> = {
    medical: t("support.form.cat.medical"),
    education: t("support.form.cat.education"),
    community: t("support.form.cat.community"),
    ngo: t("support.feed.ngoFund"),
    loan: t("support.form.cat.loan"),
    relief: t("support.form.cat.relief"),
    other: t("support.form.cat.other"),
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {!selectedCampaign && recoveryPanel}
      {testReceipt && (
        <Card variant="outline" padding="lg" className="border-success/30">
          <div role="status" className="space-y-3">
            <h3 className="flex items-center gap-2 text-lg font-bold text-text-primary">
              <CheckCircle2 className="text-success" size={22} /> Test payment successful
            </h3>
            <p className="text-sm text-text-secondary">{testReceipt.title}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt>Amount</dt><dd className="font-semibold">{formatCurrency(testReceipt.amount)}</dd>
              <dt>Test receipt</dt><dd className="break-all font-mono">{testReceipt.id}</dd>
              <dt>Completed</dt><dd>{new Date(testReceipt.completed_at).toLocaleString()}</dd>
            </dl>
            <p className="text-sm text-text-secondary">Simulation only. No money was transferred.</p>
          </div>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => setTestReceipt(null)}>
            Done
          </Button>
        </Card>
      )}
      {notice && (
        <div role="status" className="p-3.5 rounded-xl bg-success/10 border border-success/30 text-success text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={18} className="shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice("")} className="text-xs underline shrink-0">{t("common.dismiss")}</button>
        </div>
      )}

      {fundraisers.map((campaign, idx) => {
        const showDemo = testCheckoutEnabled && campaign.demo_raised_amount !== undefined;
        const raised = showDemo ? campaign.demo_raised_amount ?? 0 : campaign.raised_amount;
        const progress = campaign.goal_amount > 0 ? Math.min(100, (raised / campaign.goal_amount) * 100) : 0;
        const isGoalReached = campaign.status === "goal_reached" || campaign.status === "completed";
        const isCollected = campaign.status === "collected";
        const isAcceptingDonations = campaign.status === "active";

        return (
          <motion.div
            key={campaign.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.08 }}
          >
            <Card variant="outline" className="overflow-hidden border-border bg-bg-elevated flex flex-col md:flex-row">
              <div className="w-full md:w-64 h-48 md:h-auto relative bg-bg-surface shrink-0 overflow-hidden">
                {campaign.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={campaign.image_url} alt={campaign.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-text-muted">
                    <Activity size={32} />
                  </div>
                )}
                <div className="absolute top-3 left-3 flex gap-2">
                  <Badge variant="accent" className="bg-bg-elevated/90 backdrop-blur-sm text-accent shadow-sm border border-border/40">
                    {categoryMap[campaign.category] || campaign.category}
                  </Badge>
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col">
                <div className="flex justify-between items-start mb-2 gap-2">
                  <h3 className="text-lg font-bold text-text-primary line-clamp-2">
                    {campaign.title}
                  </h3>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {campaign.category === "ngo" && (
                      <Badge variant="outline" className="border-accent text-accent">
                        <Building2 size={12} className="mr-1" /> {t("support.feed.ngoFund")}
                      </Badge>
                    )}
                    {isCollected && (
                      <Badge variant="success">{t("support.feed.collected")}</Badge>
                    )}
                    {isGoalReached && (
                      <Badge variant="warning">{t("support.feed.goalReached")}</Badge>
                    )}
                  </div>
                </div>

                <p className="text-sm text-text-secondary line-clamp-3 mb-4 flex-1">
                  {campaign.description}
                </p>

                <div className="space-y-4 mt-auto">
                  <div>
                    <div className="flex justify-between text-sm font-medium mb-1.5">
                      <span className="text-accent">
                        {showDemo ? `${formatCurrency(raised)} demo raised` : t("support.feed.raised", { amount: formatCurrency(raised) })}
                      </span>
                      <span className="text-text-muted">{t("support.feed.goal", { amount: formatCurrency(campaign.goal_amount) })}</span>
                    </div>
                    <div className="h-2 w-full bg-bg-surface rounded-full overflow-hidden">
                      <div
                        className="h-full bg-accent transition-all duration-1000 ease-out"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <p className="text-xs text-text-muted mt-1">
                      {showDemo ? `${campaign.demo_donor_count ?? 0} test payments` : t("support.feed.donors", { count: campaign.donor_count })}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <div className="flex items-center gap-2 text-xs text-text-muted">
                      <div className="w-6 h-6 rounded-full bg-bg-surface flex items-center justify-center text-text-secondary font-bold">
                        {campaign.creator_name.charAt(0)}
                      </div>
                      <span className="truncate max-w-[140px]">{campaign.creator_name}</span>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={copiedId === campaign.id ? <Check size={16} /> : <Share2 size={16} />}
                        onClick={() => { void handleShare(campaign); }}
                      >
                        {copiedId === campaign.id ? t("common.copied") : t("post.share")}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={!isAcceptingDonations}
                        icon={<Heart size={16} />}
                        onClick={() => {
                          setDonateError("");
                          if (!donorName && user?.name) {
                            setDonorName(user.name);
                          }
                          setSelectedCampaign(campaign);
                        }}
                      >
                        {isAcceptingDonations
                          ? t("support.feed.donate")
                          : isCollected
                          ? t("support.feed.collected")
                          : t("support.feed.goalReached")}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          </motion.div>
        );
      })}

      <AnimatePresence>
        {selectedCampaign && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => {
              if (!donating && !verifying) setSelectedCampaign(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="w-full max-w-md bg-bg-elevated rounded-2xl shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6 border-b border-border bg-bg-surface">
                <h3 className="font-bold text-text-primary text-lg flex items-center gap-2">
                  <Heart className="text-accent" size={20} /> {t("support.feed.modalTitle")}
                </h3>
                <p className="text-sm text-text-secondary truncate mt-1">
                  {selectedCampaign.title}
                </p>
              </div>

              <div className="p-6 space-y-5">
                {donateError && (
                  <p role="alert" className="p-3 rounded-xl bg-danger/10 border border-danger/20 text-sm text-danger">
                    {donateError}
                  </p>
                )}

                <div>
                  <label className="block text-sm font-medium text-text-primary mb-2">
                    {t("support.feed.selectAmount")}
                  </label>
                  <div className="grid grid-cols-4 gap-2 mb-4">
                    {[1, 100, 500, 1000].map((amt) => (
                      <button
                        type="button"
                        key={amt}
                        onClick={() => setDonationAmount(amt.toString())}
                        className={`py-2 rounded-xl border text-sm font-medium transition-all ${
                          donationAmount === amt.toString()
                            ? "bg-accent/10 border-accent text-accent"
                            : "bg-bg-surface border-border text-text-primary hover:border-accent/50"
                        }`}
                      >
                        {formatCurrency(amt)}
                      </button>
                    ))}
                  </div>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    placeholder={t("support.feed.customAmountPh")}
                    value={donationAmount}
                    onChange={(e) => setDonationAmount(e.target.value)}
                  />
                </div>

                <Input
                  label={t("support.feed.yourNameLabel")}
                  placeholder={t("support.feed.anonDonor")}
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                />

                <div className="rounded-xl bg-bg-surface border border-border px-3.5 py-2.5 text-xs text-text-secondary flex items-center gap-2">
                  <ShieldCheck size={16} className="text-success shrink-0" />
                  <span>
                    {testCheckoutEnabled
                      ? "Razorpay test mode. Test payments count only toward demo progress."
                      : "Payments of ₹1 or more are verified through Razorpay."}
                    {!user && " Sign in to track your contributions in My Donations."}
                  </span>
                </div>

                {recoverableCheckout?.fundraiserId === selectedCampaign.id && recoveryPanel}

                {testCheckoutEnabled && (
                  <div className="space-y-2">
                    <Button variant="outline" className="w-full" type="button"
                      disabled={donating || verifying || !Number.isSafeInteger(Number(donationAmount)) ||
                        Number(donationAmount) < 1 || Number(donationAmount) > 10_000_000}
                      onClick={() => {
                        const checkout = recoverableCheckout?.fundraiserId === selectedCampaign.id ? recoverableCheckout : null;
                        void completeTestPayment(selectedCampaign.id, selectedCampaign.title,
                          checkout?.testAmount ?? Number(donationAmount),
                          checkout?.testAmount === undefined ? undefined : checkout.token);
                      }}>
                      Complete test payment
                    </Button>
                    <p className="text-xs text-text-secondary">Simulate a successful checkout without scanning or sending money.</p>
                  </div>
                )}

                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    className="flex-1"
                    disabled={donating || verifying}
                    onClick={() => setSelectedCampaign(null)}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    className="flex-[2]"
                    size="lg"
                    loading={donating || verifying}
                    disabled={!donationAmount || parseInt(donationAmount, 10) < 1 || donating || verifying}
                    onClick={() => { void handleRazorpayPay(); }}
                  >
                    {verifying
                      ? t("support.feed.verifying")
                      : t("support.feed.payRazorpay", {
                          amount: donationAmount ? formatCurrency(parseInt(donationAmount, 10) || 0) : "",
                        }).trim()}
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
