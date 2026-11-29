"use client";

import { FundraiserFeed } from "./FundraiserFeed";
import { useI18n } from "@/lib/i18n/I18nContext";

export function CharityFundFeed({ onCreateClick }: { onCreateClick?: () => void }) {
  const { t } = useI18n();
  return (
    <FundraiserFeed
      categoryFilter="community"
      onCreateClick={onCreateClick}
      emptyTitle={t("support.charity.emptyTitle")}
      emptyDescription={t("support.charity.emptyDesc")}
    />
  );
}
