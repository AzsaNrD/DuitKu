import Link from "next/link";
import { Wallet } from "lucide-react";
import { BalanceToggle } from "@/components/balance-toggle";
import { BottomNav, SidebarNav } from "@/components/nav-links";
import {
  NavPendingProvider,
  NavProgressBar,
  PendingContent,
} from "@/components/nav-pending";
import { QuickAddButton, QuickAddFab } from "@/components/quick-add";
import { Snowfall } from "@/components/snow";
import { ThemeToggle } from "@/components/theme-toggle";
import { TransactionFormProvider } from "@/components/transaction-form-provider";
import type { TransactionGuestActions } from "@/components/transaction-form-dialog";
import type { TransactionFormData } from "@/db/queries";

// Kerangka halaman (sidebar, header, menu bawah, tombol catat) yang dipakai
// bersama oleh mode akun dan mode tanpa akun.
export function AppShell({
  base = "",
  formData,
  guest,
  sidebarFooter,
  headerStart,
  headerEnd,
  children,
}: {
  // awalan alamat tautan: akun "", tamu "/guest"
  base?: "" | "/guest";
  formData: TransactionFormData | Promise<TransactionFormData>;
  guest?: TransactionGuestActions;
  sidebarFooter?: React.ReactNode;
  headerStart?: React.ReactNode;
  headerEnd: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <NavPendingProvider>
      <NavProgressBar />
      <TransactionFormProvider data={formData} guest={guest}>
        <div className="flex min-h-screen w-full">
          {/* Sidebar (desktop) */}
          <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-background p-5 md:flex">
            <Link
              href={`${base}/dashboard`}
              className="mb-8 flex items-center gap-2.5 px-2 text-lg font-bold tracking-tight"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Wallet className="h-4 w-4" />
              </span>
              DuitKu
            </Link>
            <SidebarNav base={base} />
            {sidebarFooter}
          </aside>

          {/* min-w-0 agar kolom boleh menyusut; tanpa ini teks panjang
              (truncate) memaksa halaman melebar & muncul scroll horizontal */}
          <div className="flex min-w-0 flex-1 flex-col md:pl-64">
            <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background/80 px-4 backdrop-blur md:px-6">
              <Link
                href={`${base}/dashboard`}
                className="flex items-center gap-2 py-2 font-bold md:hidden"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Wallet className="h-4 w-4" />
                </span>
                DuitKu
              </Link>
              {headerStart}
              <div className="ml-auto flex items-center gap-1 pointer-coarse:gap-2">
                <QuickAddButton />
                <BalanceToggle />
                <ThemeToggle />
                {headerEnd}
              </div>
            </header>

            {/* ruang bawah di HP: menu bawah + tombol catat yang melayang */}
            <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-36 md:p-8 md:pb-10">
              <PendingContent>{children}</PendingContent>
            </main>
          </div>

          <Snowfall />
          <QuickAddFab />
          <BottomNav base={base} />
        </div>
      </TransactionFormProvider>
    </NavPendingProvider>
  );
}
