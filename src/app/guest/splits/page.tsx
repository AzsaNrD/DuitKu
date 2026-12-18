"use client";

import { useMemo } from "react";
import {
  SplitsClient,
  type SplitsActions,
} from "@/app/(app)/splits/splits-client";
import { todayString } from "@/lib/format";
import { computeWalletsWithBalances, useGuestData } from "@/lib/guest-store";
import {
  addGuestSplitPayment,
  computeSplits,
  createGuestSplit,
  deleteGuestSplit,
  deleteGuestSplitMember,
  deleteGuestSplitPayment,
  saveGuestSplitMember,
  splitGuestRemainingEqually,
  updateGuestSplit,
} from "@/lib/guest/splits";

const GUEST_ACTIONS: SplitsActions = {
  createSplit: createGuestSplit,
  updateSplit: updateGuestSplit,
  deleteSplit: deleteGuestSplit,
  saveSplitMember: saveGuestSplitMember,
  deleteSplitMember: deleteGuestSplitMember,
  splitRemainingEqually: splitGuestRemainingEqually,
  addSplitPayment: addGuestSplitPayment,
  deleteSplitPayment: deleteGuestSplitPayment,
};

export default function GuestSplitsPage() {
  const data = useGuestData();
  const bills = useMemo(() => computeSplits(data), [data]);
  const wallets = useMemo(() => computeWalletsWithBalances(data), [data]);
  const expenseCategories = useMemo(
    () =>
      // urut nama, seperti getUserCategories di versi akun
      data.categories
        .filter((c) => c.type === "expense")
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((c) => ({ id: c.id, name: c.name })),
    [data.categories]
  );

  return (
    <SplitsClient
      bills={bills}
      wallets={wallets.map((w) => ({ id: w.id, name: w.name }))}
      expenseCategories={expenseCategories}
      today={todayString()}
      guest={GUEST_ACTIONS}
    />
  );
}
