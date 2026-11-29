"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useScroll, useTransform, useSpring, type MotionValue } from "framer-motion";
import {
  Mic,
  Search,
  ShieldCheck,
  Users,
  ArrowRight,
  Headphones,
  Brain,
  BarChart3,
  FileCheck,
  Eye,
  Megaphone,
  Target,
  Globe,
  Heart,
  Puzzle,
  Settings,
  Hammer,
  CheckCircle2,
  PlayCircle,
  ClipboardCheck,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { MaterialCard } from "@/components/ui/MaterialCard";
import { ImpactSection } from "@/components/ui/ImpactSection";
import { HeroParticles } from "@/components/ui/HeroParticles";
import { useI18n } from "@/lib/i18n/I18nContext";
import { Testimonials } from "@/components/ui/Testimonials";

/* ============================================
   LANDING PAGE — SocialImpact-Inspired
   ============================================ */

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
};

const stagger = {
  animate: { transition: { staggerChildren: 0.1 } },
};

const heroStats = [
  { icon: Users, value: "12,450+", labelKey: "home.hero.statCitizens", circled: false },
  { icon: ClipboardCheck, value: "8,320+", labelKey: "home.hero.statResolved", circled: false },
  { icon: Zap, value: "92%", labelKey: "home.hero.statRate", circled: true },
] as const;

/* --- Services Data --- */
const services = [
  {
    id: "service.voice",
    icon: Headphones,
  },
  {
    id: "service.ai",
    icon: Brain,
  },
  {
    id: "service.monitor",
    icon: BarChart3,
  },
  {
    id: "service.verify",
    icon: FileCheck,
  },
  {
    id: "service.transparent",
    icon: Eye,
  },
  {
    id: "service.commval",
    icon: Megaphone,
  },
];

/* --- Sectors Data --- */
const sectors = [
  { image: "/sectors/water.png", key: "sector.water" },
  { image: "/sectors/roads.png", key: "sector.roads" },
  { image: "/sectors/safety.png", key: "sector.safety" },
  { image: "/sectors/corruption.png", key: "sector.corruption" },
  { image: "/sectors/ration.png", key: "sector.ration" },
  { image: "/sectors/healthcare.png", key: "sector.healthcare" },
  { image: "/sectors/governance.png", key: "sector.governance" },
  { image: "/sectors/electricity.png", key: "sector.electricity" },
  { image: "/sectors/waste.png", key: "sector.waste" },
  { image: "/sectors/emergency.png", key: "sector.emergency" },
  { image: "/sectors/education.png", key: "sector.education" },
  { image: "/sectors/welfare.png", key: "sector.welfare" },
] as const;

/* --- Guiding Principles Data --- */
const principles = [
  { icon: Target, key: "principle.1", imageSrc: "/sectors/governance.png" },
  { icon: ShieldCheck, key: "principle.2", imageSrc: "/sectors/safety.png" },
  { icon: Globe, key: "principle.3", imageSrc: "/sectors/welfare.png" },
  { icon: Puzzle, key: "principle.4", imageSrc: "/sectors/roads.png" },
  { icon: Settings, key: "principle.5", imageSrc: "/sectors/electricity.png" },
  { icon: Heart, key: "principle.6", imageSrc: "/sectors/healthcare.png" },
] as const;

/* ============================================
   SECTORS SECTION COMPONENT — Image + Hover Popup
   ============================================ */

function SectorsSection() {
  const { t } = useI18n();
  const [activeSector, setActiveSector] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <section className="py-24 px-4">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mb-16"
        >
          <p className="text-sm font-semibold uppercase tracking-widest text-accent mb-3">{t("sectors.label")}</p>
          <h2 className="font-display text-3xl md:text-5xl font-bold text-text-primary max-w-3xl">
            {t("sectors.title") || "Issues we address across communities"}
          </h2>
        </motion.div>

        <div ref={containerRef} className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
          {sectors.map((sector, i) => {
            const label = t(sector.key);
            const description = t(`${sector.key}.desc`);
            return (
            <motion.div
              key={sector.key}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.04, duration: 0.4 }}
              className="relative group cursor-pointer text-center"
              onMouseEnter={() => setActiveSector(i)}
              onMouseLeave={() => setActiveSector(null)}
            >
              {/* Image card */}
              <div className="relative w-full aspect-square rounded-2xl border border-border overflow-hidden mb-3 transition-all duration-300 group-hover:border-accent group-hover:shadow-lg">
                <img
                  src={sector.image}
                  alt={label}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
                {/* Dark overlay on hover */}
                <div className="absolute inset-0 bg-accent/0 group-hover:bg-accent/20 transition-colors duration-300" />
              </div>

              {/* Label */}
              <p className="text-sm font-medium text-text-primary group-hover:text-accent transition-colors duration-200">
                {label}
              </p>

              {/* Hover Popup */}
              <AnimatePresence>
                {activeSector === i && (
                  <motion.div
                    initial={{ opacity: 0, y: i >= 6 ? -10 : 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: i >= 6 ? -10 : 10, scale: 0.95 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className={`absolute z-50 left-1/2 -translate-x-1/2 w-72 sm:w-80 ${i >= 6 ? "bottom-full mb-3" : "top-full mt-3"
                      }`}
                  >
                    <div className="bg-bg-elevated rounded-2xl shadow-xl border border-border overflow-hidden">
                      {/* Popup image */}
                      <div className="h-40 w-full overflow-hidden">
                        <img
                          src={sector.image}
                          alt={label}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      {/* Popup content */}
                      <div className="p-5">
                        <h4 className="font-display text-base font-bold text-text-primary mb-2">
                          {label}
                        </h4>
                        <p className="text-sm text-text-secondary leading-relaxed">
                          {description}
                        </p>
                      </div>

                      {/* Arrow pointer — top for downward popup, bottom for upward popup */}
                      {i >= 6 ? (
                        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-bg-elevated border-r border-b border-border rotate-45" />
                      ) : (
                        <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-bg-elevated border-l border-t border-border rotate-45" />
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ============================================
   WORKFLOW SECTION COMPONENT — Snake Path with Scroll Animation
   ============================================ */

function SnakeConnector({ scrollProgress }: { scrollProgress: MotionValue<number> }) {
  const pathLength = useSpring(scrollProgress, { stiffness: 100, damping: 30 });

  return (
    <svg
      className="absolute left-1/2 -translate-x-1/2 top-0 w-full h-full pointer-events-none hidden md:block"
      viewBox="0 0 800 1800"
      fill="none"
      preserveAspectRatio="xMidYMid meet"
      style={{ zIndex: 0 }}
    >
      {/* Glow filter */}
      <defs>
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="pathGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2F4F3F" stopOpacity="0.8" />
          <stop offset="50%" stopColor="#6E8B4A" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#2F4F3F" stopOpacity="0.8" />
        </linearGradient>
      </defs>

      {/* Background track */}
      <motion.path
        d="M 400 0
           C 400 120, 680 120, 680 300
           C 680 480, 120 480, 120 660
           C 120 840, 680 840, 680 1020
           C 680 1200, 120 1200, 120 1380
           C 120 1560, 400 1560, 400 1800"
        stroke="#D5D0C8"
        strokeWidth="3"
        strokeDasharray="8 8"
        fill="none"
        opacity={0.5}
      />

      {/* Animated path */}
      <motion.path
        d="M 400 0
           C 400 120, 680 120, 680 300
           C 680 480, 120 480, 120 660
           C 120 840, 680 840, 680 1020
           C 680 1200, 120 1200, 120 1380
           C 120 1560, 400 1560, 400 1800"
        stroke="url(#pathGrad)"
        strokeWidth="3.5"
        fill="none"
        filter="url(#glow)"
        style={{
          pathLength: pathLength,
        }}
        strokeLinecap="round"
      />
    </svg>
  );
}

function WorkflowSection() {
  const { t } = useI18n();
  const sectionRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  const smoothProgress = useTransform(scrollYProgress, [0.1, 0.85], [0, 1]);

  const steps = [
    {
      id: 1,
      label: t("workflow.step1.label"),
      desc: t("workflow.step1.desc"),
      icon: Mic,
      detail: t("workflow.step1.detail"),
      color: "from-accent/10 to-accent/5",
      borderColor: "border-accent/20 hover:border-accent/40",
      iconBg: "bg-accent/10 text-accent",
    },
    {
      id: 2,
      label: t("workflow.step2.label"),
      desc: t("workflow.step2.desc"),
      icon: Users,
      detail: t("workflow.step2.detail"),
      color: "from-olive/10 to-olive/5",
      borderColor: "border-olive/20 hover:border-olive/40",
      iconBg: "bg-olive/10 text-olive",
    },
    {
      id: 3,
      label: t("workflow.step3.label"),
      desc: t("workflow.step3.desc"),
      icon: Brain,
      detail: t("workflow.step3.detail"),
      color: "from-sky-500/10 to-sky-500/5",
      borderColor: "border-sky-500/20 hover:border-sky-500/40",
      iconBg: "bg-sky-500/10 text-sky-600",
    },
    {
      id: 4,
      label: t("workflow.step4.label"),
      desc: t("workflow.step4.desc"),
      icon: Hammer,
      detail: t("workflow.step4.detail"),
      color: "from-amber-500/10 to-amber-500/5",
      borderColor: "border-amber-500/20 hover:border-amber-500/40",
      iconBg: "bg-amber-500/10 text-amber-600",
    },
    {
      id: 5,
      label: t("workflow.step5.label"),
      desc: t("workflow.step5.desc"),
      icon: ShieldCheck,
      detail: t("workflow.step5.detail"),
      color: "from-emerald-500/10 to-emerald-500/5",
      borderColor: "border-emerald-500/20 hover:border-emerald-500/40",
      iconBg: "bg-emerald-500/10 text-emerald-600",
    },
    {
      id: 6,
      label: t("workflow.step6.label"),
      desc: t("workflow.step6.desc"),
      icon: CheckCircle2,
      detail: t("workflow.step6.detail"),
      color: "from-accent/10 to-accent/5",
      borderColor: "border-accent/20 hover:border-accent/40",
      iconBg: "bg-accent/10 text-accent",
    },
  ];

  return (
    <section ref={sectionRef} className="py-24 md:py-32 px-4 bg-bg-surface/50 border-y border-border relative overflow-hidden">
      {/* Subtle background pattern */}
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, #2F4F3F 1px, transparent 0)`,
          backgroundSize: '40px 40px'
        }}
      />

      <div className="max-w-5xl mx-auto relative">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-20 md:mb-24 relative z-10"
        >
          <Badge variant="accent" size="sm" className="mb-4">
            <ShieldCheck size={14} /> {t("workflow.badge")}
          </Badge>
          <h2 className="font-display text-3xl md:text-5xl font-bold text-text-primary mb-4">
            {t("workflow.title")}
          </h2>
          <p className="text-text-secondary max-w-xl mx-auto leading-relaxed">
            {t("workflow.subtitle")}
          </p>
        </motion.div>

        {/* Snake path container */}
        <div className="relative" style={{ minHeight: steps.length * 300 }}>
          {/* SVG Snake Path — Desktop only */}
          <SnakeConnector scrollProgress={smoothProgress} />

          {/* Step Cards */}
          <div className="relative z-10 space-y-16 md:space-y-24">
            {steps.map((step, i) => {
              const Icon = step.icon;
              const isLeft = i % 2 === 0;

              return (
                <motion.div
                  key={step.id}
                  initial={{ opacity: 0, y: 40, x: isLeft ? -30 : 30 }}
                  whileInView={{ opacity: 1, y: 0, x: 0 }}
                  viewport={{ once: true, margin: "-80px" }}
                  transition={{
                    duration: 0.6,
                    ease: [0.16, 1, 0.3, 1],
                    delay: 0.1,
                  }}
                  className={`flex ${isLeft ? "md:justify-start" : "md:justify-end"} justify-center`}
                >
                  <div
                    className={`relative max-w-md w-full group`}
                  >
                    {/* Step number badge - positioned at the center-facing edge */}
                    <div
                      className={`absolute top-6 z-20 w-10 h-10 rounded-full bg-accent text-white text-sm font-bold flex items-center justify-center shadow-lg shadow-accent/25 ring-4 ring-bg-surface ${isLeft ? "md:-right-5 -right-2" : "md:-left-5 -left-2"
                        }`}
                    >
                      {step.id}
                    </div>

                    {/* Card */}
                    <div
                      className={`bg-gradient-to-br ${step.color} backdrop-blur-sm rounded-2xl border ${step.borderColor} p-6 md:p-8 transition-all duration-300 hover:shadow-xl hover:shadow-black/5 hover:-translate-y-1`}
                    >
                      {/* Icon + Label row */}
                      <div className="flex items-center gap-4 mb-4">
                        <div className={`w-14 h-14 rounded-xl ${step.iconBg} flex items-center justify-center transition-transform duration-300 group-hover:scale-110`}>
                          <Icon size={26} />
                        </div>
                        <div>
                          <h3 className="font-display text-xl font-bold text-text-primary">
                            {step.label}
                          </h3>
                          <p className="text-xs font-medium text-text-muted tracking-wide uppercase">
                            {step.detail}
                          </p>
                        </div>
                      </div>

                      {/* Description */}
                      <p className="text-sm text-text-secondary leading-relaxed">
                        {step.desc}
                      </p>

                      {/* Subtle bottom accent bar */}
                      <div className="mt-5 h-1 w-12 rounded-full bg-accent/20 group-hover:w-20 group-hover:bg-accent/40 transition-all duration-500" />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Bottom CTA */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mt-16 md:mt-20 relative z-10"
        >
          <Link href="/submit">
            <Button size="lg" icon={<Mic size={20} />} className="rounded-full px-8 shadow-lg shadow-accent/20 hover:shadow-accent/40 transition-all hover:-translate-y-1">
              {t("workflow.cta")}
            </Button>
          </Link>
        </motion.div>
      </div>
    </section>
  );
}

export default function Home() {
  const { t } = useI18n();
  const [activeService, setActiveService] = useState<string | null>(null);

  return (
    <div className="relative overflow-hidden">

      {/* ===== HERO ===== */}
      <section className="hero-section relative min-h-[100svh] flex flex-col pt-16 px-4 sm:px-6 lg:px-8 overflow-hidden transition-colors duration-300">
        <HeroParticles />

        {/* Ambient Left Glow */}
        <div className="hero-glow absolute inset-0 z-0 pointer-events-none" />

        {/* Right-Anchored Community Photo with Feathered Alpha Mask */}
        <div className="hero-photo-wrap absolute inset-y-0 right-0 w-full md:w-[68%] lg:w-[66%] z-0 pointer-events-none">
          <img
            src="/hero_bg.png"
            alt={t("home.hero.bgAlt")}
            className="hero-photo w-full h-full object-cover object-[center_24%] transition-all duration-300"
          />
          <div className="hero-veil absolute inset-0" />
        </div>

        {/* Full-Width Seamless Horizontal & Vertical Gradient Scrims */}
        <div className="hero-scrim-left absolute inset-0 z-[1] pointer-events-none" />
        <div className="hero-scrim-bottom absolute inset-x-0 bottom-0 h-32 z-[1] pointer-events-none" />
        <div className="hero-scrim-top absolute inset-x-0 top-0 h-20 z-[1] pointer-events-none" />

        <div className="max-w-7xl mx-auto w-full relative z-10 flex-1 flex flex-col md:flex-row md:justify-between gap-10 md:gap-8 py-8 md:pt-4 md:pb-16">
          <motion.div
            className="w-full md:w-[54%] max-w-2xl md:my-auto"
            initial="initial"
            animate="animate"
            variants={stagger}
          >
            <motion.div variants={fadeUp} className="mb-5">
              <span className="hero-badge inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium border backdrop-blur-sm transition-colors duration-300">
                <ShieldCheck size={15} className="hero-badge-icon shrink-0" />
                {t("home.hero.badge")}
              </span>
            </motion.div>

            <motion.h1
              variants={fadeUp}
              className="font-display text-4xl sm:text-5xl lg:text-[4.5rem] xl:text-[4.85rem] font-bold leading-[1.05] tracking-tight mb-5"
            >
              <span className="hero-headline-primary">{t("home.hero.speak")}</span>
              <br />
              <span className="hero-headline-primary">{t("home.hero.stay")}</span>
              <br />
              <span className="hero-headline-accent">{t("home.hero.see")}</span>
            </motion.h1>

            <motion.p
              variants={fadeUp}
              className="hero-tagline text-sm sm:text-base lg:text-[1.125rem] max-w-xl mb-8 leading-relaxed"
            >
              {t("home.hero.tagline")}
            </motion.p>

            {/* Primary & Secondary CTAs */}
            <motion.div
              variants={fadeUp}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5"
            >
              <Link
                href="/submit"
                className="hero-cta-primary w-full sm:w-auto inline-flex items-center justify-center gap-2.5 h-12 sm:h-13 px-8 rounded-full text-base font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
              >
                <Mic size={18} className="shrink-0" />
                <span>{t("home.hero.ctaPrimary")}</span>
              </Link>
              <Link
                href="/track"
                className="hero-cta-secondary w-full sm:w-auto inline-flex items-center justify-center gap-2.5 h-12 sm:h-13 px-8 rounded-full border text-base font-medium backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
              >
                <Search size={18} className="hero-cta-secondary-icon shrink-0" />
                <span>{t("home.hero.ctaSecondary")}</span>
              </Link>
            </motion.div>

            {/* Demo Walkthrough Link */}
            <motion.div variants={fadeUp} className="mt-7 flex items-center">
              <Link
                href="/demo"
                className="hero-demo-link group inline-flex items-center gap-3 transition-all py-1 pr-4 rounded-full"
              >
                <div className="hero-demo-circle w-9 h-9 rounded-full border flex items-center justify-center group-hover:scale-105 transition-all duration-300 shadow-sm">
                  <PlayCircle size={18} className="hero-demo-icon" />
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="hero-demo-title font-semibold transition-colors">
                    {t("home.hero.demoTitle")}
                  </span>
                  <span className="hero-demo-dot">•</span>
                  <span className="hero-demo-sub text-xs sm:text-sm">
                    {t("home.hero.demoSub")}
                  </span>
                  <ArrowRight size={14} className="hero-demo-arrow group-hover:translate-x-1 transition-all" />
                </div>
              </Link>
            </motion.div>
          </motion.div>

          {/* Bottom-Right Floating Stats Bar */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="w-full md:w-auto md:shrink-0 md:self-end md:mb-8"
          >
            <div className="hero-stats-card border backdrop-blur-xl rounded-2xl px-5 py-4 sm:px-6 sm:py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 transition-colors duration-300">
              {heroStats.map((stat, idx) => {
                const StatIcon = stat.icon;
                return (
                  <div
                    key={stat.labelKey}
                    className={`hero-stats-item flex items-center gap-3 ${idx === 0 ? "sm:pr-5 lg:pr-6" : idx === 1 ? "sm:px-5 lg:px-6" : "sm:pl-5 lg:pl-6"}`}
                  >
                    {stat.circled ? (
                      <div className="hero-stats-circled w-8 h-8 rounded-full border-2 flex items-center justify-center shrink-0">
                        <StatIcon size={15} className="hero-stats-icon fill-current" />
                      </div>
                    ) : (
                      <StatIcon size={24} className="hero-stats-icon shrink-0" strokeWidth={1.75} />
                    )}
                    <div>
                      <div className="hero-stats-value font-display text-lg sm:text-xl font-bold leading-tight">
                        {stat.value}
                      </div>
                      <div className="hero-stats-label text-xs whitespace-nowrap">
                        {t(stat.labelKey)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ===== SERVICES — Interactive List (socialimpact.com-inspired) ===== */}
      <section className="py-24 px-4 bg-bg-surface border-y border-border">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-16"
          >
            <p className="text-sm font-semibold uppercase tracking-widest text-accent mb-3">{t("services.label")}</p>
            <h2 className="font-display text-3xl md:text-5xl font-bold text-text-primary max-w-3xl">
              {t("services.heading")}
            </h2>
          </motion.div>

          <div className="grid lg:grid-cols-2 gap-0 border-t border-border">
            {services.map((service, i) => {
              const Icon = service.icon;
              const isActive = activeService === service.id;
              return (
                <motion.div
                  key={service.id}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.05 }}
                  className={`group border-b border-border cursor-pointer transition-colors duration-300 ${i % 2 === 0 ? "lg:border-r" : ""} ${isActive ? "bg-accent/5" : "hover:bg-bg-hover/60"}`}
                  onMouseEnter={() => setActiveService(service.id)}
                  onMouseLeave={() => setActiveService(null)}
                >
                  <div className="p-8 md:p-10">
                    <div className="flex items-start gap-5">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-300 ${isActive ? "bg-accent text-white" : "bg-accent/10 text-accent"}`}>
                        <Icon size={24} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-display text-xl font-semibold text-text-primary mb-2 group-hover:text-accent transition-colors">
                          {t(service.id)}
                        </h3>

                        <AnimatePresence>
                          {isActive && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                              className="overflow-hidden"
                            >
                              <p className="text-text-secondary leading-relaxed mb-4">
                                {t(`${service.id}.desc`)}
                              </p>
                              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent group-hover:gap-2.5 transition-all">
                                {t("services.learn")} <ArrowRight size={14} />
                              </span>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      <ArrowRight
                        size={20}
                        className={`shrink-0 mt-1 transition-all duration-300 ${isActive ? "text-accent translate-x-1" : "text-text-muted"}`}
                      />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ===== SECTORS — Image Grid with Hover Popup ===== */}
      <SectorsSection />

      {/* ===== IMPACT STATS ===== */}
      <ImpactSection />

      <WorkflowSection />

      {/* ===== GUIDING PRINCIPLES — Color-coded Icon Grid (socialimpact.com-inspired) ===== */}
      <section className="py-24 px-4">
        <div className="max-w-7xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-16"
          >
            <p className="text-sm font-semibold uppercase tracking-widest text-accent mb-3">{t("principles.label")}</p>
            <h2 className="font-display text-3xl md:text-5xl font-bold text-text-primary max-w-4xl">
              {t("principles.heading")}
            </h2>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8 md:gap-x-8 md:gap-y-12">
            {principles.map((principle, i) => (
              <motion.div
                key={principle.key}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08, duration: 0.5 }}
                className="w-full flex"
              >
                <MaterialCard
                  title={t(`${principle.key}.title`)}
                  subtitle={t(`${principle.key}.subtitle`)}
                  description={t(`${principle.key}.desc`)}
                  imageSrc={principle.imageSrc}
                />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== FINAL CTA ===== */}
      <section className="py-24 px-4 bg-accent/5 border-t border-border">
        <div className="max-w-3xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <ShieldCheck size={48} className="text-accent mx-auto mb-6" />
            <h2 className="font-display text-4xl md:text-5xl font-bold text-text-primary mb-6">
              {t("cta.title")}
            </h2>
            <p className="text-lg md:text-xl text-text-secondary mb-10 max-w-2xl mx-auto leading-relaxed">
              {t("cta.desc")}
            </p>
            <Link href="/submit">
              <Button size="xl" icon={<Mic size={22} />}>
                {t("cta.btn")}
              </Button>
            </Link>
          </motion.div>
        </div>
      </section>

      <Testimonials />

    </div>
  );
}
