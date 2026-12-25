import { SessionProvider } from "next-auth/react";
import { getTransactionFormData } from "@/db/queries";
import { todayString } from "@/lib/format";
import { getSession, requireUserId } from "@/lib/require-user";
import { AppShell } from "@/components/app-shell";
import { GuestMigrationCheck } from "@/components/guest-migration-check";
import { UserMenu } from "@/components/user-menu";
import { WhatsNewDialog } from "@/components/whats-new-dialog";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [userId, session] = await Promise.all([requireUserId(), getSession()]);

  return (
    <SessionProvider>
      <AppShell
        formData={getTransactionFormData(userId, todayString())}
        headerEnd={
          <UserMenu
            name={session?.user?.name}
            email={session?.user?.email}
            image={session?.user?.image}
          />
        }
      >
        {children}
      </AppShell>
      <GuestMigrationCheck />
      <WhatsNewDialog deferToMigration />
    </SessionProvider>
  );
}
