"use client";

import { useMemo } from "react";
import Link from "next/link";
import { LogIn } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { GuestRecurringRunner } from "@/components/guest-recurring-runner";
import { SaveGuestPages } from "@/components/offline-setup";
import { Button } from "@/components/ui/button";
import { WhatsNewDialog } from "@/components/whats-new-dialog";
import { todayString } from "@/lib/format";
import {
  computeTransactionFormData,
  createGuestTransaction,
  deleteGuestTransaction,
  restoreGuestTransactions,
  updateGuestTransaction,
  useGuestData,
} from "@/lib/guest-store";

const GUEST_ACTIONS = {
  createTransaction: createGuestTransaction,
  updateTransaction: updateGuestTransaction,
  deleteTransaction: deleteGuestTransaction,
  restoreTransactions: restoreGuestTransactions,
};

export default function GuestLayout({ children }: { children: React.ReactNode }) {
  const data = useGuestData();
  const formData = useMemo(
    () => computeTransactionFormData(data, todayString()),
    [data]
  );

  return (
    <>
      <GuestRecurringRunner />
      <SaveGuestPages />
      <WhatsNewDialog />
      <AppShell
        base="/guest"
        formData={formData}
        guest={GUEST_ACTIONS}
        sidebarFooter={
          <div className="mt-auto space-y-2 rounded-xl border border-dashed p-3.5">
            <p className="text-xs text-muted-foreground">
              Mode tanpa akun. Data cuma tersimpan di browser ini, daftar supaya
              aman dan bisa diakses dari perangkat lain.
            </p>
            <Button size="sm" className="w-full" nativeButton={false} render={<Link href="/register" />}>
              <LogIn /> Daftar Akun Gratis
            </Button>
          </div>
        }
        headerStart={
          <span className="hidden rounded-full border border-dashed px-3 py-1 text-xs font-medium text-muted-foreground md:inline-block">
            Mode tanpa akun
          </span>
        }
        headerEnd={
          <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/register" />}>
            Daftar
          </Button>
        }
      >
        {children}
      </AppShell>
    </>
  );
}
