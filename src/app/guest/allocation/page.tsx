"use client";

import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { AllocationClient } from "@/app/(app)/allocation/allocation-client";
import type { AllocationActions } from "@/app/(app)/allocation/allocation-settings";
import {
  clearGuestAllocationIncomeOverride,
  clearGuestCategoryLimit,
  applyGuestAllocationPreset,
  computeAllocationOverview,
  computeAllocationPlan,
  deleteGuestAllocationPlan,
  saveGuestAllocationBuckets,
  setGuestAllocationCategoryBucket,
  setGuestAllocationIncomeCategories,
  setGuestAllocationIncomeOverride,
  setGuestAllocationWalletBucket,
  setGuestCategoryLimit,
} from "@/lib/guest/allocation";
import {
  clearGuestPaydayOverride,
  saveGuestPayday,
  saveGuestPaydayOverride,
} from "@/lib/guest/settings";
import { computeGuestPayday, useGuestData } from "@/lib/guest-store";
import { todayString } from "@/lib/format";
import { periodKeyOf } from "@/lib/period";

const ACTIONS: AllocationActions = {
  applyAllocationPreset: applyGuestAllocationPreset,
  deleteAllocationPlan: deleteGuestAllocationPlan,
  saveAllocationBuckets: saveGuestAllocationBuckets,
  setAllocationCategoryBucket: setGuestAllocationCategoryBucket,
  setAllocationWalletBucket: setGuestAllocationWalletBucket,
  setCategoryLimit: setGuestCategoryLimit,
  clearCategoryLimit: clearGuestCategoryLimit,
  setAllocationIncomeCategories: setGuestAllocationIncomeCategories,
  setAllocationIncomeOverride: setGuestAllocationIncomeOverride,
  clearAllocationIncomeOverride: clearGuestAllocationIncomeOverride,
};

const PAYDAY_ACTIONS = {
  savePayday: saveGuestPayday,
  savePaydayOverride: saveGuestPaydayOverride,
  clearPaydayOverride: clearGuestPaydayOverride,
};

export default function GuestAllocationPage() {
  return (
    <Suspense>
      <GuestAllocationContent />
    </Suspense>
  );
}

function GuestAllocationContent() {
  const searchParams = useSearchParams();
  const data = useGuestData();

  const payday = useMemo(() => computeGuestPayday(data), [data]);
  const plan = useMemo(() => computeAllocationPlan(data), [data]);

  // kunci periode = bulan tempat periode dimulai; tanpa parameter, periode
  // yang memuat hari ini (sama dengan halaman versi akun)
  const monthParam = searchParams.get("month") ?? "";
  const month = /^\d{4}-\d{2}$/.test(monthParam)
    ? monthParam
    : periodKeyOf(todayString(), payday);

  const overview = useMemo(
    () => computeAllocationOverview(data, month, payday, plan),
    [data, month, payday, plan]
  );
  // getUserCategories urut menurut tipe lalu nama
  const categories = useMemo(
    () => [...data.categories].sort((a, b) => a.name.localeCompare(b.name)),
    [data.categories]
  );
  const wallets = data.wallets;

  return (
    <AllocationClient
      month={month}
      payday={payday}
      overview={overview}
      plan={plan}
      expenseCategories={categories.filter((c) => c.type === "expense")}
      incomeCategories={categories.filter((c) => c.type === "income")}
      wallets={wallets}
      guest={ACTIONS}
      paydayGuest={PAYDAY_ACTIONS}
    />
  );
}
