"use client";

// Versi mode tanpa akun dari jatah jajan: query getSnackPlan / getSnackSpending
// / getSnackOverview / getSpendingByWeekday di src/db/queries.ts dan aksi
// simpan/hapus di src/actions/snack.ts. Fungsi compute* murni (terima data
// sebagai argumen) dan dipakai lewat useMemo di halaman.
import {
  commitGuestData,
  loadGuestData,
  type GuestData,
} from "@/lib/guest-store";
import type { DateRange, SnackPlan } from "@/db/queries";
import type { ActionResult } from "@/lib/action-toast";
import {
  CALENDAR_PLAN,
  periodKeyOf,
  periodLabel,
  periodNoun,
  periodRange,
  type PaydayPlan,
} from "@/lib/period";
import { weekdayOf } from "@/lib/snack";
import { snackPlanSchema, type SnackPlanInput } from "@/lib/zod-schemas";

// null kalau belum diatur, atau kalau kategorinya kosong (setelah kategori
// terakhirnya dihapus) karena batas tanpa kategori tidak berarti apa-apa
export function computeSnackPlan(data: GuestData): SnackPlan | null {
  if (!data.snack || data.snack.categoryIds.length === 0) return null;
  return {
    limit: Number(data.snack.monthlyLimit),
    categoryIds: [...data.snack.categoryIds],
  };
}

// Belanja kategori jajan: total satu periode (bulan kalender atau rentang
// gajian), total di tanggal `today`, dan berapa kali transaksinya.
export function computeSnackSpending(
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
    if (t.type !== "expense") continue;
    const inPeriod =
      typeof period === "string"
        ? t.date.slice(0, 7) === period
        : t.date >= period.start && t.date <= period.end;
    if (!inPeriod) continue;
    if (!t.categoryId || !ids.has(t.categoryId)) continue;
    const amount = Number(t.amount);
    spentMonth += amount;
    if (t.date === today) spentToday += amount;
    count++;
  }
  return { spentMonth, spentToday, count };
}

// Jatah jajan periode berjalan: periode ditentukan dari tanggal gajian
// (1 = bulan kalender), jadi `periodEnd` dipakai untuk menghitung sisa hari.
export function computeSnackOverview(
  data: GuestData,
  today: string,
  payday: PaydayPlan = CALENDAR_PLAN,
  preloadedPlan?: SnackPlan | null
) {
  const plan = preloadedPlan === undefined ? computeSnackPlan(data) : preloadedPlan;
  if (!plan) return null;
  const key = periodKeyOf(today, payday);
  const range = periodRange(key, payday);
  const spending = computeSnackSpending(data, range, today, plan.categoryIds);
  return {
    plan,
    ...spending,
    periodEnd: range.end,
    periodLabel: periodLabel(key, payday),
    periodNoun: periodNoun(payday),
  };
}

// Pengeluaran per hari dalam seminggu pada rentang tanggal. categoryIds
// null = semua kategori pengeluaran. dow 0 = Minggu. Hanya hari yang punya
// transaksi yang muncul, urut menurut dow. Hanya transaksi di bawah `below`.
export function computeSpendingByWeekday(
  data: GuestData,
  from: string,
  to: string,
  categoryIds: string[] | null,
  below: number
) {
  if (categoryIds && categoryIds.length === 0) return [];

  const ids = categoryIds ? new Set(categoryIds) : null;
  const totals = new Map<number, number>();
  for (const t of data.transactions) {
    if (t.type !== "expense") continue;
    if (t.date < from || t.date > to || Number(t.amount) >= below) continue;
    if (ids && (!t.categoryId || !ids.has(t.categoryId))) continue;
    const dow = weekdayOf(t.date);
    totals.set(dow, (totals.get(dow) ?? 0) + Number(t.amount));
  }
  return [...totals.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([dow, total]) => ({ dow, total }));
}

export async function saveGuestSnackPlan(
  input: SnackPlanInput
): Promise<ActionResult> {
  const parsed = snackPlanSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }

  // hanya kategori pengeluaran yang boleh dipilih
  const current = loadGuestData();
  const validIds = new Set(
    current.categories.filter((c) => c.type === "expense").map((c) => c.id)
  );
  const selected = [...new Set(parsed.data.categoryIds)].filter((id) =>
    validIds.has(id)
  );
  if (selected.length === 0) {
    return { error: "Pilih minimal satu kategori pengeluaran" };
  }

  commitGuestData({
    ...current,
    snack: { monthlyLimit: parsed.data.monthlyLimit, categoryIds: selected },
  });
  return { success: true };
}

export async function clearGuestSnackPlan(): Promise<ActionResult> {
  commitGuestData({ ...loadGuestData(), snack: null });
  return { success: true };
}
