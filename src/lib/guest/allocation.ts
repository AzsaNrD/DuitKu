"use client";

// Alokasi (termasuk batas per kategori) di "mode tanpa akun": meniru
// getAllocationPlan / getAllocationOverview (src/db/queries.ts) dan
// src/actions/allocation.ts, tapi memakai data localStorage lewat guest-store.
// Aturan hitungnya memakai buildAllocationOverview yang sama dengan versi
// akun (src/lib/allocation-calc.ts), jadi hanya pengambilan bahan mentahnya
// yang ditulis ulang di sini.
import { z } from "zod";
import type {
  AllocationBucket,
  AllocationCategoryLink,
  AllocationIncomeCategory,
  AllocationIncomeOverride,
  AllocationWalletLink,
  CategoryLimit,
} from "@/db/schema";
import type { ActionResult } from "@/lib/action-toast";
import {
  ALLOCATION_PRESETS,
  SALARY_ICON,
  iconsForGroups,
} from "@/lib/allocation-presets";
import {
  buildAllocationOverview,
  type AllocationOverview,
  type AllocationPlan,
} from "@/lib/allocation-calc";
import {
  commitGuestData,
  GUEST_USER_ID,
  loadGuestData,
  makeGuestId,
  type GuestData,
} from "@/lib/guest-store";
import { periodRange, type PaydayPlan } from "@/lib/period";
import {
  allocationBucketsSchema,
  allocationOverrideSchema,
  categoryLimitSchema,
  type AllocationBucketsInput,
  type AllocationOverrideInput,
  type CategoryLimitInput,
} from "@/lib/zod-schemas";

// ---------- Hitungan ----------

// Urut sama dengan getAllocationPlan: sortOrder, lalu waktu dibuat
export function computeAllocationPlan(data: GuestData): AllocationPlan {
  const buckets = data.allocationBuckets
    .map((b, i) => ({ b, i }))
    .sort(
      (x, y) =>
        x.b.sortOrder - y.b.sortOrder ||
        x.b.createdAt.getTime() - y.b.createdAt.getTime() ||
        x.i - y.i
    )
    .map(({ b }) => b);
  return {
    buckets,
    categoryLinks: data.allocationCategoryLinks.map((l) => ({
      categoryId: l.categoryId,
      bucketId: l.bucketId,
    })),
    walletLinks: data.allocationWalletLinks.map((l) => ({
      walletId: l.walletId,
      bucketId: l.bucketId,
    })),
    incomeCategoryIds: data.allocationIncomeCategories.map((r) => r.categoryId),
  };
}

// Sama dengan getExpenseByCategory: pengeluaran satu rentang tanggal per
// kategori (tanpa kategori = "Tanpa Kategori"), terbesar dulu
function expenseByCategoryIn(
  data: GuestData,
  range: { start: string; end: string }
) {
  const categoryById = new Map(data.categories.map((c) => [c.id, c]));
  const totals = new Map<string | null, number>();
  for (const t of data.transactions) {
    if (t.type !== "expense") continue;
    if (t.date < range.start || t.date > range.end) continue;
    totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + Number(t.amount));
  }
  return [...totals.entries()]
    .map(([categoryId, total]) => ({
      categoryId,
      name: (categoryId && categoryById.get(categoryId)?.name) || "Tanpa Kategori",
      total,
    }))
    .sort((a, b) => b.total - a.total);
}

// month = kunci periode (bulan tempat periode dimulai), sama dengan
// parameter `month` getAllocationOverview
export function computeAllocationOverview(
  data: GuestData,
  month: string,
  payday: PaydayPlan,
  plan: AllocationPlan = computeAllocationPlan(data)
): AllocationOverview {
  if (plan.buckets.length === 0) {
    return buildAllocationOverview({
      plan,
      incomeAuto: 0,
      overrideAmount: null,
      expenseByCategory: [],
      transfers: [],
      categories: [],
      limits: [],
    });
  }

  const range = periodRange(month, payday);
  const inRange = (date: string) => date >= range.start && date <= range.end;

  const incomeIds = new Set(plan.incomeCategoryIds);
  let incomeAuto = 0;
  const transfers: {
    walletId: string;
    transferToWalletId: string | null;
    amount: string;
  }[] = [];
  for (const t of data.transactions) {
    if (!inRange(t.date)) continue;
    if (t.type === "income" && t.categoryId && incomeIds.has(t.categoryId)) {
      incomeAuto += Number(t.amount);
    } else if (t.type === "transfer") {
      transfers.push({
        walletId: t.walletId,
        transferToWalletId: t.transferToWalletId,
        amount: t.amount,
      });
    }
  }
  const override = data.allocationIncomeOverrides.find((o) => o.month === month);

  return buildAllocationOverview({
    plan,
    incomeAuto,
    overrideAmount: override ? Number(override.amount) : null,
    expenseByCategory: expenseByCategoryIn(data, range),
    transfers,
    // sama dengan getUserCategories: tipe lalu nama
    categories: data.categories,
    limits: data.categoryLimits,
  });
}

// ---------- Aksi ----------

const categoryIdsSchema = z.array(z.string().min(1)).max(100);

function update(
  patch: (current: GuestData) => Partial<GuestData>
): ActionResult {
  const current = loadGuestData();
  commitGuestData({ ...current, ...patch(current) });
  return { success: true };
}

// Ganti seluruh rencana dengan preset: pos lama dihapus (pemetaan kategori &
// dompetnya ikut terhapus lewat prune), lalu kategori pengeluaran bawaan
// dipetakan otomatis berdasarkan ikonnya.
export async function applyGuestAllocationPreset(
  presetId: string
): Promise<ActionResult> {
  const preset = ALLOCATION_PRESETS.find((p) => p.id === presetId);
  if (!preset) return { error: "Preset tidak dikenal" };

  return update((current) => {
    const now = new Date();
    const buckets: AllocationBucket[] = preset.buckets.map((b, i) => ({
      id: makeGuestId(),
      userId: GUEST_USER_ID,
      name: b.name,
      percent: b.percent,
      kind: b.kind,
      color: b.color,
      sortOrder: i,
      createdAt: now,
    }));

    const links: AllocationCategoryLink[] = [];
    const taken = new Set<string>();
    preset.buckets.forEach((b, i) => {
      const icons = iconsForGroups(b.autoMap);
      for (const c of current.categories) {
        if (
          c.type === "expense" &&
          c.isDefault &&
          icons.includes(c.icon) &&
          !taken.has(c.id)
        ) {
          links.push({
            categoryId: c.id,
            bucketId: buckets[i].id,
            userId: GUEST_USER_ID,
          });
          taken.add(c.id);
        }
      }
    });

    // pilihan kategori pemasukan tidak ikut diganti; kalau belum pernah
    // dipilih, pakai kategori Gaji bawaan sebagai titik awal
    let incomeCategories = current.allocationIncomeCategories;
    if (incomeCategories.length === 0) {
      incomeCategories = current.categories
        .filter((c) => c.type === "income" && c.isDefault && c.icon === SALARY_ICON)
        .map((c) => ({ categoryId: c.id, userId: GUEST_USER_ID }));
    }

    return {
      allocationBuckets: buckets,
      allocationCategoryLinks: links,
      allocationWalletLinks: [],
      allocationIncomeCategories: incomeCategories,
    };
  });
}

// Hapus seluruh rencana alokasi: pos (pemetaan ikut hilang), pilihan kategori
// pemasukan, dan nominal manual semua bulan. Transaksi, kategori, dan dompet
// tidak tersentuh.
export async function deleteGuestAllocationPlan(): Promise<ActionResult> {
  return update(() => ({
    allocationBuckets: [],
    allocationCategoryLinks: [],
    allocationWalletLinks: [],
    allocationIncomeCategories: [],
    allocationIncomeOverrides: [],
  }));
}

export async function saveGuestAllocationBuckets(
  input: AllocationBucketsInput
): Promise<ActionResult> {
  const parsed = allocationBucketsSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }

  return update((current) => {
    const existing = current.allocationBuckets;
    const existingById = new Map(existing.map((b) => [b.id, b]));
    const keepIds = new Set<string>();
    const patched = new Map<string, AllocationBucket>();
    const added: AllocationBucket[] = [];
    const dropCategoryLinksOf = new Set<string>();
    const dropWalletLinksOf = new Set<string>();

    for (const [i, b] of parsed.data.buckets.entries()) {
      const values = {
        name: b.name,
        percent: b.percent,
        kind: b.kind,
        color: b.color,
        sortOrder: i,
      };
      const prev = b.id ? existingById.get(b.id) : undefined;
      if (prev) {
        patched.set(prev.id, { ...(patched.get(prev.id) ?? prev), ...values });
        // pos berganti tipe: pemetaan dari tipe lamanya tidak berlaku lagi
        if (prev.kind !== b.kind) {
          if (b.kind === "savings") dropCategoryLinksOf.add(prev.id);
          else dropWalletLinksOf.add(prev.id);
        }
        keepIds.add(prev.id);
      } else {
        added.push({
          ...values,
          id: makeGuestId(),
          userId: GUEST_USER_ID,
          createdAt: new Date(),
        });
      }
    }

    return {
      allocationBuckets: [
        ...existing.filter((b) => keepIds.has(b.id)).map((b) => patched.get(b.id) ?? b),
        ...added,
      ],
      allocationCategoryLinks: current.allocationCategoryLinks.filter(
        (l) => !dropCategoryLinksOf.has(l.bucketId)
      ),
      allocationWalletLinks: current.allocationWalletLinks.filter(
        (l) => !dropWalletLinksOf.has(l.bucketId)
      ),
    };
  });
}

// bucketId null = keluarkan kategori dari pos mana pun
export async function setGuestAllocationCategoryBucket(
  categoryId: string,
  bucketId: string | null
): Promise<ActionResult> {
  const current = loadGuestData();
  const category = current.categories.find((c) => c.id === categoryId);
  if (!category || category.type !== "expense") {
    return { error: "Kategori tidak ditemukan" };
  }
  if (bucketId) {
    const bucket = current.allocationBuckets.find((b) => b.id === bucketId);
    if (!bucket || bucket.kind !== "expense") {
      return { error: "Pos tidak valid untuk kategori pengeluaran" };
    }
  }

  return update((cur) => ({
    allocationCategoryLinks: [
      ...cur.allocationCategoryLinks.filter((l) => l.categoryId !== categoryId),
      ...(bucketId
        ? [{ categoryId, bucketId, userId: GUEST_USER_ID }]
        : []),
    ],
  }));
}

// bucketId null = dompet ini bukan dompet tabungan
export async function setGuestAllocationWalletBucket(
  walletId: string,
  bucketId: string | null
): Promise<ActionResult> {
  const current = loadGuestData();
  if (!current.wallets.some((w) => w.id === walletId)) {
    return { error: "Dompet tidak ditemukan" };
  }
  if (bucketId) {
    const bucket = current.allocationBuckets.find((b) => b.id === bucketId);
    if (!bucket || bucket.kind !== "savings") {
      return { error: "Pos tidak valid untuk dompet tabungan" };
    }
  }

  return update((cur) => {
    const links: AllocationWalletLink[] = cur.allocationWalletLinks.filter(
      (l) => l.walletId !== walletId
    );
    if (bucketId) links.push({ walletId, bucketId, userId: GUEST_USER_ID });
    return { allocationWalletLinks: links };
  });
}

function findExpenseCategory(data: GuestData, categoryId: string) {
  const category = data.categories.find((c) => c.id === categoryId);
  return category?.type === "expense" ? category : null;
}

// Batas pengeluaran per kategori, berlaku tiap bulan
export async function setGuestCategoryLimit(
  input: CategoryLimitInput
): Promise<ActionResult> {
  const parsed = categoryLimitSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const category = findExpenseCategory(loadGuestData(), parsed.data.categoryId);
  if (!category) return { error: "Kategori tidak ditemukan" };

  const amount = String(parsed.data.amount);
  return update((cur) => {
    const row: CategoryLimit = {
      categoryId: category.id,
      userId: GUEST_USER_ID,
      amount,
    };
    return {
      categoryLimits: cur.categoryLimits.some((l) => l.categoryId === category.id)
        ? cur.categoryLimits.map((l) => (l.categoryId === category.id ? row : l))
        : [...cur.categoryLimits, row],
    };
  });
}

export async function clearGuestCategoryLimit(
  categoryId: string
): Promise<ActionResult> {
  const category = findExpenseCategory(loadGuestData(), categoryId);
  if (!category) return { error: "Kategori tidak ditemukan" };

  return update((cur) => ({
    categoryLimits: cur.categoryLimits.filter((l) => l.categoryId !== category.id),
  }));
}

export async function setGuestAllocationIncomeCategories(
  categoryIds: string[]
): Promise<ActionResult> {
  const parsed = categoryIdsSchema.safeParse(categoryIds);
  if (!parsed.success) return { error: "Data tidak valid" };

  return update((cur) => {
    const validIds = new Set(
      cur.categories.filter((c) => c.type === "income").map((c) => c.id)
    );
    const selected = [...new Set(parsed.data)].filter((id) => validIds.has(id));
    const rows: AllocationIncomeCategory[] = selected.map((categoryId) => ({
      categoryId,
      userId: GUEST_USER_ID,
    }));
    return { allocationIncomeCategories: rows };
  });
}

export async function setGuestAllocationIncomeOverride(
  input: AllocationOverrideInput
): Promise<ActionResult> {
  const parsed = allocationOverrideSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }

  const amount = String(parsed.data.amount);
  const month = parsed.data.month;
  return update((cur) => {
    const exists = cur.allocationIncomeOverrides.some((o) => o.month === month);
    const row: AllocationIncomeOverride = {
      id: makeGuestId(),
      userId: GUEST_USER_ID,
      month,
      amount,
      createdAt: new Date(),
    };
    return {
      allocationIncomeOverrides: exists
        ? cur.allocationIncomeOverrides.map((o) =>
            o.month === month ? { ...o, amount } : o
          )
        : [...cur.allocationIncomeOverrides, row],
    };
  });
}

export async function clearGuestAllocationIncomeOverride(
  month: string
): Promise<ActionResult> {
  if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Bulan tidak valid" };
  return update((cur) => ({
    allocationIncomeOverrides: cur.allocationIncomeOverrides.filter(
      (o) => o.month !== month
    ),
  }));
}
