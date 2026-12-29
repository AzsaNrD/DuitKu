// Penyusun data halaman Laporan, dipakai bersama oleh versi akun (query ke
// database) dan versi tamu (data di localStorage) supaya angka, insight, dan
// aturan "periode mana yang dianalisis" tidak bisa berbeda. Hanya logika
// murni di sini: pengambilan datanya tetap di masing-masing sisi.
import { formatDate, formatIDR } from "@/lib/format";
import { countWeekdays } from "@/lib/snack";
import {
  fixedExpenseInRange,
  type FixedExpenseRule,
} from "@/lib/recurring-schedule";
import {
  addDays,
  daysBetweenInclusive,
  isCustomPeriod,
  periodKeyOf,
  periodLabel,
  periodLength,
  periodNoun,
  periodRange,
  periodShortLabel,
  shiftPeriodKey,
  type PaydayPlan,
} from "@/lib/period";
import { buildInsights, type Insight } from "@/lib/insights";

export type ReportRange = { start: string; end: string };

// Jendela kebiasaan hari pertama periode (setelah gajian) untuk insight
export const REPORT_EARLY_DAYS = 7;

// Pengeluaran senilai ini atau lebih dianggap belanja besar sekali bayar:
// 10% dari pengeluaran periode lalu, paling sedikit Rp 100.000.
export function oneOffThreshold(prevExpense: number): number {
  return Math.max(100_000, prevExpense * 0.1);
}

// Periode yang dilaporkan beserta semua turunannya. `month` adalah kunci
// periode ("YYYY-MM" = bulan tempat periode dimulai), sama seperti halaman
// Alokasi.
export function resolveReportPeriod(
  monthParam: string | undefined,
  today: string,
  payday: PaydayPlan
) {
  const currentKey = periodKeyOf(today, payday);
  const month = /^\d{4}-\d{2}$/.test(monthParam ?? "")
    ? (monthParam as string)
    : currentKey;
  const prevMonth = shiftPeriodKey(month, -1);
  const range = periodRange(month, payday);
  const prevRange = periodRange(prevMonth, payday);
  const noun = periodNoun(payday);

  const isCurrentMonth = month === currentKey;
  // periode yang belum terjadi tidak punya kebiasaan untuk dianalisis; tanpa
  // pengecualian ini jendela 91 hari akan menyedot transaksi periode berjalan
  const isFutureMonth = month > currentKey;

  // Pola per hari memakai 91 hari (13 minggu) yang berakhir hari ini, atau
  // akhir periode untuk periode yang sudah lewat, supaya tiap hari dalam
  // seminggu muncul tepat 13 kali.
  const windowEnd = isCurrentMonth ? today : range.end;
  const windowStart = addDays(windowEnd, -90);
  const earlyRange: ReportRange = {
    start: range.start,
    end: addDays(range.start, REPORT_EARLY_DAYS - 1),
  };

  // Periode berjalan belum selesai, jadi membandingkannya dengan periode lalu
  // yang utuh selalu tampak hemat di awal. Pembandingnya adalah periode lalu
  // sampai hari ke-N yang sama.
  const elapsedDays = isCurrentMonth
    ? daysBetweenInclusive(range.start, today)
    : null;
  let prevComparableRange: ReportRange | null = null;
  if (elapsedDays !== null) {
    const sameDay = addDays(prevRange.start, elapsedDays - 1);
    prevComparableRange = {
      start: prevRange.start,
      end: sameDay < prevRange.end ? sameDay : prevRange.end,
    };
  }

  return {
    today,
    payday,
    month,
    prevMonth,
    range,
    prevRange,
    noun,
    Noun: noun === "bulan" ? "Bulan" : "Periode",
    label: periodLabel(month, payday),
    custom: isCustomPeriod(payday),
    isCurrentMonth,
    isFutureMonth,
    windowStart,
    windowEnd,
    earlyRange,
    elapsedDays,
    prevComparableRange,
  };
}

export type ReportPeriod = ReturnType<typeof resolveReportPeriod>;

// Perpindahan uang ke/dari dompet tabungan: net = deposited - withdrawn
export type SavingsFlow = {
  net: number;
  deposited: number;
  withdrawn: number;
};

type Summary = { income: number; expense: number; repaid: number };
type CategoryRow = {
  categoryId: string | null;
  name: string;
  color: string;
  total: number;
};

// Hasil semua query laporan. Yang bergantung pada periode (lihat
// resolveReportPeriod) dikirim null / kosong kalau tidak relevan.
export type ReportInputs = {
  summary: Summary;
  prevSummary: Summary;
  // periode lalu sampai hari yang sama (null kalau bukan periode berjalan)
  prevComparableSummary: Summary | null;
  // jadwal berulang, untuk memisahkan tagihan tetap dari proyeksi laju
  recurringRules: FixedExpenseRule[];
  expenseByCategory: CategoryRow[];
  prevExpenseByCategory: CategoryRow[];
  incomeByCategory: CategoryRow[];
  trend: { month: string; income: number; expense: number }[];
  snackPlan: { limit: number; categoryIds: string[] } | null;
  // null = belum ada dompet tabungan terhubung, atau periode belum terjadi
  savedToSavings: SavingsFlow | null;
  // hanya untuk periode berjalan
  wallets: { balance: number }[] | null;
  dailyExpense: { perDay: number; days: number } | null;
  // jumlah pengeluaran yang masing-masing >= oneOffThreshold, termasuk yang
  // dibuat jadwal berulang
  largeExpense: number | null;
  // tanpa belanja besar; jumlah yang dikeluarkan ada di weekdayExcluded
  weekdayRows: { dow: number; total: number }[];
  weekdayExcluded: number;
  // large = bagian yang masing-masing >= oneOffThreshold
  snackSpending: {
    spentMonth: number;
    count: number;
    large: { total: number; count: number };
  } | null;
  earlySummary: { expense: number } | null;
  biggest: {
    amount: number;
    categoryName: string;
    date: string;
    note: string | null;
  } | null;
};

export type ReportViewData = {
  month: string;
  label: string;
  range: ReportRange;
  noun: "bulan" | "periode";
  Noun: string;
  custom: boolean;
  today: string;
  // true kalau periode yang dilihat sedang berjalan (belum selesai)
  isCurrentPeriod: boolean;
  summary: Summary;
  prevSummary: Summary;
  // Pembanding badge "% vs periode lalu": untuk periode berjalan memakai
  // periode lalu sampai hari ke-`day` yang sama, selain itu periode lalu utuh.
  expenseCompare: { previous: number; day: number | null };
  savedToSavings: SavingsFlow | null;
  // null = tidak ditampilkan (bukan periode berjalan, atau saldo tak positif)
  runway: {
    days: number;
    totalBalance: number;
    dailyExpense: { perDay: number; days: number };
  } | null;
  insights: Insight[];
  hasSnackPlan: boolean;
  trend: { month: string; income: number; expense: number; label?: string }[];
  expenseByCategory: CategoryRow[];
  incomeByCategory: CategoryRow[];
};

export function buildReportView(
  p: ReportPeriod,
  input: ReportInputs
): ReportViewData {
  const {
    summary,
    prevSummary,
    expenseByCategory,
    prevExpenseByCategory,
    snackPlan,
    wallets,
    dailyExpense,
  } = input;

  const totalBalance = wallets
    ? wallets.reduce((sum, w) => sum + w.balance, 0)
    : 0;
  const runwayDays =
    dailyExpense && totalBalance > 0
      ? Math.floor(totalBalance / dailyExpense.perDay)
      : null;

  const monthDays = periodLength(p.month, p.payday);
  const occurrences = countWeekdays(p.windowStart, p.windowEnd);
  const totalsByDow = new Map(input.weekdayRows.map((r) => [r.dow, r.total]));
  const { snackSpending, earlySummary, biggest } = input;

  // Tagihan besar hasil jadwal berulang sudah masuk fixedExpense, jadi
  // dikeluarkan dari belanja besar supaya tidak terhitung dua kali.
  const threshold = oneOffThreshold(prevSummary.expense);
  const largeRules = input.recurringRules.filter(
    (r) => Number(r.amount) >= threshold
  );
  const oneOffExpense = Math.max(
    0,
    (input.largeExpense ?? 0) - fixedExpenseInRange(largeRules, p.range).generated
  );

  const insights = p.isFutureMonth
    ? []
    : buildInsights({
        money: formatIDR,
        monthLabel: p.label,
        noun: p.noun,
        isCurrentMonth: p.isCurrentMonth,
        daysElapsed: p.isCurrentMonth
          ? daysBetweenInclusive(p.range.start, p.today)
          : monthDays,
        daysInMonth: monthDays,
        totalExpense: summary.expense,
        prevTotalExpense: prevSummary.expense,
        fixedExpense: p.isCurrentMonth
          ? fixedExpenseInRange(input.recurringRules, p.range)
          : null,
        oneOffExpense,
        byCategory: expenseByCategory.map((c) => ({
          id: c.categoryId,
          name: c.name,
          total: c.total,
        })),
        prevByCategory: prevExpenseByCategory.map((c) => ({
          id: c.categoryId,
          name: c.name,
          total: c.total,
        })),
        weekday: {
          scopeLabel: snackPlan ? "jajan" : "pengeluaran",
          windowLabel: p.isCurrentMonth
            ? "13 minggu terakhir"
            : `13 minggu sampai akhir ${p.label}`,
          rows: occurrences.map((occ, dow) => ({
            dow,
            total: totalsByDow.get(dow) ?? 0,
            occurrences: occ,
          })),
          excluded: input.weekdayExcluded,
        },
        early: earlySummary
          ? {
              spent: earlySummary.expense,
              days: REPORT_EARLY_DAYS,
              afterPayday: p.custom,
            }
          : null,
        biggest: biggest
          ? {
              amount: biggest.amount,
              categoryName: biggest.categoryName,
              dateLabel: formatDate(biggest.date),
              note: biggest.note,
            }
          : null,
        snack:
          snackPlan && snackSpending
            ? {
                limit: snackPlan.limit,
                spentMonth: snackSpending.spentMonth,
                count: snackSpending.count,
                large: snackSpending.large,
              }
            : null,
      });

  return {
    month: p.month,
    label: p.label,
    range: p.range,
    noun: p.noun,
    Noun: p.Noun,
    custom: p.custom,
    today: p.today,
    isCurrentPeriod: p.isCurrentMonth,
    summary,
    prevSummary,
    expenseCompare:
      p.isCurrentMonth && input.prevComparableSummary
        ? { previous: input.prevComparableSummary.expense, day: p.elapsedDays }
        : { previous: prevSummary.expense, day: null },
    savedToSavings: input.savedToSavings,
    runway:
      runwayDays !== null && dailyExpense
        ? { days: runwayDays, totalBalance, dailyExpense }
        : null,
    insights,
    hasSnackPlan: snackPlan !== null,
    trend: input.trend.map((t) =>
      p.custom ? { ...t, label: periodShortLabel(t.month, p.payday) } : t
    ),
    expenseByCategory,
    incomeByCategory: input.incomeByCategory,
  };
}
