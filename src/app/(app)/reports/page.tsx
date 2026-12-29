import type { Metadata } from "next";
import { requireUserId } from "@/lib/require-user";
import {
  getAverageDailyExpense,
  getBiggestExpense,
  getExpenseByCategory,
  getIncomeByCategory,
  getLargeExpenses,
  getMonthlyTrend,
  getMonthSummary,
  getPayday,
  getRecurringRules,
  getSavingsTransferred,
  getSnackPlan,
  getSnackSpending,
  getSpendingByWeekday,
  getWalletsWithBalances,
} from "@/db/queries";
import { todayString } from "@/lib/format";
import { loadWithDueRecurring } from "@/lib/recurring";
import {
  buildReportView,
  oneOffThreshold,
  resolveReportPeriod,
} from "@/lib/report";
import { ReportsView } from "./reports-view";

export const metadata: Metadata = { title: "Laporan" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const userId = await requireUserId();
  const params = await searchParams;
  const monthParam = Array.isArray(params.month) ? params.month[0] : params.month;
  // tagihan berulang yang jatuh tempo dicatat dulu supaya ikut terhitung
  const view = await loadWithDueRecurring(userId, () =>
    loadReportView(userId, monthParam)
  );

  return <ReportsView view={view} base="" />;
}

async function loadReportView(userId: string, monthParam: string | undefined) {
  // Laporan mengikuti periode gajian: bulan kalender kalau gajian tanggal 1,
  // selain itu rentang gajian. Penyusunan periode dan tampilannya dipakai
  // bersama dengan versi tamu (lib/report.ts + reports-view.tsx).
  const payday = await getPayday(userId);
  const today = todayString();
  const p = resolveReportPeriod(monthParam, today, payday);

  const [
    summary,
    prevSummary,
    expenseByCategory,
    prevExpenseByCategory,
    incomeByCategory,
    trend,
    snackPlan,
    savedToSavings,
    wallets,
    dailyExpense,
    prevComparableSummary,
    recurringRules,
  ] = await Promise.all([
    getMonthSummary(userId, p.range),
    getMonthSummary(userId, p.prevRange),
    getExpenseByCategory(userId, p.range),
    getExpenseByCategory(userId, p.prevRange),
    getIncomeByCategory(userId, p.range),
    getMonthlyTrend(userId, p.month, 6, payday),
    getSnackPlan(userId),
    // uang yang benar-benar dipindah ke dompet tabungan (null = belum ada
    // dompet tabungan yang terhubung di Alokasi)
    p.isFutureMonth ? null : getSavingsTransferred(userId, p.range),
    // ketahanan uang hanya bermakna untuk "sekarang", bukan periode lampau
    p.isCurrentMonth ? getWalletsWithBalances(userId) : null,
    p.isCurrentMonth ? getAverageDailyExpense(userId, today) : null,
    p.prevComparableRange
      ? getMonthSummary(userId, p.prevComparableRange)
      : null,
    p.isCurrentMonth ? getRecurringRules(userId) : [],
  ]);

  // Kebiasaan (pola per hari, frekuensi jajan) dihitung tanpa belanja besar
  // sekali bayar, supaya satu pembelian tidak terbaca sebagai pola.
  const threshold = oneOffThreshold(prevSummary.expense);
  const snackIds = snackPlan?.categoryIds ?? null;
  const [
    weekdayRows,
    weekdayLarge,
    snackSpending,
    snackLarge,
    earlySummary,
    biggest,
    large,
  ] = p.isFutureMonth
    ? [[], null, null, null, null, null, null]
    : await Promise.all([
        getSpendingByWeekday(
          userId,
          p.windowStart,
          p.windowEnd,
          snackIds,
          threshold
        ),
        getLargeExpenses(
          userId,
          { start: p.windowStart, end: p.windowEnd },
          threshold,
          snackIds
        ),
        snackIds ? getSnackSpending(userId, p.range, today, snackIds) : null,
        snackIds ? getLargeExpenses(userId, p.range, threshold, snackIds) : null,
        getMonthSummary(userId, p.earlyRange),
        getBiggestExpense(userId, p.range),
        p.isCurrentMonth ? getLargeExpenses(userId, p.range, threshold) : null,
      ]);

  return buildReportView(p, {
    summary,
    prevSummary,
    prevComparableSummary,
    recurringRules,
    expenseByCategory,
    prevExpenseByCategory,
    incomeByCategory,
    trend,
    snackPlan,
    savedToSavings,
    wallets,
    dailyExpense,
    largeExpense: large?.total ?? null,
    weekdayRows,
    weekdayExcluded: weekdayLarge?.total ?? 0,
    snackSpending:
      snackSpending && snackLarge
        ? { ...snackSpending, large: snackLarge }
        : null,
    earlySummary,
    biggest,
  });
}
