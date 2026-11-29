"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Heart, Share2, Activity, Loader2, Check, Building2, PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import api from "@/services/api";
import type { ApiResponse } from "@/services/api";
import { useI18n } from "@/lib/i18n/I18nContext";

interface ApiFundraiser {
  id: string;
  title: string;
  description: string;
  category: string;
  goal_amount: number;
  raised_amount: number;
  creator_name: string;
  creator_email: string | null;
  upi_id: string | null;
  status: string;
  donor_count: number;
  image_url?: string;
  created_at: string;
}

interface FundraiserFeedProps {
  categoryFilter?: string;
  onCreateClick?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function FundraiserFeed({
  categoryFilter,
  onCreateClick,
  emptyTitle,
  emptyDescription,
}: FundraiserFeedProps) {
  const { t, formatCurrency } = useI18n();
  const [fundraisers, setFundraisers] = useState<ApiFundraiser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedCampaign, setSelectedCampaign] = useState<ApiFundraiser | null>(null);
  const [donationAmount, setDonationAmount] = useState("");
  const [donorName, setDonorName] = useState("");
  const [showQR, setShowQR] = useState(false);
  const [donating, setDonating] = useState(false);
  const [donateError, setDonateError] = useState("");
  const [notice, setNotice] = useState("");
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

  const handleDonate = () => {
    const amount = parseInt(donationAmount, 10);
    if (amount > 0 && selectedCampaign) {
      setDonateError("");
      setShowQR(true);
    }
  };

  const confirmDonation = async () => {
    if (!selectedCampaign) return;
    const amount = parseInt(donationAmount, 10) || 0;
    if (amount <= 0) return;

    setDonating(true);
    setDonateError("");
    try {
      await api.post(`/fundraisers/${selectedCampaign.id}/donate`, {
        amount,
        donor_name: donorName.trim() || "Anonymous Donor",
      });

      await fetchFundraisers();

      setShowQR(false);
      setSelectedCampaign(null);
      setDonationAmount("");
      setDonorName("");
      setNotice(t("support.feed.donationRecorded"));
    } catch (err) {
      setDonateError(err instanceof Error ? err.message : t("support.feed.donateError"));
    } finally {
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

  const getUpiUrl = () => {
    if (!selectedCampaign || !selectedCampaign.upi_id) return "";
    const amount = parseInt(donationAmount, 10) || 0;
    return `upi://pay?pa=${selectedCampaign.upi_id}&pn=${encodeURIComponent(selectedCampaign.creator_name)}&am=${amount}&cu=INR`;
  };

  if (loading) {
    return (
      <div className="text-center py-16">
        <Loader2 className="mx-auto text-accent mb-4 animate-spin" size={32} />
        <p className="text-text-secondary">{t("support.feed.loading")}</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="text-center py-16 max-w-md mx-auto">
        <p className="text-sm text-danger mb-4">{loadError}</p>
        <Button variant="outline" size="sm" onClick={() => { setLoading(true); void fetchFundraisers(); }}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  if (fundraisers.length === 0) {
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
      {notice && (
        <div role="status" className="p-3.5 rounded-xl bg-success/10 border border-success/30 text-success text-sm flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} className="text-xs underline">{t("common.dismiss")}</button>
        </div>
      )}

      {fundraisers.map((campaign, idx) => {
        const progress = campaign.goal_amount > 0 ? Math.min(100, Math.round((campaign.raised_amount / campaign.goal_amount) * 100)) : 0;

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
                  {campaign.category === "ngo" && (
                    <Badge variant="outline" className="shrink-0 border-accent text-accent">
                      <Building2 size={12} className="mr-1" /> {t("support.feed.ngoFund")}
                    </Badge>
                  )}
                </div>

                <p className="text-sm text-text-secondary line-clamp-3 mb-4 flex-1">
                  {campaign.description}
                </p>

                <div className="space-y-4 mt-auto">
                  <div>
                    <div className="flex justify-between text-sm font-medium mb-1.5">
                      <span className="text-accent">{t("support.feed.raised", { amount: formatCurrency(campaign.raised_amount) })}</span>
                      <span className="text-text-muted">{t("support.feed.goal", { amount: formatCurrency(campaign.goal_amount) })}</span>
                    </div>
                    <div className="h-2 w-full bg-bg-surface rounded-full overflow-hidden">
                      <div
                        className="h-full bg-accent transition-all duration-1000 ease-out"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <p className="text-xs text-text-muted mt-1">{t("support.feed.donors", { count: campaign.donor_count })}</p>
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
                        icon={<Heart size={16} />}
                        onClick={() => { setDonateError(""); setSelectedCampaign(campaign); }}
                      >
                        {t("support.feed.donate")}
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
              if (!showQR) setSelectedCampaign(null);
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

              <div className="p-6">
                {donateError && (
                  <p role="alert" className="mb-4 p-3 rounded-xl bg-danger/10 border border-danger/20 text-sm text-danger">
                    {donateError}
                  </p>
                )}

                {!showQR ? (
                  <div className="space-y-5">
                    <div>
                      <label className="block text-sm font-medium text-text-primary mb-2">
                        {t("support.feed.selectAmount")}
                      </label>
                      <div className="grid grid-cols-3 gap-3 mb-4">
                        {[500, 1000, 5000].map((amt) => (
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

                    <Button
                      className="w-full"
                      size="lg"
                      disabled={!donationAmount || parseInt(donationAmount, 10) <= 0}
                      onClick={handleDonate}
                    >
                      {t("support.feed.proceedPay", {
                        amount: donationAmount ? formatCurrency(parseInt(donationAmount, 10) || 0) : "",
                      }).trim()}
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    {selectedCampaign.upi_id ? (
                      <div className="p-3 bg-bg-surface rounded-xl border border-border mb-4">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(getUpiUrl())}`}
                          alt="UPI QR Code"
                          className="w-48 h-48"
                        />
                      </div>
                    ) : (
                      <p className="text-sm text-text-muted mb-4">{t("support.feed.noUpi")}</p>
                    )}
                    <p className="font-bold text-text-primary">{formatCurrency(parseInt(donationAmount, 10) || 0)}</p>
                    <p className="text-sm text-text-secondary mb-4">{t("support.feed.payingTo", { name: selectedCampaign.creator_name })}</p>

                    <div className="flex gap-3 w-full">
                      <Button variant="outline" className="flex-1" onClick={() => setShowQR(false)}>{t("common.back")}</Button>
                      <Button variant="primary" className="flex-1 bg-emerald-600 hover:bg-emerald-700" onClick={confirmDonation} disabled={donating}>
                        {donating ? t("support.feed.recording") : t("support.feed.iHavePaid")}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
