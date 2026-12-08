"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Heart,
  Receipt,
  CheckCircle2,
  Clock,
  Loader2,
  Copy,
  Check,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import api from "@/services/api";
import type { ApiResponse } from "@/services/api";

interface DonationRecord {
  id: string;
  fundraiser_id: string;
  amount: number;
  currency: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  payment_status: string;
  verified_at: string | null;
  created_at: string;
  fundraiser?: {
    id: string;
    title: string;
    category: string;
    status: string;
    goal_amount: number;
    raised_amount: number;
  } | null;
}

interface FundraiserRequest {
  id: string;
  title: string;
  category: string;
  goal_amount: number;
  raised_amount: number;
  donor_count: number;
  status: string;
  rejection_reason?: string | null;
  created_at: string;
}

interface MyDonationsSummary {
  total_donated: number;
  total_count: number;
  donations: DonationRecord[];
}

export function MyDonationsTab({ refreshKey = 0 }: { refreshKey?: number }) {
  const router = useRouter();
  const testMode = process.env.NEXT_PUBLIC_RAZORPAY_MODE === "test";
  const { user } = useAuth();
  const { formatCurrency, formatDateTime } = useI18n();

  const [summary, setSummary] = useState<MyDonationsSummary>({
    total_donated: 0,
    total_count: 0,
    donations: [],
  });
  const [requests, setRequests] = useState<FundraiserRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [donationsRes, requestsRes] = await Promise.all([
        api.get("/fundraisers/my-donations") as Promise<ApiResponse<MyDonationsSummary>>,
        api.get("/fundraisers/my-requests") as Promise<ApiResponse<FundraiserRequest[]>>,
      ]);
      setSummary(donationsRes.data || { total_donated: 0, total_count: 0, donations: [] });
      setRequests(requestsRes.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your donation history.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadHistory();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadHistory, refreshKey]);

  const testPayments = summary.donations.filter(donation => donation.payment_status === "test_verified");
  const testTotal = testPayments.reduce((total, donation) => total + Number(donation.amount), 0);
  const copyPaymentId = async (paymentId: string) => {
    try {
      await navigator.clipboard.writeText(paymentId);
      setCopiedId(paymentId);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (!user) {
    return (
      <Card variant="outline" padding="lg" className="text-center max-w-2xl mx-auto">
        <Receipt className="mx-auto text-text-muted mb-4" size={44} />
        <h3 className="text-xl font-bold text-text-primary mb-2">Sign in to view your donations</h3>
        <p className="text-text-secondary mb-6">
          Track every verified Razorpay contribution (₹1+) you have made and check the approval status of your funding requests.
        </p>
        <Button variant="primary" onClick={() => router.push("/login")}>
          Sign In / Register
        </Button>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="text-center py-16">
        <Loader2 className="mx-auto text-accent mb-4 animate-spin" size={32} />
        <p className="text-text-secondary">Loading your verified donations...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {error && (
        <div className="p-4 rounded-xl bg-danger/10 border border-danger/20 text-sm text-danger flex items-center justify-between">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => { void loadHistory(); }}>
            Retry
          </Button>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card variant="solid" padding="md" className="border border-accent/20 bg-accent/5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-accent">
            <Heart size={15} /> {testMode ? "Total Test Payments" : "Total You Donated"}
          </div>
          <p className="text-2xl font-bold text-text-primary mt-1">
            {formatCurrency(testMode ? testTotal : summary.total_donated)}
          </p>
        </Card>
        <Card variant="solid" padding="md">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-success">
            <ShieldCheck size={15} /> {testMode ? "Completed Test Payments" : "Verified Payments"}
          </div>
          <p className="text-2xl font-bold text-text-primary mt-1">
            {testMode ? testPayments.length : summary.total_count}
          </p>
        </Card>
        <Card variant="solid" padding="md">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-text-muted">
            <Clock size={15} /> My Funding Requests
          </div>
          <p className="text-2xl font-bold text-text-primary mt-1">
            {requests.length}
          </p>
        </Card>
      </div>

      {/* Verified Donations List */}
      <Card variant="outline" padding="none" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-border bg-bg-surface flex items-center justify-between">
          <div>
            <h3 className="font-bold text-text-primary">Donation History</h3>
            <p className="text-xs text-text-muted mt-0.5">
              Verified contributions and test receipts appear here. Only verified live contributions count toward your total.
            </p>
          </div>
          <Button variant="ghost" size="sm" icon={<RefreshCw size={14} />} onClick={() => { void loadHistory(); }}>
            Refresh
          </Button>
        </div>

        {summary.donations.length === 0 ? (
          <div className="p-10 text-center text-text-muted text-sm">
            No donations recorded under your account yet.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {summary.donations.map((d) => (
              <div key={d.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-text-primary truncate">
                      {d.fundraiser?.title || "Charity Campaign"}
                    </span>
                    <Badge variant={d.payment_status === "test_verified" ? "outline" : "success"} size="sm">
                      <CheckCircle2 size={11} className="mr-1" />
                      {d.payment_status === "test_verified" ? "Test payment" : "Verified"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-text-muted mt-1 flex-wrap">
                    <span>{formatDateTime(d.verified_at || d.created_at)}</span>
                    {d.payment_status === "test_verified" && !d.razorpay_payment_id && (
                      <span className="break-all font-mono">Test receipt {d.id}</span>
                    )}
                    {d.razorpay_payment_id && (
                      <button
                        type="button"
                        onClick={() => { void copyPaymentId(d.razorpay_payment_id!); }}
                        className="inline-flex items-center gap-1 font-mono bg-bg-surface px-2 py-0.5 rounded border border-border hover:border-accent"
                      >
                        {d.razorpay_payment_id}
                        {copiedId === d.razorpay_payment_id ? <Check size={11} className="text-success" /> : <Copy size={11} />}
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-lg font-bold text-accent">{formatCurrency(d.amount)}</p>
                  <p className="text-[11px] text-text-muted uppercase">{d.currency || "INR"}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* My Funding Requests */}
      {requests.length > 0 && (
        <Card variant="outline" padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-border bg-bg-surface">
            <h3 className="font-bold text-text-primary">My Submitted Funding Requests</h3>
          </div>
          <div className="divide-y divide-border">
            {requests.map((req) => {
              const statusVariant =
                req.status === "active"
                  ? "accent"
                  : req.status === "collected" || req.status === "completed"
                  ? "success"
                  : req.status === "rejected"
                  ? "danger"
                  : "warning";
              const statusLabel =
                req.status === "pending_approval"
                  ? "Pending Admin Approval"
                  : req.status === "goal_reached"
                  ? "Goal Reached (Awaiting Collection Tick)"
                  : req.status === "collected"
                  ? "Collected & Settled"
                  : req.status;

              return (
                <div key={req.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-text-primary">{req.title}</span>
                      <Badge variant={statusVariant} size="sm">{statusLabel}</Badge>
                    </div>
                    <p className="text-xs text-text-muted mt-1">
                      Raised {formatCurrency(req.raised_amount)} of {formatCurrency(req.goal_amount)} • {req.donor_count} donors
                    </p>
                    {req.rejection_reason && (
                      <p className="text-xs text-danger mt-1">Rejection reason: {req.rejection_reason}</p>
                    )}
                  </div>
                  <span className="text-xs text-text-muted shrink-0">{formatDateTime(req.created_at)}</span>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
