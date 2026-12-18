import type { Metadata } from "next";
import { getSession, requireUserId } from "@/lib/require-user";
import { currentHour, todayString } from "@/lib/format";
import { buildDashboardView } from "@/lib/dashboard";
import { loadDashboardInput } from "./dashboard-data";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const userId = await requireUserId();
  const session = await getSession();
  const input = await loadDashboardInput(userId, todayString());

  const view = buildDashboardView({
    ...input,
    hour: currentHour(),
    userName: session?.user?.name,
  });

  return <DashboardView view={view} />;
}
