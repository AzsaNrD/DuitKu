"use client";

import { useMemo } from "react";
import Link from "next/link";
import { DashboardView } from "@/app/(app)/dashboard/dashboard-view";
import {
  createGuestTransaction,
  updateGuestTransaction,
  useGuestData,
} from "@/lib/guest-store";
import { clearGuestSnackPlan, saveGuestSnackPlan } from "@/lib/guest/snack";
import { computeGuestDashboardInput } from "@/lib/guest/dashboard";
import { buildDashboardView } from "@/lib/dashboard";
import { currentHour, todayString } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { GuestBackupCard } from "@/components/guest-backup-card";

const GUEST_ACTIONS = {
  transaction: {
    createTransaction: createGuestTransaction,
    updateTransaction: updateGuestTransaction,
  },
  snack: {
    saveSnackPlan: saveGuestSnackPlan,
    clearSnackPlan: clearGuestSnackPlan,
  },
};

export default function GuestDashboardPage() {
  const data = useGuestData();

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

  return (
    <DashboardView
      view={view}
      base="/guest"
      guest={GUEST_ACTIONS}
      footer={<GuestExtras />}
    />
  );
}

// Dua kartu khusus mode tanpa akun: cadangan data (datanya hanya ada di
// browser ini) dan ajakan daftar.
function GuestExtras() {
  return (
    <>
      <div className="sm:col-span-2 [&>*]:h-full">
        <GuestBackupCard />
      </div>
      <Card className="border-dashed sm:col-span-2">
        <CardContent className="flex h-full flex-col items-center justify-center gap-3 py-8 text-center">
          <div className="space-y-1">
            <p className="font-medium">Simpan datamu dengan aman</p>
            <p className="text-sm text-muted-foreground">
              Data di mode tanpa akun hanya ada di browser ini. Daftar akun
              gratis supaya datamu tersimpan permanen dan bisa dibuka dari
              perangkat lain. Yang sudah kamu catat di sini bisa dipindahkan
              otomatis.
            </p>
          </div>
          <Button size="sm" nativeButton={false} render={<Link href="/register" />}>
            Daftar Akun Gratis
          </Button>
        </CardContent>
      </Card>
    </>
  );
}
