// Statistik periode untuk mode tanpa akun: versi tamu dari query laporan di
// src/db/queries.ts (getMonthSummary, getExpenseByCategory, dst.). Fungsinya
// murni (menerima GuestData) dan hasilnya harus identik dengan versi server,
// termasuk pembulatan, urutan, label "Tanpa Kategori", dan lantai nol untuk
// pengeluaran bersih.
//
// Sengaja tanpa import dari guest-store (hanya tipe) supaya mudah diuji dan
// tidak menarik kode klien ke tempat lain.
import type { GuestData } from "@/lib/guest-store";
import type { DateRange } from "@/db/queries";
import { addDaysTo as shiftDate } from "@/lib/goal-pace";
import { daysBetweenInclusive, periodRange, shiftPeriodKey, CALENDAR_PLAN, type PaydayPlan } from "@/lib/period";

export type { DateRange };

const NO_CATEGORY_NAME = "Tanpa Kategori";
const NO_CATEGORY_COLOR = "#737373";

// bulan kalender ("YYYY-MM") atau rentang tanggal inklusif, sama seperti
// parameter `period` di query server
function inPeriod(date: string, period: string | DateRange): boolean {
  return typeof period === "string"
    ? date.slice(0, 7) === period
    : date >= period.start && date <= period.end;
}

// Id transaksi yang merupakan pengembalian Talangan: uang teman yang masuk ke
// dompet sebagai pemasukan, tapi bukan penghasilan.
function repaymentIds(data: GuestData): Set<string> {
  const ids = new Set<string>();
  for (const p of data.splitPayments) {
    if (p.transactionId) ids.add(p.transactionId);
  }
  return ids;
}

// Pengeluaran bersih tidak pernah negatif: uang yang kembali di periode
// berikutnya dari pengeluaran periode lalu cukup dianggap nol.
function netExpense(gross: number, repaid: number) {
  return Math.max(0, gross - repaid);
}

type DayTotals = { income: number; expense: number; repaid: number };

// pemasukan (tanpa pengembalian), pengeluaran kotor, dan pengembalian dari
// transaksi yang lolos `keep`
function sumTotals(
  data: GuestData,
  keep: (date: string) => boolean
): DayTotals {
  const repaid = repaymentIds(data);
  const totals: DayTotals = { income: 0, expense: 0, repaid: 0 };
  for (const t of data.transactions) {
    if (!keep(t.date)) continue;
    const amount = Number(t.amount);
    if (t.type === "income") {
      if (repaid.has(t.id)) totals.repaid += amount;
      else totals.income += amount;
    } else if (t.type === "expense") {
      totals.expense += amount;
    }
  }
  return totals;
}

// Total pemasukan & pengeluaran satu bulan kalender atau satu periode gajian
// (transfer tidak dihitung). repaid = uang Talangan yang kembali, sudah
// dikurangkan dari expense.
export function getGuestMonthSummary(data: GuestData, period: string | DateRange) {
  const t = sumTotals(data, (d) => inPeriod(d, period));
  return {
    income: t.income,
    expense: netExpense(t.expense, t.repaid),
    repaid: t.repaid,
  };
}

export type CategoryTotalRow = {
  categoryId: string | null;
  name: string;
  color: string;
  total: number;
};

function totalsByCategory(
  data: GuestData,
  period: string | DateRange,
  type: "expense" | "income"
): CategoryTotalRow[] {
  const categoryMap = new Map(data.categories.map((c) => [c.id, c]));
  const repaid = type === "income" ? repaymentIds(data) : null;
  const totals = new Map<string | null, number>();
  for (const t of data.transactions) {
    if (t.type !== type || !inPeriod(t.date, period)) continue;
    if (repaid?.has(t.id)) continue;
    totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + Number(t.amount));
  }
  return Array.from(totals.entries())
    .map(([categoryId, total]) => {
      const category = categoryId ? categoryMap.get(categoryId) : undefined;
      return {
        categoryId,
        name: category?.name ?? NO_CATEGORY_NAME,
        color: category?.color ?? NO_CATEGORY_COLOR,
        total,
      };
    })
    .sort((a, b) => b.total - a.total);
}

export function getGuestExpenseByCategory(
  data: GuestData,
  period: string | DateRange
): CategoryTotalRow[] {
  return totalsByCategory(data, period, "expense");
}

// pengembalian Talangan tidak dihitung sebagai pemasukan
export function getGuestIncomeByCategory(
  data: GuestData,
  period: string | DateRange
): CategoryTotalRow[] {
  return totalsByCategory(data, period, "income");
}

// Tren `months` periode yang berakhir di `endMonth` (kunci "YYYY-MM"),
// terlama dulu. `month` di hasil = kunci periode.
export function getGuestMonthlyTrend(
  data: GuestData,
  endMonth: string,
  months = 6,
  payday: PaydayPlan = CALENDAR_PLAN
) {
  const keys = Array.from({ length: months }, (_, i) =>
    shiftPeriodKey(endMonth, i - (months - 1))
  );
  return keys.map((key) => {
    const r = periodRange(key, payday);
    const t = sumTotals(data, (d) => d >= r.start && d <= r.end);
    return { month: key, income: t.income, expense: netExpense(t.expense, t.repaid) };
  });
}

// 0 = Minggu, sama dengan extract(dow ...) di Postgres
function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

// Pengeluaran per hari dalam seminggu pada rentang tanggal. categoryIds null =
// semua kategori pengeluaran. Hanya hari yang punya pengeluaran yang muncul.
export function getGuestSpendingByWeekday(
  data: GuestData,
  from: string,
  to: string,
  categoryIds: string[] | null
) {
  if (categoryIds && categoryIds.length === 0) return [];
  const allowed = categoryIds ? new Set(categoryIds) : null;
  const totals = new Map<number, number>();
  for (const t of data.transactions) {
    if (t.type !== "expense" || t.date < from || t.date > to) continue;
    if (allowed && (!t.categoryId || !allowed.has(t.categoryId))) continue;
    const dow = weekdayOf(t.date);
    totals.set(dow, (totals.get(dow) ?? 0) + Number(t.amount));
  }
  return Array.from(totals.entries())
    .map(([dow, total]) => ({ dow, total }))
    .sort((a, b) => a.dow - b.dow);
}

// Uang yang dipindahkan ke dompet tabungan (dompet yang terhubung ke pos
// bertipe tabungan di Alokasi) pada satu rentang tanggal, dihitung bersih:
// transfer keluar dari dompet tabungan mengurangi. null kalau belum ada
// dompet tabungan yang terhubung.
export function getGuestSavingsTransferred(
  data: GuestData,
  range: DateRange
): { net: number; deposited: number; withdrawn: number } | null {
  const savingsBuckets = new Set(
    data.allocationBuckets.filter((b) => b.kind === "savings").map((b) => b.id)
  );
  const savings = new Set(
    data.allocationWalletLinks
      .filter((l) => savingsBuckets.has(l.bucketId))
      .map((l) => l.walletId)
  );
  if (savings.size === 0) return null;

  let deposited = 0;
  let withdrawn = 0;
  for (const t of data.transactions) {
    if (t.type !== "transfer" || !inPeriod(t.date, range)) continue;
    const fromSavings = savings.has(t.walletId);
    const toSavings = !!t.transferToWalletId && savings.has(t.transferToWalletId);
    if (fromSavings === toSavings) continue;
    if (toSavings) deposited += Number(t.amount);
    else withdrawn += Number(t.amount);
  }
  return { net: deposited - withdrawn, deposited, withdrawn };
}

// Rata-rata pengeluaran harian dari `windowDays` hari terakhir (sampai
// `today`). Kalau catatan pengeluaran tertua lebih baru dari awal jendela,
// pembaginya hanya sejak catatan itu. null kalau tidak ada pengeluaran.
export function getGuestAverageDailyExpense(
  data: GuestData,
  today: string,
  windowDays = 90
): { perDay: number; days: number } | null {
  const start = shiftDate(today, -(windowDays - 1));
  let total = 0;
  let first: string | null = null;
  for (const t of data.transactions) {
    if (t.type !== "expense" || t.date < start || t.date > today) continue;
    total += Number(t.amount);
    if (first === null || t.date < first) first = t.date;
  }
  if (total <= 0 || !first) return null;
  const days = Math.min(windowDays, daysBetweenInclusive(first, today));
  return { perDay: total / Math.max(1, days), days };
}

// Perubahan bersih saldo tiap dompet sejak tanggal `from` (inklusif). Rumusnya
// sama dengan saldo dompet. Dompet tanpa transaksi sejak `from` tidak ada di map.
export function getGuestWalletNetChange(
  data: GuestData,
  from: string
): Map<string, number> {
  const result = new Map<string, number>();
  for (const t of data.transactions) {
    if (t.date < from) continue;
    const amount = Number(t.amount);
    const own = t.type === "income" || t.type === "adjustment" ? amount : -amount;
    result.set(t.walletId, (result.get(t.walletId) ?? 0) + own);
    if (t.type === "transfer" && t.transferToWalletId) {
      result.set(
        t.transferToWalletId,
        (result.get(t.transferToWalletId) ?? 0) + amount
      );
    }
  }
  return result;
}

// Pengeluaran tunggal terbesar dalam satu rentang tanggal
export function getGuestBiggestExpense(data: GuestData, range: DateRange) {
  let best: GuestData["transactions"][number] | null = null;
  for (const t of data.transactions) {
    if (t.type !== "expense" || !inPeriod(t.date, range)) continue;
    if (!best || Number(t.amount) > Number(best.amount)) best = t;
  }
  if (!best) return null;
  const category = best.categoryId
    ? data.categories.find((c) => c.id === best.categoryId)
    : undefined;
  return {
    amount: Number(best.amount),
    date: best.date,
    note: best.note,
    categoryName: category?.name ?? NO_CATEGORY_NAME,
  };
}

// ---------- Jatah jajan (dipakai insight laporan) ----------

export type GuestSnackPlan = { limit: number; categoryIds: string[] };

// null kalau belum diatur, atau kalau kategorinya kosong (setelah kategori
// terakhirnya dihapus) karena batas tanpa kategori tidak berarti apa-apa
export function getGuestSnackPlan(data: GuestData): GuestSnackPlan | null {
  if (!data.snack || data.snack.categoryIds.length === 0) return null;
  return {
    limit: Number(data.snack.monthlyLimit),
    categoryIds: [...data.snack.categoryIds],
  };
}

// Belanja kategori jajan: total satu periode, total di tanggal `today`, dan
// berapa kali transaksinya.
export function getGuestSnackSpending(
  data: GuestData,
  period: string | DateRange,
  today: string,
  categoryIds: string[]
) {
  if (categoryIds.length === 0) return { spentMonth: 0, spentToday: 0, count: 0 };
  const ids = new Set(categoryIds);
  let spentMonth = 0;
  let spentToday = 0;
  let count = 0;
  for (const t of data.transactions) {
    if (t.type !== "expense" || !inPeriod(t.date, period)) continue;
    if (!t.categoryId || !ids.has(t.categoryId)) continue;
    const amount = Number(t.amount);
    spentMonth += amount;
    if (t.date === today) spentToday += amount;
    count++;
  }
  return { spentMonth, spentToday, count };
}
