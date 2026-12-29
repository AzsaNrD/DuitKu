import { loadWithDueRecurring } from "@/lib/recurring";
import {
  getAllocationOverview,
  getAllocationPlan,
  getExpenseByCategory,
  getGoalsWithProgress,
  getMonthSummary,
  getPayday,
  getProfile,
  getRecurringRules,
  getSnackOverview,
  getSnackPlan,
  getTransactionDates,
  getTransactionsPage,
  getUserCategories,
  getWalletsWithBalances,
} from "@/db/queries";
import { periodKeyOf, periodRange } from "@/lib/period";
import type { DashboardInput } from "@/lib/dashboard";

// Mengambil semua data Dashboard akun. Dipisah dari page.tsx supaya urutan
// dan syarat pengambilannya bisa dibandingkan langsung dengan versi tamu
// (src/lib/guest/dashboard.ts).
export async function loadDashboardInput(
  userId: string,
  today: string
): Promise<Omit<DashboardInput, "hour">> {
  // Semua ringkasan (pemasukan, pengeluaran, pie, alokasi, jajan) memakai
  // periode yang sama: bulan kalender, atau rentang gajian kalau tanggal
  // gajian bukan 1. Jadwal berulang yang jatuh tempo dicatat bersamaan dengan
  // pengambilan data (lihat loadWithDueRecurring), bukan menunggunya dulu.
  const [
    wallets,
    summary,
    expenseByCategory,
    recent,
    recordDates,
    categories,
    goals,
    allocation,
    snack,
    payday,
    allocationPlan,
    recurringRules,
    profile,
  ] = await loadWithDueRecurring(userId, () => {
    // payday, rencana alokasi, dan rencana jajan tidak saling bergantung,
    // jadi diambil bersamaan; baru ringkasan keduanya menunggu payday
    const paydayPromise = getPayday(userId);
    const allocationPlanPromise = getAllocationPlan(userId);
    const snackPlanPromise = getSnackPlan(userId);
    return Promise.all([
      getWalletsWithBalances(userId),
      paydayPromise.then((pd) =>
        getMonthSummary(userId, periodRange(periodKeyOf(today, pd), pd))
      ),
      paydayPromise.then((pd) =>
        getExpenseByCategory(userId, periodRange(periodKeyOf(today, pd), pd))
      ),
      getTransactionsPage(userId, { pageSize: 6 }),
      getTransactionDates(userId),
      getUserCategories(userId),
      getGoalsWithProgress(userId),
      Promise.all([paydayPromise, allocationPlanPromise]).then(([pd, plan]) =>
        getAllocationOverview(userId, periodKeyOf(today, pd), plan, pd)
      ),
      Promise.all([paydayPromise, snackPlanPromise]).then(([pd, plan]) =>
        getSnackOverview(userId, today, pd, plan)
      ),
      paydayPromise,
      allocationPlanPromise,
      getRecurringRules(userId),
      getProfile(userId),
    ]);
  });

  return {
    today,
    payday,
    wallets,
    summary,
    expenseByCategory,
    recent: recent.rows,
    recordDates,
    categories,
    goals,
    allocation,
    savingsWalletIds: allocationPlan.walletLinks.map((l) => l.walletId),
    recurringRules,
    snack,
    userName: profile?.name,
  };
}
