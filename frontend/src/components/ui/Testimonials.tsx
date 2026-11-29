"use client";

import { Quote } from "lucide-react";
import { useI18n } from "@/lib/i18n/I18nContext";

export function Testimonials() {
  const { t } = useI18n();
  const testimonialsData = [
    {
      name: t("testimonials.1.name"),
      role: t("testimonials.1.role"),
      text: t("testimonials.1.text"),
    },
    {
      name: t("testimonials.2.name"),
      role: t("testimonials.2.role"),
      text: t("testimonials.2.text"),
    },
    {
      name: t("testimonials.3.name"),
      role: t("testimonials.3.role"),
      text: t("testimonials.3.text"),
    },
    {
      name: t("testimonials.4.name"),
      role: t("testimonials.4.role"),
      text: t("testimonials.4.text"),
    },
  ];
  // Duplicate array for infinite seamless looping
  const loopedTestimonials = [...testimonialsData, ...testimonialsData];

  return (
    <section className="py-12 bg-bg-primary border-t border-border overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 mb-8 text-center">
        <h2 className="font-display text-3xl font-bold text-text-primary mb-2">
          {t("testimonials.title")}
        </h2>
        <p className="text-sm text-text-secondary">
          {t("testimonials.subtitle")}
        </p>
      </div>

      <div className="relative w-full overflow-hidden flex items-center">
        {/* Left fade gradient */}
        <div className="absolute left-0 top-0 bottom-0 w-20 bg-gradient-to-r from-bg-primary to-transparent z-10 pointer-events-none" />
        
        {/* Infinite Marquee Track */}
        <div className="flex w-max animate-marquee hover:pause">
          {loopedTestimonials.map((item, idx) => (
            <div key={idx} className="w-[300px] md:w-[350px] mx-3 shrink-0">
              <div className="relative bg-bg-elevated border border-border p-5 rounded-lg shadow-sm h-full flex flex-col">
                
                {/* The "Tail" pointing to the author */}
                <div className="absolute -bottom-3 left-6 w-0 h-0 border-l-[12px] border-l-transparent border-t-[12px] border-t-[var(--color-bg-elevated)] border-r-[12px] border-r-transparent drop-shadow-sm z-10" />
                <div className="absolute -bottom-3.5 left-6 w-0 h-0 border-l-[12px] border-l-transparent border-t-[12px] border-t-[var(--color-border)] border-r-[12px] border-r-transparent z-0" />

                {/* Quote Icon */}
                <div className="absolute -top-4 -left-3 w-10 h-10 bg-accent rounded shadow-md flex items-center justify-center">
                  {/* Fold effect */}
                  <div className="absolute -top-2 left-0 w-0 h-0 border-b-[8px] border-b-[var(--color-accent-hover)] border-l-[10px] border-l-transparent" />
                  <Quote size={16} className="text-white" fill="currentColor" />
                </div>

                <p className="text-sm italic text-text-secondary mt-2 mb-4 flex-grow leading-relaxed">
                  &ldquo;{item.text}&rdquo;
                </p>
                
              </div>
              
              {/* Author Info below the bubble */}
              <div className="mt-5 ml-6">
                <span className="block text-sm font-bold text-text-primary">
                  {item.name}
                </span>
                <span className="block text-xs font-medium text-olive">
                  {item.role}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Right fade gradient */}
        <div className="absolute right-0 top-0 bottom-0 w-20 bg-gradient-to-l from-bg-primary to-transparent z-10 pointer-events-none" />
      </div>

      <style jsx>{`
        @keyframes marquee {
          0% {
            transform: translateX(0%);
          }
          100% {
            /* Since we duplicated the array exactly once, shifting by 50% resets seamlessly */
            transform: translateX(-50%);
          }
        }
        .animate-marquee {
          animation: marquee 30s linear infinite;
        }
        .pause:hover {
          animation-play-state: paused;
        }
      `}</style>
    </section>
  );
}
