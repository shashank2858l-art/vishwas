"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { User, Mail, Phone, Lock, UserPlus, ShieldCheck, Eye, EyeOff, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";

export default function RegisterPage() {
  const router = useRouter();
  const { signup } = useAuth();
  const { t } = useI18n();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const passwordsMatch = password === confirmPassword;
  const canSubmit = name && email && password && password.length >= 6 && passwordsMatch;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError("");
    setIsLoading(true);

    try {
      await signup({ name, email, phone: phone || undefined, password });
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("auth.register.failed"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center py-12 px-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md"
      >
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-accent/10 flex items-center justify-center">
            <ShieldCheck size={32} className="text-accent" />
          </div>
          <h1 className="font-display text-3xl font-bold text-text-primary mb-2">
            {t("auth.register.title")}
          </h1>
          <p className="text-text-secondary">
            {t("auth.register.subtitle")}
          </p>
        </div>

        {/* Register form */}
        <Card variant="glass" padding="lg">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 p-3 rounded-xl bg-danger/10 border border-danger/20"
              >
                <AlertCircle size={16} className="text-danger shrink-0" />
                <p className="text-sm text-danger">{error}</p>
              </motion.div>
            )}

            <Input
              inputSize="lg"
              label={t("auth.register.nameLabel")}
              placeholder={t("auth.register.namePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              icon={<User size={18} />}
              required
            />

            <Input
              inputSize="lg"
              label={t("auth.login.emailLabel")}
              type="email"
              placeholder={t("auth.login.emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              icon={<Mail size={18} />}
              required
            />

            <Input
              inputSize="lg"
              label={t("auth.register.phoneLabel")}
              type="tel"
              placeholder={t("auth.register.phonePlaceholder")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              icon={<Phone size={18} />}
            />

            <div className="relative">
              <Input
                inputSize="lg"
                label={t("auth.login.passwordLabel")}
                type={showPassword ? "text" : "password"}
                placeholder={t("auth.register.passPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                icon={<Lock size={18} />}
                required
                hint={password && password.length < 6 ? t("auth.register.passHint") : undefined}
              />
              <button
                type="button"
                aria-label={showPassword ? t("auth.login.hidePass") : t("auth.login.showPass")}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-9 p-1 text-text-muted hover:text-text-primary transition-colors"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            <Input
              inputSize="lg"
              label={t("auth.register.confirmLabel")}
              type="password"
              placeholder={t("auth.register.confirmPlaceholder")}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              icon={<Lock size={18} />}
              required
              hint={confirmPassword && !passwordsMatch ? t("auth.register.mismatch") : undefined}
            />

            <Button
              type="submit"
              size="xl"
              loading={isLoading}
              disabled={!canSubmit}
              icon={<UserPlus size={20} />}
              className="w-full"
            >
              {t("auth.register.submitBtn")}
            </Button>
          </form>
        </Card>

        {/* Footer */}
        <div className="text-center mt-6">
          <p className="text-sm text-text-secondary">
            {t("auth.register.hasAccount")}{" "}
            <Link href="/login" className="text-accent font-semibold hover:underline">
              {t("auth.register.signIn")}
            </Link>
          </p>
          <p className="text-xs text-text-muted mt-2">
            {t("auth.login.anonPrefix")}{" "}
            <Link href="/submit" className="text-accent hover:underline">
              {t("auth.login.anonLink")}
            </Link>{" "}
            {t("auth.login.anonSuffix")}
          </p>
        </div>
      </motion.div>
    </div>
  );
}
