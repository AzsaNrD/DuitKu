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
  getGuestMonthlyTrend,
  getGuestMonthSummary,
  getGuestSavingsTransferred,
  getGuestSnackPlan,
  getGuestSnackSpending,
  getGuestSpendingByWeekday,
} from "@/lib/guest/stats";
import { todayString } from "@/lib/format";
import { buildReportView, resolveReportPeriod } from "@/lib/report";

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

    const snackPlan = getGuestSnackPlan(data);
    const [weekdayRows, snackSpending, earlySummary, biggest] = p.isFutureMonth
      ? [[], null, null, null]
      : [
          getGuestSpendingByWeekday(
            data,
            p.windowStart,
            p.windowEnd,
            snackPlan ? snackPlan.categoryIds : null
          ),
          snackPlan
            ? getGuestSnackSpending(data, p.range, today, snackPlan.categoryIds)
            : null,
          getGuestMonthSummary(data, p.earlyRange),
          getGuestBiggestExpense(data, p.range),
        ];

    return buildReportView(p, {
      summary: getGuestMonthSummary(data, p.range),
      prevSummary: getGuestMonthSummary(data, p.prevRange),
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
      weekdayRows,
      snackSpending,
      earlySummary,
      biggest,
    });
  }, [data, monthParam]);

  return <ReportsView view={view} dashboardHref="/guest/dashboard" />;
}
