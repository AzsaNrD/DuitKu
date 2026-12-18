"use client";

import { useMemo } from "react";
import {
  RecurringClient,
  type RecurringGuestActions,
} from "@/app/(app)/recurring/recurring-client";
import { computeWalletsWithBalances, useGuestData } from "@/lib/guest-store";
import {
  computeRecurringRules,
  createGuestRecurring,
  deleteGuestRecurring,
  toggleGuestRecurring,
  updateGuestRecurring,
} from "@/lib/guest/recurring";

const actions: RecurringGuestActions = {
  createRecurring: createGuestRecurring,
  updateRecurring: updateGuestRecurring,
  toggleRecurring: toggleGuestRecurring,
  deleteRecurring: deleteGuestRecurring,
};

export default function GuestRecurringPage() {
  const data = useGuestData();
  const rules = useMemo(() => computeRecurringRules(data), [data]);
  const wallets = useMemo(() => computeWalletsWithBalances(data), [data]);

  return (
    <RecurringClient
      rules={rules}
      wallets={wallets}
      categories={data.categories}
      guest={actions}
    />
  );
}
