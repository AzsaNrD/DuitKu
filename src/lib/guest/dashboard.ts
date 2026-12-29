// Data Dashboard untuk mode tanpa akun: padanan loadDashboardInput
// (src/app/(app)/dashboard/dashboard-data.ts) yang membaca dari GuestData.
// Urutan dan syarat pengambilannya sama, hanya sumbernya yang beda.
import {
  computeGuestPayday,
  computeRecentTransactions,
  computeWalletsWithBalances,
  type GuestData,
} from "@/lib/guest-store";
import {
  computeAllocationOverview,
  computeAllocationPlan,
} from "@/lib/guest/allocation";
import { computeGoalsWithProgress } from "@/lib/guest/goals";
import { computeRecurringRules } from "@/lib/guest/recurring";
import { computeSnackOverview, computeSnackPlan } from "@/lib/guest/snack";
import {
  getGuestExpenseByCategory,
  getGuestMonthSummary,
} from "@/lib/guest/stats";
import { sortCategoriesLikeServer, type DashboardInput } from "@/lib/dashboard";
import { periodKeyOf, periodRange } from "@/lib/period";

export function computeGuestDashboardInput(
  data: GuestData,
  today: string
): Omit<DashboardInput, "hour" | "userName"> {
  const payday = computeGuestPayday(data);
  const key = periodKeyOf(today, payday);
  const range = periodRange(key, payday);
  const allocationPlan = computeAllocationPlan(data);

  return {
    today,
    payday,
    wallets: computeWalletsWithBalances(data),
    summary: getGuestMonthSummary(data, range),
    expenseByCategory: getGuestExpenseByCategory(data, range),
    recent: computeRecentTransactions(data, 6),
    recordDates: data.transactions.map((t) => t.date),
    categories: sortCategoriesLikeServer(data.categories),
    goals: computeGoalsWithProgress(data),
    allocation: computeAllocationOverview(
      data,
      key,
      payday,
      allocationPlan
    ),
    savingsWalletIds: allocationPlan.walletLinks.map((l) => l.walletId),
    recurringRules: computeRecurringRules(data),
    snack: computeSnackOverview(data, today, payday, computeSnackPlan(data)),
  };
}
