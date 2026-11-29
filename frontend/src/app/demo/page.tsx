"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { Mic, ShieldCheck, Search, CheckCircle2, ArrowLeft, Play } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n/I18nContext";

export default function DemoPage() {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-bg-primary pb-20">
      {/* Immersive Video Header */}
      <div className="relative w-full bg-black">
        <div className="absolute top-6 left-6 z-50">
          <Link href="/" className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-white/90 hover:text-white transition-all border border-white/10">
            <ArrowLeft size={18} />
            <span className="font-medium text-sm">{t("common.backToHome")}</span>
          </Link>
        </div>

        <div className="max-w-6xl mx-auto w-full aspect-video relative group">
          <video 
            className="w-full h-full object-contain bg-black"
            controls
            autoPlay
            muted
            playsInline
            poster="/demo_thumb.png"
            src="/20260429-2213-20.8214360.mp4"
          >
            {t("demo.videoUnsupported")}
          </video>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 mt-16">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-12 text-center">
          <h1 className="font-display text-4xl sm:text-5xl font-bold mb-4 text-text-primary">{t("demo.title")}</h1>
          <p className="text-lg text-text-secondary max-w-2xl mx-auto">
            {t("demo.subtitle")}
          </p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ delay: 0.2 }} 
          className="grid sm:grid-cols-2 gap-6 mb-16"
        >
          <div className="p-8 bg-bg-surface rounded-3xl flex flex-col items-start gap-4 border border-border shadow-sm hover:shadow-md hover:border-accent/40 transition-all">
            <div className="w-14 h-14 rounded-2xl bg-accent/10 flex items-center justify-center shrink-0">
              <Mic size={26} className="text-accent" />
            </div>
            <div>
              <p className="font-display font-bold text-xl mb-2 text-text-primary">{t("demo.step1.title")}</p>
              <p className="text-text-secondary leading-relaxed">{t("demo.step1.desc")}</p>
            </div>
          </div>
          
          <div className="p-8 bg-bg-surface rounded-3xl flex flex-col items-start gap-4 border border-border shadow-sm hover:shadow-md hover:border-accent/40 transition-all">
            <div className="w-14 h-14 rounded-2xl bg-accent/10 flex items-center justify-center shrink-0">
              <ShieldCheck size={26} className="text-accent" />
            </div>
            <div>
              <p className="font-display font-bold text-xl mb-2 text-text-primary">{t("demo.step2.title")}</p>
              <p className="text-text-secondary leading-relaxed">{t("demo.step2.desc")}</p>
            </div>
          </div>
          
          <div className="p-8 bg-bg-surface rounded-3xl flex flex-col items-start gap-4 border border-border shadow-sm hover:shadow-md hover:border-accent/40 transition-all">
            <div className="w-14 h-14 rounded-2xl bg-accent/10 flex items-center justify-center shrink-0">
              <Search size={26} className="text-accent" />
            </div>
            <div>
              <p className="font-display font-bold text-xl mb-2 text-text-primary">{t("demo.step3.title")}</p>
              <p className="text-text-secondary leading-relaxed">{t("demo.step3.desc")}</p>
            </div>
          </div>
          
          <div className="p-8 bg-bg-surface rounded-3xl flex flex-col items-start gap-4 border border-border shadow-sm hover:shadow-md hover:border-accent/40 transition-all">
            <div className="w-14 h-14 rounded-2xl bg-accent/10 flex items-center justify-center shrink-0">
              <CheckCircle2 size={26} className="text-accent" />
            </div>
            <div>
              <p className="font-display font-bold text-xl mb-2 text-text-primary">{t("demo.step4.title")}</p>
              <p className="text-text-secondary leading-relaxed">{t("demo.step4.desc")}</p>
            </div>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0 }} 
          animate={{ opacity: 1 }} 
          transition={{ delay: 0.4 }} 
          className="text-center bg-accent/5 border border-accent/20 rounded-3xl p-10"
        >
          <h2 className="font-display text-2xl font-bold mb-3 text-text-primary">{t("demo.ctaTitle")}</h2>
          <p className="text-text-secondary mb-8">{t("demo.ctaDesc")}</p>
          <Link href="/submit">
            <Button size="xl" className="shadow-[0_8px_30px_rgb(var(--accent-rgb),0.3)] hover:shadow-[0_8px_30px_rgb(var(--accent-rgb),0.5)] transition-all hover:-translate-y-1 rounded-full px-8">
              <Mic size={20} className="mr-2" />
              {t("demo.ctaBtn")}
            </Button>
          </Link>
        </motion.div>
      </div>
    </div>
  );
}
