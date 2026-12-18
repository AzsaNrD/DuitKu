"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
  allocationBuckets,
  allocationCategoryLinks,
  allocationIncomeCategories,
  allocationIncomeOverrides,
  allocationWalletLinks,
  categories,
  categoryLimits,
  goals,
  paydayOverrides,
  recurringRules,
  snackCategories,
  snackPlans,
  splitMembers,
  splitPayments,
  splits,
  transactions,
  userSettings,
  wallets,
} from "@/db/schema";
import { requireUserId } from "@/lib/require-user";
import {
  guestImportSchema,
  type GuestImportData,
  type GuestImportInput,
} from "@/lib/zod-schemas";

const PATHS = [
  "/dashboard",
  "/wallets",
  "/transactions",
  "/categories",
  "/goals",
  "/reports",
  "/allocation",
  "/recurring",
  "/splits",
];

const INVALID = "Data lokal tidak valid untuk dipindahkan";
const FAILED = "Data lokal gagal dipindahkan. Coba lagi sebentar lagi.";

// Postgres membatasi 65.535 parameter per statement; 500 baris x kolom
// terbanyak (transaksi, 12 kolom) jauh di bawah itu.
const INSERT_CHUNK = 500;
// batas jumlah id per query pengecekan bentrok
const LOOKUP_CHUNK = 5_000;

function chunks<T>(rows: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

const toDate = (iso: string | undefined) => (iso ? new Date(iso) : undefined);

// Urutkan transaksi supaya induk selalu masuk lebih dulu dari biaya
// adminnya (kedalaman rantai feeForId naik). null = ada siklus.
function orderByFeeDepth(
  txs: GuestImportData["transactions"]
): GuestImportData["transactions"] | null {
  const byId = new Map(txs.map((t) => [t.id, t]));
  const depth = new Map<string, number>();
  for (const t of txs) {
    let d = 0;
    let cur = t;
    const seen = new Set<string>([t.id]);
    while (cur.feeForId) {
      if (seen.has(cur.feeForId)) return null;
      const parent = byId.get(cur.feeForId);
      if (!parent) return null;
      seen.add(parent.id);
      cur = parent;
      d++;
    }
    depth.set(t.id, d);
  }
  return [...txs].sort((a, b) => depth.get(a.id)! - depth.get(b.id)!);
}

// Referensi silang harus utuh di dalam payload. Data dari localStorage sudah
// dibersihkan pruneGuestData di sisi klien, jadi referensi menggantung di
// sini berarti payload diubah (atau rusak): tolak, jangan diperbaiki diam-diam.
function hasDanglingRefs(d: GuestImportData): boolean {
  const walletIds = new Set(d.wallets.map((w) => w.id));
  const categoryIds = new Set(d.categories.map((c) => c.id));
  const txIds = new Set(d.transactions.map((t) => t.id));
  const bucketIds = new Set(d.allocationBuckets.map((b) => b.id));
  const splitIds = new Set(d.splits.map((s) => s.id));
  const memberIds = new Set(d.splitMembers.map((m) => m.id));
  const okWallet = (id: string | null) => !id || walletIds.has(id);
  const okCategory = (id: string | null) => !id || categoryIds.has(id);
  const okTx = (id: string | null) => !id || txIds.has(id);

  return (
    d.transactions.some(
      (t) =>
        !walletIds.has(t.walletId) ||
        !okWallet(t.transferToWalletId) ||
        !okCategory(t.categoryId) ||
        !okTx(t.feeForId)
    ) ||
    d.recurringRules.some(
      (r) =>
        !walletIds.has(r.walletId) ||
        !okWallet(r.transferToWalletId) ||
        !okCategory(r.categoryId)
    ) ||
    d.goals.some((g) => !okWallet(g.walletId)) ||
    d.splits.some((s) => !okWallet(s.walletId) || !okTx(s.transactionId)) ||
    d.splitMembers.some((m) => !splitIds.has(m.splitId)) ||
    d.splitPayments.some((p) => !memberIds.has(p.memberId) || !okTx(p.transactionId)) ||
    d.allocationCategoryLinks.some(
      (l) => !categoryIds.has(l.categoryId) || !bucketIds.has(l.bucketId)
    ) ||
    d.allocationWalletLinks.some(
      (l) => !walletIds.has(l.walletId) || !bucketIds.has(l.bucketId)
    ) ||
    d.allocationIncomeCategories.some((l) => !categoryIds.has(l.categoryId)) ||
    d.categoryLimits.some((l) => !categoryIds.has(l.categoryId)) ||
    (d.snack?.categoryIds.some((id) => !categoryIds.has(id)) ?? false)
  );
}

// true kalau salah satu id sudah dipakai baris milik user LAIN. Baris milik
// user ini sendiri (mis. percobaan sebelumnya yang terputus di tengah) tidak
// dianggap bentrok: insert-nya nanti dilewati lewat onConflictDoNothing.
async function takenByOthers(
  table: PgTable,
  idCol: PgColumn,
  userCol: PgColumn,
  ids: string[],
  userId: string
): Promise<boolean> {
  for (const part of chunks(ids, LOOKUP_CHUNK)) {
    const hit = await db
      .select({ id: idCol })
      .from(table)
      .where(and(inArray(idCol, part), ne(userCol, userId)))
      .limit(1);
    if (hit.length > 0) return true;
  }
  return false;
}

// Pindahkan data yang sebelumnya tercatat di localStorage (mode tanpa akun)
// ke akun yang baru login/daftar. ID dari localStorage dipakai apa adanya
// (UUID acak, praktis mustahil bentrok) supaya relasi antar-tabel tetap utuh
// tanpa tabel pemetaan ulang; satu-satunya yang dipetakan adalah kategori
// yang sudah ada di akun (categoryIdMap).
//
// Kategori BAWAAN (isDefault) sengaja TIDAK PERNAH dibuat ulang di sini —
// setiap akun sudah pasti punya set kategori bawaannya sendiri sejak dibuat
// (lihat seedDefaultCategories), jadi kalau dicocokkan tapi gagal ketemu (mis.
// usernya sudah mengganti nama "Makanan & Minuman" jadi "Makanan"), yang
// lebih aman adalah MEMBIARKAN data terkait jadi tanpa kategori — bukan
// diam-diam membuat kategori bawaan baru yang dobel dengan yang sudah ada.
// Cocokkan lewat ikon (lebih jarang diubah user dibanding nama), bukan nama
// persis. Kategori kustom dicocokkan lewat nama + tipe.
//
// Aturan "jangan menimpa" (akun yang sudah punya data tidak boleh rusak):
// - Rencana Alokasi: kalau akun sudah punya pos alokasi, SELURUH rencana tamu
//   (pos, tautan kategori/dompet, kategori pemasukan, nominal manual per
//   bulan) dilewati supaya dua rencana tidak tercampur. Batas per kategori
//   tetap diimpor (yang kategorinya belum punya batas).
// - Tanggal gajian: kalau akun sudah punya tanggal gajian selain 1 atau
//   sudah punya tanggal mulai khusus, pengaturan tamu dilewati seluruhnya
//   (tanggal mulai khusus hanya bermakna untuk tanggal gajian pemiliknya).
//   Selain itu, tanggal gajian dan tanggal mulai khusus tamu dipakai.
// - Jatah jajan: kalau akun sudah punya rencana jajan, punya tamu dilewati.
//   Kategori jajan yang tak ketemu padanannya dibuang; kalau tak ada yang
//   tersisa, rencananya tidak dibuat.
// - Baris lain (dompet, transaksi, impian, jadwal, talangan) selalu
//   ditambahkan; yang id-nya sudah ada milik user ini dilewati (aman
//   dicoba ulang), milik user lain membuat seluruh impor ditolak.
//
// Driver DB-nya tanpa transaksi, jadi urutan insert dibuat aman FK dan
// semua insert idempotent (onConflictDoNothing): kalau terputus di tengah,
// mencoba lagi melanjutkan sisanya tanpa duplikat.
export async function importGuestData(input: GuestImportInput) {
  const userId = await requireUserId();
  const parsed = guestImportSchema.safeParse(input);
  if (!parsed.success) return { error: INVALID };
  const data = parsed.data;
  if (hasDanglingRefs(data)) return { error: INVALID };
  const orderedTransactions = orderByFeeDepth(data.transactions);
  if (!orderedTransactions) return { error: INVALID };

  try {
    const [existingCategories, existingBucket, settingsRow, anyOverride, snackRow] =
      await Promise.all([
        db.query.categories.findMany({ where: eq(categories.userId, userId) }),
        db
          .select({ id: allocationBuckets.id })
          .from(allocationBuckets)
          .where(eq(allocationBuckets.userId, userId))
          .limit(1),
        db.query.userSettings.findFirst({ where: eq(userSettings.userId, userId) }),
        db
          .select({ month: paydayOverrides.month })
          .from(paydayOverrides)
          .where(eq(paydayOverrides.userId, userId))
          .limit(1),
        db.query.snackPlans.findFirst({ where: eq(snackPlans.userId, userId) }),
      ]);

    // ---- kategori: petakan ke kategori akun, sisanya dibuat baru ----
    const categoryIdMap = new Map<string, string>();
    const categoriesToInsert: (typeof categories.$inferInsert)[] = [];
    for (const c of data.categories) {
      if (c.isDefault) {
        const match = existingCategories.find(
          (ec) => ec.isDefault && ec.type === c.type && ec.icon === c.icon
        );
        if (match) categoryIdMap.set(c.id, match.id);
        // tidak ketemu -> sengaja tidak di-insert; data yang memakainya jadi
        // "tanpa kategori" (null) atau dibuang (tautan, batas, jajan)
        continue;
      }
      const match = existingCategories.find(
        (ec) => ec.name === c.name && ec.type === c.type
      );
      if (match) {
        categoryIdMap.set(c.id, match.id);
      } else {
        categoryIdMap.set(c.id, c.id);
        categoriesToInsert.push({
          id: c.id,
          userId,
          name: c.name,
          type: c.type,
          icon: c.icon,
          color: c.color,
          isDefault: c.isDefault,
          createdAt: toDate(c.createdAt),
        });
      }
    }
    const mapCategory = (id: string | null) => (id ? (categoryIdMap.get(id) ?? null) : null);
    // Lewati duplikat setelah dipetakan (dua kategori tamu bisa jatuh ke satu
    // kategori akun) karena kolom categoryId jadi primary key di tabel tautan.
    const mappedUnique = <T extends { categoryId: string }>(rows: T[]) => {
      const seen = new Set<string>();
      const out: (T & { categoryId: string })[] = [];
      for (const r of rows) {
        const mapped = categoryIdMap.get(r.categoryId);
        if (!mapped || seen.has(mapped)) continue;
        seen.add(mapped);
        out.push({ ...r, categoryId: mapped });
      }
      return out;
    };

    const importPlan = existingBucket.length === 0;
    const hasPaydaySettings =
      (settingsRow?.paydayDay ?? 1) > 1 || anyOverride.length > 0;
    const importPayday = !hasPaydaySettings;

    // ---- tolak kalau ada id yang sudah dipakai user lain ----
    const collisions = await Promise.all([
      takenByOthers(wallets, wallets.id, wallets.userId, data.wallets.map((w) => w.id), userId),
      takenByOthers(categories, categories.id, categories.userId, categoriesToInsert.map((c) => c.id!), userId),
      takenByOthers(transactions, transactions.id, transactions.userId, data.transactions.map((t) => t.id), userId),
      takenByOthers(recurringRules, recurringRules.id, recurringRules.userId, data.recurringRules.map((r) => r.id), userId),
      takenByOthers(goals, goals.id, goals.userId, data.goals.map((g) => g.id), userId),
      takenByOthers(splits, splits.id, splits.userId, data.splits.map((s) => s.id), userId),
      takenByOthers(splitMembers, splitMembers.id, splitMembers.userId, data.splitMembers.map((m) => m.id), userId),
      takenByOthers(splitPayments, splitPayments.id, splitPayments.userId, data.splitPayments.map((p) => p.id), userId),
      importPlan
        ? takenByOthers(allocationBuckets, allocationBuckets.id, allocationBuckets.userId, data.allocationBuckets.map((b) => b.id), userId)
        : false,
      importPlan
        ? takenByOthers(allocationIncomeOverrides, allocationIncomeOverrides.id, allocationIncomeOverrides.userId, data.allocationIncomeOverrides.map((o) => o.id), userId)
        : false,
    ]);
    if (collisions.some(Boolean)) return { error: INVALID };

    // ---- insert, urutan aman FK ----
    for (const part of chunks(categoriesToInsert, INSERT_CHUNK)) {
      await db.insert(categories).values(part).onConflictDoNothing();
    }

    for (const part of chunks(data.wallets, INSERT_CHUNK)) {
      await db
        .insert(wallets)
        .values(
          part.map((w) => ({
            id: w.id,
            userId,
            name: w.name,
            type: w.type,
            initialBalance: w.initialBalance,
            color: w.color,
            createdAt: toDate(w.createdAt),
          }))
        )
        .onConflictDoNothing();
    }

    if (importPlan) {
      for (const part of chunks(data.allocationBuckets, INSERT_CHUNK)) {
        await db
          .insert(allocationBuckets)
          .values(
            part.map((b) => ({
              id: b.id,
              userId,
              name: b.name,
              percent: b.percent,
              kind: b.kind,
              color: b.color,
              sortOrder: b.sortOrder,
              createdAt: toDate(b.createdAt),
            }))
          )
          .onConflictDoNothing();
      }
    }

    // induk dulu, biaya admin sesudahnya (lihat orderByFeeDepth)
    for (const part of chunks(orderedTransactions, INSERT_CHUNK)) {
      await db
        .insert(transactions)
        .values(
          part.map((t) => ({
            id: t.id,
            userId,
            walletId: t.walletId,
            categoryId: mapCategory(t.categoryId),
            type: t.type,
            amount: t.amount,
            date: t.date,
            note: t.note,
            transferToWalletId: t.transferToWalletId,
            feeForId: t.feeForId,
            createdAt: toDate(t.createdAt),
          }))
        )
        .onConflictDoNothing();
    }

    for (const part of chunks(data.recurringRules, INSERT_CHUNK)) {
      await db
        .insert(recurringRules)
        .values(
          part.map((r) => ({
            id: r.id,
            userId,
            walletId: r.walletId,
            categoryId: mapCategory(r.categoryId),
            type: r.type,
            amount: r.amount,
            note: r.note,
            transferToWalletId: r.transferToWalletId,
            frequency: r.frequency,
            startDate: r.startDate,
            nextRun: r.nextRun,
            active: r.active,
            createdAt: toDate(r.createdAt),
          }))
        )
        .onConflictDoNothing();
    }

    for (const part of chunks(data.goals, INSERT_CHUNK)) {
      await db
        .insert(goals)
        .values(
          part.map((g) => ({
            id: g.id,
            userId,
            name: g.name,
            targetAmount: g.targetAmount,
            savedAmount: g.savedAmount,
            walletId: g.walletId,
            color: g.color,
            targetDate: g.targetDate,
            createdAt: toDate(g.createdAt),
          }))
        )
        .onConflictDoNothing();
    }

    for (const part of chunks(data.splits, INSERT_CHUNK)) {
      await db
        .insert(splits)
        .values(
          part.map((s) => ({
            id: s.id,
            userId,
            title: s.title,
            total: s.total,
            date: s.date,
            note: s.note,
            walletId: s.walletId,
            transactionId: s.transactionId,
            createdAt: toDate(s.createdAt),
          }))
        )
        .onConflictDoNothing();
    }

    for (const part of chunks(data.splitMembers, INSERT_CHUNK)) {
      await db
        .insert(splitMembers)
        .values(
          part.map((m) => ({
            id: m.id,
            splitId: m.splitId,
            userId,
            name: m.name,
            isSelf: m.isSelf,
            amount: m.amount,
            sortOrder: m.sortOrder,
            createdAt: toDate(m.createdAt),
          }))
        )
        .onConflictDoNothing();
    }

    for (const part of chunks(data.splitPayments, INSERT_CHUNK)) {
      await db
        .insert(splitPayments)
        .values(
          part.map((p) => ({
            id: p.id,
            memberId: p.memberId,
            userId,
            amount: p.amount,
            date: p.date,
            transactionId: p.transactionId,
            createdAt: toDate(p.createdAt),
          }))
        )
        .onConflictDoNothing();
    }

    // ---- Alokasi ----
    const categoryLinks = importPlan ? mappedUnique(data.allocationCategoryLinks) : [];
    const walletLinks = importPlan ? data.allocationWalletLinks : [];
    const incomeCategories = importPlan ? mappedUnique(data.allocationIncomeCategories) : [];
    const incomeOverrides = importPlan ? data.allocationIncomeOverrides : [];
    const limits = mappedUnique(data.categoryLimits);

    for (const part of chunks(categoryLinks, INSERT_CHUNK)) {
      await db
        .insert(allocationCategoryLinks)
        .values(part.map((l) => ({ categoryId: l.categoryId, bucketId: l.bucketId, userId })))
        .onConflictDoNothing();
    }
    for (const part of chunks(walletLinks, INSERT_CHUNK)) {
      await db
        .insert(allocationWalletLinks)
        .values(part.map((l) => ({ walletId: l.walletId, bucketId: l.bucketId, userId })))
        .onConflictDoNothing();
    }
    for (const part of chunks(incomeCategories, INSERT_CHUNK)) {
      await db
        .insert(allocationIncomeCategories)
        .values(part.map((l) => ({ categoryId: l.categoryId, userId })))
        .onConflictDoNothing();
    }
    // dihitung dari baris yang benar-benar masuk: batas kategori yang sudah
    // ada di akun (PK categoryId) tidak ditimpa dan tidak ikut terhitung
    let limitsImported = 0;
    for (const part of chunks(limits, INSERT_CHUNK)) {
      const added = await db
        .insert(categoryLimits)
        .values(part.map((l) => ({ categoryId: l.categoryId, userId, amount: l.amount })))
        .onConflictDoNothing()
        .returning({ categoryId: categoryLimits.categoryId });
      limitsImported += added.length;
    }
    for (const part of chunks(incomeOverrides, INSERT_CHUNK)) {
      await db
        .insert(allocationIncomeOverrides)
        .values(
          part.map((o) => ({
            id: o.id,
            userId,
            month: o.month,
            amount: o.amount,
            createdAt: toDate(o.createdAt),
          }))
        )
        .onConflictDoNothing();
    }

    // ---- tanggal gajian ----
    const overrideEntries = Object.entries(data.settings.paydayOverrides);
    const paydayHasContent = data.settings.paydayDay > 1 || overrideEntries.length > 0;
    if (importPayday && paydayHasContent) {
      await db
        .insert(userSettings)
        .values({ userId, paydayDay: data.settings.paydayDay })
        .onConflictDoUpdate({
          target: userSettings.userId,
          set: { paydayDay: data.settings.paydayDay, updatedAt: new Date() },
        });
      for (const part of chunks(overrideEntries, INSERT_CHUNK)) {
        await db
          .insert(paydayOverrides)
          .values(part.map(([month, startDate]) => ({ userId, month, startDate })))
          .onConflictDoNothing();
      }
    }

    // ---- jatah jajan ----
    const snackCategoryIds = data.snack
      ? [
          ...new Set(
            data.snack.categoryIds
              .map((id) => categoryIdMap.get(id))
              .filter((id): id is string => !!id)
          ),
        ]
      : [];
    const importSnack = !!data.snack && !snackRow && snackCategoryIds.length > 0;
    if (importSnack && data.snack) {
      await db
        .insert(snackPlans)
        .values({ userId, monthlyLimit: String(data.snack.monthlyLimit) })
        .onConflictDoNothing();
      for (const part of chunks(snackCategoryIds, INSERT_CHUNK)) {
        await db
          .insert(snackCategories)
          .values(part.map((categoryId) => ({ categoryId, userId })))
          .onConflictDoNothing();
      }
    }

    PATHS.forEach((p) => revalidatePath(p));
    return {
      success: true as const,
      walletsImported: data.wallets.length,
      categoriesImported: categoriesToInsert.length,
      transactionsImported: data.transactions.length,
      recurringImported: data.recurringRules.length,
      goalsImported: data.goals.length,
      splitsImported: data.splits.length,
      allocationBucketsImported: importPlan ? data.allocationBuckets.length : 0,
      categoryLimitsImported: limitsImported,
      paydayImported: importPayday && paydayHasContent,
      snackImported: importSnack,
      // rencana alokasi tamu ada tapi dilewati karena akun sudah punya
      allocationSkipped: !importPlan && data.allocationBuckets.length > 0,
    };
  } catch (error) {
    // detail (mis. nama constraint) hanya di log server, tidak dikirim ke klien
    console.error("importGuestData gagal", error);
    return { error: FAILED };
  }
}
