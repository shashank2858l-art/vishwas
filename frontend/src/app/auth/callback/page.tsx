"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/auth/AuthContext";
import { Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";

export default function AuthCallbackPage() {
  const router = useRouter();
  const { googleLogin } = useAuth();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function handleCallback() {
      try {
        const params = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const oauthError = params.get("error_description") || hashParams.get("error_description") || params.get("error") || hashParams.get("error");
        if (oauthError) {
          throw new Error(oauthError);
        }

        const code = params.get("code");
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
        }

        // Supabase will automatically parse the #access_token from the URL
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) throw sessionError;
        
        if (!session) {
          throw new Error("NO_SESSION");
        }

        // Use AuthContext to ensure React state updates immediately
        await googleLogin(session.access_token);
        
        // Use window.location.href instead of router.push for OAuth callbacks 
        // to ensure a completely fresh app state and prevent stale layouts
        window.location.href = "/";
        
      } catch (err) {
        console.error("Auth callback error:", err);
        const msg = err instanceof Error ? err.message : "";
        setError(msg === "NO_SESSION" ? t("auth.callback.noSession") : (msg || t("auth.callback.failedDefault")));
        setTimeout(() => router.push("/login"), 3000);
      }
    }

    handleCallback();
  }, [googleLogin, router, t]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      {error ? (
        <div className="text-center p-6 bg-danger/10 text-danger rounded-xl border border-danger/20 max-w-md">
          <h2 className="font-bold text-lg mb-2">{t("auth.callback.failedTitle")}</h2>
          <p className="text-sm">{error}</p>
          <p className="text-xs mt-4 opacity-80">{t("auth.callback.redirecting")}</p>
        </div>
      ) : (
        <div className="text-center flex flex-col items-center gap-4">
          <Loader2 size={32} className="animate-spin text-accent" />
          <p className="text-text-secondary font-medium">{t("auth.callback.completing")}</p>
        </div>
      )}
    </div>
  );
}
