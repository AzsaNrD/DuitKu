"use client";

import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { ReportsView } from "@/app/(app)/reports/reports-view";
import { computeGuestPayday, computeWalletsWithBalances, useGuestData } from "@/lib/guest-store";
import {
  getGuestAverageDailyExpense,
  getGuestBiggestExpense,
  getGuestExpenseByCategory,
  getGuestIncomeByCategory,
  getGuestLargeExpenses,
  getGuestMonthlyTrend,
  getGuestMonthSummary,
  getGuestSavingsTransferred,
} from "@/lib/guest/stats";
import {
  computeSnackPlan,
  computeSnackSpending,
  computeSpendingByWeekday,
} from "@/lib/guest/snack";
import { todayString } from "@/lib/format";
import {
  buildReportView,
  oneOffThreshold,
  resolveReportPeriod,
} from "@/lib/report";

export default function GuestReportsPage() {
  return (
    <Suspense>
      <GuestReportsContent />
    </Suspense>
  );
}

// Urutan dan syarat pengambilan data sama persis dengan
// src/app/(app)/reports/page.tsx; bedanya cuma sumber datanya.
function GuestReportsContent() {
  const searchParams = useSearchParams();
  const monthParam = searchParams.get("month") ?? undefined;
  const data = useGuestData();

  const view = useMemo(() => {
    const payday = computeGuestPayday(data);
    const today = todayString();
    const p = resolveReportPeriod(monthParam, today, payday);

    const snackPlan = computeSnackPlan(data);
    const prevSummary = getGuestMonthSummary(data, p.prevRange);
    const threshold = oneOffThreshold(prevSummary.expense);
    const snackIds = snackPlan?.categoryIds ?? null;
    const [weekdayRows, snackSpending, earlySummary, biggest] = p.isFutureMonth
      ? [[], null, null, null]
      : [
          computeSpendingByWeekday(
            data,
            p.windowStart,
            p.windowEnd,
            snackIds,
            threshold
          ),
          snackIds
            ? {
                ...computeSnackSpending(data, p.range, today, snackIds),
                large: getGuestLargeExpenses(data, p.range, threshold, snackIds),
              }
            : null,
          getGuestMonthSummary(data, p.earlyRange),
          getGuestBiggestExpense(data, p.range),
        ];

    return buildReportView(p, {
      summary: getGuestMonthSummary(data, p.range),
      prevSummary,
      prevComparableSummary: p.prevComparableRange
        ? getGuestMonthSummary(data, p.prevComparableRange)
        : null,
      recurringRules: p.isCurrentMonth ? data.recurringRules : [],
      expenseByCategory: getGuestExpenseByCategory(data, p.range),
      prevExpenseByCategory: getGuestExpenseByCategory(data, p.prevRange),
      incomeByCategory: getGuestIncomeByCategory(data, p.range),
      trend: getGuestMonthlyTrend(data, p.month, 6, payday),
      snackPlan,
      savedToSavings: p.isFutureMonth
        ? null
        : getGuestSavingsTransferred(data, p.range),
      wallets: p.isCurrentMonth ? computeWalletsWithBalances(data) : null,
      dailyExpense: p.isCurrentMonth
        ? getGuestAverageDailyExpense(data, today)
        : null,
      largeExpense: p.isCurrentMonth
        ? getGuestLargeExpenses(data, p.range, threshold).total
        : null,
      weekdayRows,
      weekdayExcluded: p.isFutureMonth
        ? 0
        : getGuestLargeExpenses(
            data,
            { start: p.windowStart, end: p.windowEnd },
            threshold,
            snackIds
          ).total,
      snackSpending,
      earlySummary,
      biggest,
    });
  }, [data, monthParam]);

  return <ReportsView view={view} base="/guest" />;
}
