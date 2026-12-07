"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Heart, Search, PlusCircle, ShieldCheck, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { FundraiserFeed } from "@/components/support/FundraiserFeed";
import { CreateFundraiserForm } from "@/components/support/CreateFundraiserForm";
import { CharityFundFeed } from "@/components/support/CharityFundFeed";
import { MyDonationsTab } from "@/components/support/MyDonationsTab";
import { useI18n } from "@/lib/i18n/I18nContext";

type Tab = "explore" | "charity" | "my-donations" | "create";

export default function SupportPage() {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<Tab>("explore");
  const [donationRefreshKey, setDonationRefreshKey] = useState(0);

  return (
    <div className="min-h-screen bg-bg-main pt-24 pb-16 px-4">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-10"
        >
          <Badge variant="accent" size="sm" className="mb-4">
            <Heart size={14} className="mr-1" /> {t("support.badge")}
          </Badge>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-text-primary mb-4">
            {t("support.title")}
          </h1>
          <p className="text-lg text-text-secondary max-w-2xl mx-auto">
            {t("support.subtitle")}
          </p>
        </motion.div>

        {/* Tab Navigation */}
        <div className="flex justify-center mb-10">
          <div className="bg-bg-surface p-1.5 rounded-2xl inline-flex flex-wrap justify-center gap-1 shadow-sm border border-border">
            <button
              onClick={() => setActiveTab("explore")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium transition-all ${activeTab === "explore"
                  ? "bg-bg-elevated text-accent shadow-sm border border-border/50"
                  : "text-text-secondary hover:text-text-primary hover:bg-bg-elevated"
                }`}
            >
              <Search size={18} />
              {t("support.tab.explore")}
            </button>
            <button
              onClick={() => setActiveTab("charity")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium transition-all ${activeTab === "charity"
                  ? "bg-bg-elevated text-accent shadow-sm border border-border/50"
                  : "text-text-secondary hover:text-text-primary hover:bg-bg-elevated"
                }`}
            >
              <Heart size={18} />
              {t("support.tab.charity")}
            </button>
            <button
              onClick={() => setActiveTab("my-donations")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium transition-all ${activeTab === "my-donations"
                  ? "bg-bg-elevated text-accent shadow-sm border border-border/50"
                  : "text-text-secondary hover:text-text-primary hover:bg-bg-elevated"
                }`}
            >
              <Receipt size={18} />
              {t("support.tab.myDonations")}
            </button>
            <button
              onClick={() => setActiveTab("create")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium transition-all ${activeTab === "create"
                  ? "bg-bg-elevated text-accent shadow-sm border border-border/50"
                  : "text-text-secondary hover:text-text-primary hover:bg-bg-elevated"
                }`}
            >
              <PlusCircle size={18} />
              {t("support.tab.create")}
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="min-h-[500px]">
          <AnimatePresence mode="wait">
            {activeTab === "explore" && (
              <motion.div
                key="explore"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
              >
                <div className="mb-6 max-w-4xl mx-auto flex items-center gap-2 text-sm text-text-secondary bg-success/10 text-success px-4 py-3 rounded-xl">
                  <ShieldCheck size={18} className="shrink-0" />
                  <p>{t("support.upiNotice")}</p>
                </div>
                <FundraiserFeed
                  onCreateClick={() => setActiveTab("create")}
                  onDonationSuccess={() => setDonationRefreshKey((k) => k + 1)}
                />
              </motion.div>
            )}

            {activeTab === "charity" && (
              <motion.div
                key="charity"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
              >
                <div className="mb-6 max-w-4xl mx-auto flex items-center gap-2 text-sm text-text-secondary bg-accent/10 text-accent px-4 py-3 rounded-xl">
                  <ShieldCheck size={18} className="shrink-0" />
                  <p>{t("support.charityNotice")}</p>
                </div>
                <CharityFundFeed
                  onCreateClick={() => setActiveTab("create")}
                  onDonationSuccess={() => setDonationRefreshKey((k) => k + 1)}
                />
              </motion.div>
            )}

            {activeTab === "my-donations" && (
              <motion.div
                key="my-donations"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2 }}
              >
                <MyDonationsTab refreshKey={donationRefreshKey} />
              </motion.div>
            )}

            {activeTab === "create" && (
              <motion.div
                key="create"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2 }}
              >
                <CreateFundraiserForm onSuccess={() => setActiveTab("my-donations")} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
