"use client";

import { useMemo } from "react";
import { DashboardView } from "@/app/(app)/dashboard/dashboard-view";
import { useGuestData, useGuestReady } from "@/lib/guest-store";
import { clearGuestSnackPlan, saveGuestSnackPlan } from "@/lib/guest/snack";
import { computeGuestDashboardInput } from "@/lib/guest/dashboard";
import { buildDashboardView } from "@/lib/dashboard";
import { currentHour, todayString } from "@/lib/format";
import { GuestBackupCard } from "@/components/guest-backup-card";

const SNACK_ACTIONS = {
  saveSnackPlan: saveGuestSnackPlan,
  clearSnackPlan: clearGuestSnackPlan,
};

export default function GuestDashboardPage() {
  const data = useGuestData();
  const ready = useGuestReady();

  // Data disusun dengan fungsi yang sama dengan versi akun (lihat
  // src/lib/dashboard.ts); bedanya hanya sumber datanya.
  const view = useMemo(
    () =>
      buildDashboardView({
        ...computeGuestDashboardInput(data, todayString()),
        hour: currentHour(),
      }),
    [data]
  );

  // sebelum localStorage terbaca datanya kosong; tanpa ini panduan pengguna
  // baru sempat berkedip di setiap kunjungan
  if (!ready) return null;

  return (
    <DashboardView
      view={view}
      base="/guest"
      snackActions={SNACK_ACTIONS}
      footer={<GuestBackupCard />}
    />
  );
}
