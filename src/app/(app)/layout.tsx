import { Suspense } from "react";
import { SessionProvider } from "next-auth/react";
import { getProfile, getTransactionFormData } from "@/db/queries";
import { todayString } from "@/lib/format";
import { requireUserId } from "@/lib/require-user";
import { AccountSync } from "@/components/account-sync";
import { AppShell } from "@/components/app-shell";
import { GuestMigrationCheck } from "@/components/guest-migration-check";
import { UserMenu } from "@/components/user-menu";
import { WhatsNewDialog } from "@/components/whats-new-dialog";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const userId = await requireUserId();

  return (
    <SessionProvider>
      <AppShell
        formData={getTransactionFormData(userId, todayString())}
        headerEnd={
          <Suspense fallback={<span className="size-9" />}>
            <UserMenu profile={getProfile(userId)} />
          </Suspense>
        }
      >
        <AccountSync userId={userId} />
        {children}
      </AppShell>
      <GuestMigrationCheck />
      <WhatsNewDialog deferToMigration />
    </SessionProvider>
  );
}
