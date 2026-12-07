"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, CheckCircle2, AlertTriangle, UploadCloud, X, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth/AuthContext";
import api from "@/services/api";
import { useI18n } from "@/lib/i18n/I18nContext";

interface CreateFundraiserFormProps {
  onSuccess?: () => void;
}

export function CreateFundraiserForm({ onSuccess }: CreateFundraiserFormProps = {}) {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useI18n();

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    category: "medical",
    goalAmount: "",
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError(t("support.form.loginErr"));
      return;
    }

    const goal = parseInt(formData.goalAmount, 10);
    if (!Number.isInteger(goal) || goal < 1) {
      setError("Goal amount must be at least ₹1.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await api.post("/fundraisers", {
        title: formData.title,
        description: formData.description,
        category: formData.category,
        goal_amount: goal,
        creator_name: user.name || "Anonymous",
        creator_email: user.email || "",
      });

      const fundraiserId = (res as { data?: { id?: string } }).data?.id;

      if (fundraiserId && imageFile) {
        const uploadData = new FormData();
        uploadData.append("image", imageFile);
        await api.post(`/fundraisers/${fundraiserId}/upload-image`, uploadData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }

      setSuccess(true);
      setFormData({
        title: "",
        description: "",
        category: "medical",
        goalAmount: "",
      });
      setImageFile(null);

      if (onSuccess) {
        setTimeout(() => {
          onSuccess();
        }, 2000);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("support.form.createErr"));
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <Card variant="outline" padding="lg" className="text-center max-w-2xl mx-auto">
        <Heart className="mx-auto text-text-muted mb-4" size={48} />
        <h2 className="text-xl font-bold text-text-primary mb-2">{t("support.form.loginTitle")}</h2>
        <p className="text-text-secondary mb-6">
          {t("support.form.loginDesc")}
        </p>
        <Button variant="primary" onClick={() => router.push("/login")}>
          {t("support.form.signInBtn")}
        </Button>
      </Card>
    );
  }

  if (success) {
    return (
      <Card variant="outline" padding="lg" className="text-center max-w-2xl mx-auto border-success bg-success/5">
        <CheckCircle2 className="mx-auto text-success mb-4" size={48} />
        <h2 className="text-2xl font-bold text-text-primary mb-2">{t("support.form.createdTitle")}</h2>
        <p className="text-text-secondary mb-6">
          {t("support.form.createdDesc")}
        </p>
      </Card>
    );
  }

  return (
    <Card variant="outline" padding="lg" className="max-w-2xl mx-auto">
      <div className="mb-6">
        <h2 className="text-2xl font-bold mb-2">{t("support.form.title")}</h2>
        <p className="text-text-secondary">
          {t("support.form.subtitle")}
        </p>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-danger/10 border border-danger/20 text-danger flex items-center gap-3">
          <AlertTriangle size={20} />
          <p className="text-sm">{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Input
          label={t("support.form.campaignTitle")}
          name="title"
          placeholder={t("support.form.campaignTitlePh")}
          value={formData.title}
          onChange={handleChange}
          required
        />

        <div>
          <label className="block text-sm font-medium text-text-primary mb-1">
            {t("support.form.category")}
          </label>
          <select
            name="category"
            value={formData.category}
            onChange={handleChange}
            className="w-full h-12 px-4 rounded-xl border border-border bg-bg-surface text-text-primary outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all"
            required
          >
            <option value="medical">{t("support.form.cat.medical")}</option>
            <option value="education">{t("support.form.cat.education")}</option>
            <option value="community">{t("support.form.cat.community")}</option>
            <option value="loan">{t("support.form.cat.loan")}</option>
            <option value="relief">{t("support.form.cat.relief")}</option>
            <option value="other">{t("support.form.cat.other")}</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-text-primary mb-1">
            {t("support.form.descLabel")}
          </label>
          <textarea
            name="description"
            rows={4}
            placeholder={t("support.form.descPh")}
            value={formData.description}
            onChange={handleChange}
            className="w-full p-4 rounded-xl border border-border bg-bg-surface text-text-primary outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all resize-y"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-text-primary mb-1">
            {t("support.form.imageLabel")}
          </label>
          {imageFile ? (
            <div className="relative rounded-xl overflow-hidden border border-border bg-bg-surface h-48 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={URL.createObjectURL(imageFile)} alt="Preview" className="w-full h-full object-cover opacity-50" />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <Button variant="outline" size="sm" onClick={() => setImageFile(null)} icon={<X size={16} />}>
                  {t("support.form.removeImg")}
                </Button>
              </div>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-border rounded-xl bg-bg-surface hover:bg-bg-elevated cursor-pointer transition-colors">
              <div className="flex flex-col items-center justify-center pt-5 pb-6 text-text-muted hover:text-accent transition-colors">
                <UploadCloud className="w-8 h-8 mb-2" />
                <p className="text-sm font-medium">{t("support.form.uploadClick")}</p>
                <p className="text-xs text-text-secondary mt-1">{t("support.form.uploadHint")}</p>
              </div>
              <input
                type="file"
                className="hidden"
                accept="image/jpeg, image/png, image/webp"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setImageFile(e.target.files[0]);
                  }
                }}
              />
            </label>
          )}
        </div>

        <Input
          label={t("support.form.goalLabel")}
          name="goalAmount"
          type="number"
          min="1"
          placeholder={t("support.form.goalPh")}
          value={formData.goalAmount}
          onChange={handleChange}
          required
        />

        <div className="rounded-xl bg-accent/10 border border-accent/20 p-4 text-sm text-text-secondary flex items-start gap-3">
          <ShieldCheck size={20} className="text-accent shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-text-primary">Admin Approval & Verified Razorpay Collection</p>
            <p className="text-xs mt-1">
              Every funding request is reviewed by an administrator first. Once approved, all contributions are securely collected into the VISHWAS Razorpay account and verified against your goal.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-border">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            loading={loading}
            icon={<Heart size={18} />}
          >
            {t("support.form.submitBtn")}
          </Button>
          <p className="text-center text-xs text-text-muted mt-4">
            {t("support.form.terms")}
          </p>
        </div>
      </form>
    </Card>
  );
}
