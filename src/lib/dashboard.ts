// Logika murni Dashboard yang dipakai bersama halaman akun (data dari
// Postgres) dan halaman tamu (data dari localStorage). Keduanya menyusun
// DashboardInput dari sumber masing-masing, lalu buildDashboardView
// mengubahnya jadi data siap-render untuk DashboardView. Dengan begitu semua
// turunan (total saldo, selisih, kategori melewati batas, tautan jajan dengan
// alokasi, label periode, sapaan) dihitung di satu tempat dan pasti sama.
//
// Tanpa import modul server atau klien; hanya tipe dan helper murni.
import type { Category } from "@/db/schema";
import type {
  GoalWithProgress,
  RecurringRow,
  TransactionRow,
  WalletWithBalance,
} from "@/db/queries";
import type { AllocationOverview } from "@/lib/allocation-calc";
import {
  compareSnackWithAllocation,
  type SnackAllocationLink,
} from "@/lib/snack-allocation";
import { buildStreak, type Streak } from "@/lib/streak";
import { upcomingBills, type UpcomingBill } from "@/lib/upcoming-bills";
import {
  addDays,
  isCustomPeriod,
  periodKeyOf,
  periodLabel,
  periodNoun,
  periodRange,
  type PaydayPlan,
} from "@/lib/period";

// Bentuk hasil getSnackOverview / computeSnackOverview
export type DashboardSnack = {
  plan: { limit: number; categoryIds: string[] };
  spentMonth: number;
  spentToday: number;
  periodEnd: string;
  periodLabel: string;
  periodNoun: "bulan" | "periode";
  count: number;
} | null;

type ExpenseCategory = {
  categoryId: string | null;
  name: string;
  color: string;
  total: number;
};

export type DashboardInput = {
  today: string;
  // jam saat ini (0-23) menurut waktu Indonesia, untuk sapaan
  hour: number;
  // nama lengkap akun; tamu tidak punya nama
  userName?: string | null;
  payday: PaydayPlan;
  wallets: WalletWithBalance[];
  summary: { income: number; expense: number; repaid: number };
  expenseByCategory: ExpenseCategory[];
  recent: TransactionRow[];
  // tanggal yang punya transaksi
  recordDates: string[];
  // urut tipe lalu nama, seperti getUserCategories
  categories: Pick<Category, "id" | "name" | "type" | "color" | "icon">[];
  goals: GoalWithProgress[];
  allocation: AllocationOverview;
  // dompet yang terhubung ke pos tabungan
  savingsWalletIds: string[];
  recurringRules: RecurringRow[];
  snack: DashboardSnack;
};

export type DashboardViewData = {
  today: string;
  payday: PaydayPlan;
  greeting: string;
  firstName: string | null;
  periodText: string;
  periodWord: "bulan" | "periode";
  isCustomPeriod: boolean;
  wallets: WalletWithBalance[];
  totalBalance: number;
  // net = pemasukan dikurangi pengeluaran; spentPct = bagian pemasukan yang
  // sudah terpakai (null kalau belum ada pemasukan)
  summary: DashboardInput["summary"] & { net: number; spentPct: number | null };
  // rentang periode berjalan, untuk tautan ke daftar transaksi
  range: { start: string; end: string };
  // langkah awal yang sudah selesai; dashboard baru berisi setelah ada dompet
  // dan transaksi
  onboarding: { wallet: boolean; transaction: boolean; allocation: boolean };
  snackCategories: { id: string; name: string; color: string; icon: string }[];
  snack: DashboardSnack;
  snackAllocationLink: SnackAllocationLink | null;
  allocation: AllocationOverview;
  // kategori yang pengeluarannya melewati batas, pengganti peringatan kartu
  // Budget lama
  overLimit: { name: string; over: number }[];
  expenseByCategory: ExpenseCategory[];
  goals: {
    id: string;
    name: string;
    color: string;
    target: number;
    saved: number;
  }[];
  recent: TransactionRow[];
  streak: Streak;
  // null kalau tidak ada tagihan berulang yang akan jatuh tempo
  upcoming: {
    until: string;
    bills: UpcomingBill[];
    total: number;
    // saldo setelah semua tagihan itu dibayar, tanpa dompet tabungan
    balanceAfter: number;
    excludesSavings: boolean;
  } | null;
};

// Tagihan ditampilkan sampai akhir periode, tapi menjelang akhir periode
// tetap melihat seminggu ke depan.
const MIN_DAYS_AHEAD = 7;

function buildUpcoming(
  input: DashboardInput,
  periodEnd: string
): DashboardViewData["upcoming"] {
  const weekAhead = addDays(input.today, MIN_DAYS_AHEAD);
  const until = periodEnd > weekAhead ? periodEnd : weekAhead;
  const bills = upcomingBills(input.recurringRules, until);
  if (bills.length === 0) return null;

  const savings = new Set(input.savingsWalletIds);
  const spendable = input.wallets
    .filter((w) => !savings.has(w.id))
    .reduce((sum, w) => sum + w.balance, 0);
  const total = bills.reduce((sum, b) => sum + b.total, 0);
  return {
    until,
    bills,
    total,
    balanceAfter: spendable - total,
    excludesSavings: savings.size > 0,
  };
}

export function greetingForHour(hour: number): string {
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 19) return "Selamat sore";
  return "Selamat malam";
}

// Urutan getUserCategories di server: tipe, lalu nama. Dipakai sisi tamu,
// yang menyimpan kategori menurut urutan dibuatnya.
export function sortCategoriesLikeServer<T extends { type: string; name: string }>(
  list: T[]
): T[] {
  return [...list].sort((a, b) => {
    if (a.type !== b.type) return a.type < b.type ? -1 : 1;
    if (a.name === b.name) return 0;
    return a.name < b.name ? -1 : 1;
  });
}

export function buildDashboardView(input: DashboardInput): DashboardViewData {
  const { today, payday, allocation, snack } = input;
  const { income, expense } = input.summary;
  const periodKey = periodKeyOf(today, payday);
  const range = periodRange(periodKey, payday);

  const snackAllocationLink = snack
    ? compareSnackWithAllocation({
        snackLimit: snack.plan.limit,
        snackCategoryIds: snack.plan.categoryIds,
        buckets: allocation.buckets,
        incomeUsed: allocation.income.used,
      })
    : null;

  const overLimit = allocation.buckets
    .flatMap((b) => b.categories)
    .filter((c) => c.limit !== null && c.spent > c.limit)
    .map((c) => ({ name: c.name, over: c.spent - (c.limit ?? 0) }));

  return {
    today,
    payday,
    greeting: greetingForHour(input.hour),
    firstName: input.userName?.split(" ")[0] || null,
    periodText: periodLabel(periodKey, payday),
    periodWord: periodNoun(payday),
    isCustomPeriod: isCustomPeriod(payday),
    wallets: input.wallets,
    totalBalance: input.wallets.reduce((sum, w) => sum + w.balance, 0),
    summary: {
      ...input.summary,
      net: income - expense,
      spentPct: income > 0 ? Math.round((expense / income) * 100) : null,
    },
    range,
    upcoming: buildUpcoming(input, range.end),
    onboarding: {
      wallet: input.wallets.length > 0,
      transaction: input.recent.length > 0,
      allocation: allocation.hasPlan,
    },
    snackCategories: input.categories
      .filter((c) => c.type === "expense")
      .map((c) => ({ id: c.id, name: c.name, color: c.color, icon: c.icon })),
    snack,
    snackAllocationLink,
    allocation,
    overLimit,
    expenseByCategory: input.expenseByCategory,
    goals: input.goals.map((g) => ({
      id: g.id,
      name: g.name,
      color: g.color,
      target: Number(g.targetAmount),
      saved: g.saved,
    })),
    recent: input.recent,
    streak: buildStreak(input.recordDates, today),
  };
}
