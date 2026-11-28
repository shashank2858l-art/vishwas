"use client";

import { FundraiserFeed } from "./FundraiserFeed";

export function CharityFundFeed({ onCreateClick }: { onCreateClick?: () => void }) {
  return (
    <FundraiserFeed
      categoryFilter="community"
      onCreateClick={onCreateClick}
      emptyTitle="No Active Charity Funds Yet"
      emptyDescription="Registered NGOs and verified community trusts can launch a Community & NGO Trust campaign here."
    />
  );
}
