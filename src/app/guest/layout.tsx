"use client";

import Link from "next/link";
import { LogIn, Wallet } from "lucide-react";
import { BottomNav, SidebarNav } from "@/components/nav-links";
import {
  NavPendingProvider,
  NavProgressBar,
  PendingContent,
} from "@/components/nav-pending";
import { BalanceToggle } from "@/components/balance-toggle";
import { GuestRecurringRunner } from "@/components/guest-recurring-runner";
import { WhatsNewDialog } from "@/components/whats-new-dialog";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

// Menu mode tanpa akun sama dengan menu akun (src/components/nav-links.tsx),
// hanya dengan awalan alamat /guest.
export default function GuestLayout({ children }: { children: React.ReactNode }) {
  return (
    <NavPendingProvider>
    <NavProgressBar />
    <GuestRecurringRunner />
    <WhatsNewDialog />
    <div className="flex min-h-screen w-full">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-background p-5 md:flex">
        <Link
          href="/guest/dashboard"
          className="mb-8 flex items-center gap-2.5 px-2 text-lg font-bold tracking-tight"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Wallet className="h-4 w-4" />
          </span>
          DuitKu
        </Link>
        <SidebarNav base="/guest" />
        <div className="mt-auto space-y-2 rounded-xl border border-dashed p-3.5">
          <p className="text-xs text-muted-foreground">
            Mode tanpa akun. Data cuma tersimpan di browser ini, daftar
            supaya aman dan bisa diakses dari perangkat lain.
          </p>
          <Button size="sm" className="w-full" nativeButton={false} render={<Link href="/register" />}>
            <LogIn className="h-4 w-4" /> Daftar Akun Gratis
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col md:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background/80 px-4 backdrop-blur md:px-6">
          <Link
            href="/guest/dashboard"
            className="flex items-center gap-2 py-2 font-bold md:hidden"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Wallet className="h-4 w-4" />
            </span>
            DuitKu
          </Link>
          <span className="hidden rounded-full border border-dashed px-3 py-1 text-xs font-medium text-muted-foreground md:inline-block">
            Mode tanpa akun
          </span>
          <div className="ml-auto flex items-center gap-1 pointer-coarse:gap-2">
            <BalanceToggle />
            <ThemeToggle />
            <Button size="sm" nativeButton={false} render={<Link href="/register" />}>
              Daftar
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 md:p-8 md:pb-10">
          <PendingContent>{children}</PendingContent>
        </main>
      </div>

      <BottomNav base="/guest" />
    </div>
    </NavPendingProvider>
  );
}
