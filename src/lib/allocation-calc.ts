// Hitungan murni Alokasi: pemetaan kategori ke pos, pembagian pemasukan, dan
// transfer ke dompet tabungan. Tanpa import DB atau next supaya versi akun
// (src/db/queries.ts) dan mode tanpa akun (src/lib/guest/allocation.ts)
// memakai kode yang sama persis dan tidak bisa menyimpang.
import type { AllocationBucket } from "@/db/schema";

export type AllocationPlan = {
  buckets: AllocationBucket[];
  categoryLinks: { categoryId: string; bucketId: string }[];
  walletLinks: { walletId: string; bucketId: string }[];
  incomeCategoryIds: string[];
};

export type AllocationCategoryProgress = {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  spent: number;
  // batas per bulan (pengganti Budget lama), null = tanpa batas
  limit: number | null;
};

export type AllocationBucketProgress = AllocationBucket & {
  planned: number;
  actual: number;
  // jumlah kategori (pos pengeluaran) atau dompet (pos tabungan) yang terpetakan
  linkedCount: number;
  // rincian kategori, hanya untuk pos pengeluaran
  categories: AllocationCategoryProgress[];
};

export type AllocationOverview = {
  hasPlan: boolean;
  income: {
    auto: number;
    override: number | null;
    used: number;
    sourceCount: number;
  };
  buckets: AllocationBucketProgress[];
  unmapped: { total: number; items: { name: string; total: number }[] };
};

export type AllocationOverviewInput = {
  plan: AllocationPlan;
  // jumlah pemasukan periode itu di kategori pemasukan terpilih (otomatis)
  incomeAuto: number;
  // nominal yang diketik manual untuk periode itu, null = tidak ada
  overrideAmount: number | null;
  // pengeluaran periode itu per kategori, sudah terurut dari yang terbesar
  expenseByCategory: {
    categoryId: string | null;
    name: string;
    total: number;
  }[];
  // transfer periode itu
  transfers: {
    walletId: string;
    transferToWalletId: string | null;
    amount: string | number;
  }[];
  categories: { id: string; name: string; color: string; icon: string }[];
  limits: { categoryId: string; amount: string | number }[];
};

export const EMPTY_ALLOCATION_PLAN: AllocationPlan = {
  buckets: [],
  categoryLinks: [],
  walletLinks: [],
  incomeCategoryIds: [],
};

// Rencana vs realisasi satu periode:
// - pemasukan = transaksi income periode itu di kategori terpilih (atau override)
// - pos pengeluaran = expense periode itu di kategori yang dipetakan ke pos
// - pos tabungan = transfer masuk ke dompet pos dikurangi transfer keluar
//   darinya (transfer antar dompet dalam pos yang sama tidak dihitung)
// Transaksi adjustment tidak ikut karena semua masukan di sini per-tipe.
export function buildAllocationOverview(
  input: AllocationOverviewInput
): AllocationOverview {
  const p = input.plan;
  const emptyIncome = {
    auto: 0,
    override: null,
    used: 0,
    sourceCount: p.incomeCategoryIds.length,
  };
  if (p.buckets.length === 0) {
    return {
      hasPlan: false,
      income: emptyIncome,
      buckets: [],
      unmapped: { total: 0, items: [] },
    };
  }

  const auto = input.incomeAuto;
  const overrideAmount = input.overrideAmount;
  const used = overrideAmount ?? auto;

  const categoryToBucket = new Map(
    p.categoryLinks.map((l) => [l.categoryId, l.bucketId])
  );
  const walletToBucket = new Map(
    p.walletLinks.map((l) => [l.walletId, l.bucketId])
  );
  const expenseBucketIds = new Set(
    p.buckets.filter((b) => b.kind === "expense").map((b) => b.id)
  );

  const actual = new Map<string, number>();
  const unmappedItems: { name: string; total: number }[] = [];

  for (const row of input.expenseByCategory) {
    const bucketId = row.categoryId
      ? categoryToBucket.get(row.categoryId)
      : undefined;
    if (bucketId && expenseBucketIds.has(bucketId)) {
      actual.set(bucketId, (actual.get(bucketId) ?? 0) + row.total);
    } else {
      unmappedItems.push({ name: row.name, total: row.total });
    }
  }

  for (const t of input.transfers) {
    const from = walletToBucket.get(t.walletId);
    const to = t.transferToWalletId
      ? walletToBucket.get(t.transferToWalletId)
      : undefined;
    if (from === to) continue;
    const amount = Number(t.amount);
    if (to) actual.set(to, (actual.get(to) ?? 0) + amount);
    if (from) actual.set(from, (actual.get(from) ?? 0) - amount);
  }

  const spentByCategory = new Map(
    input.expenseByCategory
      .filter((r) => r.categoryId)
      .map((r) => [r.categoryId as string, r.total])
  );
  const limitByCategory = new Map(
    input.limits.map((l) => [l.categoryId, Number(l.amount)])
  );
  const categoryById = new Map(input.categories.map((c) => [c.id, c]));

  const buckets: AllocationBucketProgress[] = p.buckets.map((b) => {
    const categoryIds = p.categoryLinks
      .filter((l) => l.bucketId === b.id)
      .map((l) => l.categoryId);
    const bucketCategories: AllocationCategoryProgress[] =
      b.kind !== "expense"
        ? []
        : categoryIds
            .map((id) => categoryById.get(id))
            .filter((c) => c !== undefined)
            .map((c) => ({
              categoryId: c.id,
              name: c.name,
              color: c.color,
              icon: c.icon,
              spent: spentByCategory.get(c.id) ?? 0,
              limit: limitByCategory.get(c.id) ?? null,
            }))
            .sort((x, y) => y.spent - x.spent || x.name.localeCompare(y.name));

    return {
      ...b,
      planned: Math.round((used * b.percent) / 100),
      actual: actual.get(b.id) ?? 0,
      linkedCount:
        b.kind === "expense"
          ? categoryIds.length
          : p.walletLinks.filter((l) => l.bucketId === b.id).length,
      categories: bucketCategories,
    };
  });

  return {
    hasPlan: true,
    income: { ...emptyIncome, auto, override: overrideAmount, used },
    buckets,
    unmapped: {
      total: unmappedItems.reduce((s, i) => s + i.total, 0),
      items: unmappedItems,
    },
  };
}
