"use client";

// Lapisan data untuk "mode tanpa akun": meniru bentuk & perilaku
// src/db/queries.ts + src/actions/*.ts, tapi baca/tulis ke localStorage
// alih-alih database. Dipakai oleh halaman di src/app/guest/*.
//
// Dibuat terpisah dari action server (bukan reimplementasi lewat DB lokal)
// karena guest mode memang tidak boleh menyentuh server sama sekali —
// itu keputusan produknya, bukan cuma soal performa.
//
// State-nya dibaca lewat useSyncExternalStore (pola yang sama dengan
// balance-toggle.tsx), bukan useEffect+setState, supaya konsisten dengan
// aturan lint proyek ini (react-hooks/set-state-in-effect) dan aman dari
// hydration mismatch: render pertama di server & saat hydrate memakai
// EMPTY_SNAPSHOT yang tetap, baru diganti data asli setelah hydrate.
import { useSyncExternalStore } from "react";
import type {
  AllocationBucket,
  AllocationCategoryLink,
  AllocationIncomeCategory,
  AllocationIncomeOverride,
  AllocationWalletLink,
  Category,
  CategoryLimit,
  Goal,
  RecurringRule,
  Split,
  SplitMember,
  SplitPayment,
  Transaction,
  TransactionType,
  Wallet,
} from "@/db/schema";
import type { PaydayPlan } from "@/lib/period";
import type { TransactionFilters, TransactionRow, WalletWithBalance } from "@/db/queries";
import type { ActionResult } from "@/lib/action-toast";
import { DEFAULT_CATEGORIES } from "@/lib/default-categories";
import { todayString } from "@/lib/format";
import {
  FEE_CATEGORY_COLOR,
  FEE_CATEGORY_ICON,
  FEE_CATEGORY_NAME,
  FEE_NOTE,
  feeApplies,
} from "@/lib/fee";
import {
  EMPTY_WALLET_USAGE,
  walletDeleteBlockedMessage,
  type WalletUsage,
} from "@/lib/wallet-usage";
import {
  adjustBalanceSchema,
  categorySchema,
  deletedTransactionsSchema,
  guestImportSchema,
  transactionSchema,
  walletSchema,
  type AdjustBalanceInput,
  type CategoryInput,
  type DeletedTransactions,
  type GuestImportData,
  type TransactionInput,
  type WalletInput,
} from "@/lib/zod-schemas";

const STORAGE_KEY = "duitku-guest-data";
export const GUEST_USER_ID = "guest";

// Isi localStorage meniru tabel-tabel di src/db/schema.ts: satu array per
// tabel dengan bentuk baris yang sama (userId selalu GUEST_USER_ID), supaya
// logika hitung dan migrasi ke akun bisa memakai bentuk data yang sama.
export type GuestData = {
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  goals: Goal[];
  splits: Split[];
  splitMembers: SplitMember[];
  splitPayments: SplitPayment[];
  allocationBuckets: AllocationBucket[];
  allocationCategoryLinks: AllocationCategoryLink[];
  allocationWalletLinks: AllocationWalletLink[];
  allocationIncomeCategories: AllocationIncomeCategory[];
  categoryLimits: CategoryLimit[];
  allocationIncomeOverrides: AllocationIncomeOverride[];
  // tanggal gajian + tanggal mulai khusus per periode (kunci "YYYY-MM")
  settings: { paydayDay: number; paydayOverrides: Record<string, string> };
  // Jatah jajan; null = belum diatur
  snack: { monthlyLimit: number; categoryIds: string[] } | null;
};

// Ditulis dengan literal baru tiap panggilan supaya array kosong tidak
// dipakai bersama antar-snapshot (komponen boleh menganggapnya immutable).
function emptyGuestData(): GuestData {
  return {
    wallets: [],
    categories: [],
    transactions: [],
    recurringRules: [],
    goals: [],
    splits: [],
    splitMembers: [],
    splitPayments: [],
    allocationBuckets: [],
    allocationCategoryLinks: [],
    allocationWalletLinks: [],
    allocationIncomeCategories: [],
    categoryLimits: [],
    allocationIncomeOverrides: [],
    settings: { paydayDay: 1, paydayOverrides: {} },
    snack: null,
  };
}

const EMPTY_SNAPSHOT: GuestData = emptyGuestData();

function makeId(): string {
  return crypto.randomUUID();
}

export { makeId as makeGuestId };

// Data lama di localStorage (sebelum fitur lain ada) hanya punya tiga
// array; isi sisanya dengan nilai kosong supaya semua halaman aman dibaca.
export function normalizeGuestData(raw: Partial<GuestData>): GuestData {
  const base = emptyGuestData();
  const merged = { ...base, ...raw } as GuestData;
  merged.settings = { ...base.settings, ...(raw.settings ?? {}) };
  merged.settings.paydayOverrides = { ...(raw.settings?.paydayOverrides ?? {}) };
  merged.snack = raw.snack ?? null;
  return pruneGuestData(merged);
}

// Meniru aturan foreign key di DB (cascade / set null) supaya data tidak
// pernah punya referensi menggantung, apa pun yang menghapus atau mengubah
// baris. Dijalankan di setiap commit() dan saat membaca data. Mengembalikan
// data yang sama (referensi sama) kalau tidak ada yang perlu dibersihkan.
export function pruneGuestData(data: GuestData): GuestData {
  let d = data;
  const set = (patch: Partial<GuestData>) => {
    d = { ...d, ...patch };
  };

  // 1. transaksi: dompet (atau dompet tujuan) hilang -> hapus; kategori
  //    hilang -> kosongkan; biaya admin yatim -> hapus (cascade feeForId)
  const walletIds = new Set(d.wallets.map((w) => w.id));
  const categoryIds = new Set(d.categories.map((c) => c.id));
  let txs = d.transactions;
  const badTx = txs.some(
    (t) =>
      !walletIds.has(t.walletId) ||
      (t.transferToWalletId && !walletIds.has(t.transferToWalletId)) ||
      (t.categoryId && !categoryIds.has(t.categoryId))
  );
  if (badTx) {
    txs = txs
      .filter(
        (t) =>
          walletIds.has(t.walletId) &&
          (!t.transferToWalletId || walletIds.has(t.transferToWalletId))
      )
      .map((t) =>
        t.categoryId && !categoryIds.has(t.categoryId)
          ? { ...t, categoryId: null }
          : t
      );
  }
  // biaya admin yatim: ulangi sampai stabil (induk bisa berantai hanya satu
  // tingkat, jadi satu putaran cukup, tapi aman kalau data hasil impor aneh)
  for (;;) {
    const ids = new Set(txs.map((t) => t.id));
    const next = txs.filter((t) => !t.feeForId || ids.has(t.feeForId));
    if (next.length === txs.length) break;
    txs = next;
  }
  if (txs !== d.transactions) set({ transactions: txs });
  const txIds = new Set(d.transactions.map((t) => t.id));

  // 2. jadwal berulang
  if (
    d.recurringRules.some(
      (r) =>
        !walletIds.has(r.walletId) ||
        (r.transferToWalletId && !walletIds.has(r.transferToWalletId)) ||
        (r.categoryId && !categoryIds.has(r.categoryId))
    )
  ) {
    set({
      recurringRules: d.recurringRules
        .filter(
          (r) =>
            walletIds.has(r.walletId) &&
            (!r.transferToWalletId || walletIds.has(r.transferToWalletId))
        )
        .map((r) =>
          r.categoryId && !categoryIds.has(r.categoryId)
            ? { ...r, categoryId: null }
            : r
        ),
    });
  }

  // 3. impian: dompet hilang -> lepas (set null)
  if (d.goals.some((g) => g.walletId && !walletIds.has(g.walletId))) {
    set({
      goals: d.goals.map((g) =>
        g.walletId && !walletIds.has(g.walletId) ? { ...g, walletId: null } : g
      ),
    });
  }

  // 4. talangan: dompet / transaksi hilang -> lepas (set null); anggota
  //    tanpa talangan -> hapus; pembayaran tanpa anggota atau tanpa transaksi
  //    yang dirujuknya -> hapus
  if (
    d.splits.some(
      (s) =>
        (s.walletId && !walletIds.has(s.walletId)) ||
        (s.transactionId && !txIds.has(s.transactionId))
    )
  ) {
    set({
      splits: d.splits.map((s) => ({
        ...s,
        walletId: s.walletId && !walletIds.has(s.walletId) ? null : s.walletId,
        transactionId:
          s.transactionId && !txIds.has(s.transactionId) ? null : s.transactionId,
      })),
    });
  }
  const splitIds = new Set(d.splits.map((s) => s.id));
  if (d.splitMembers.some((m) => !splitIds.has(m.splitId))) {
    set({ splitMembers: d.splitMembers.filter((m) => splitIds.has(m.splitId)) });
  }
  const memberIds = new Set(d.splitMembers.map((m) => m.id));
  if (
    d.splitPayments.some(
      (p) => !memberIds.has(p.memberId) || (p.transactionId && !txIds.has(p.transactionId))
    )
  ) {
    set({
      splitPayments: d.splitPayments.filter(
        (p) => memberIds.has(p.memberId) && (!p.transactionId || txIds.has(p.transactionId))
      ),
    });
  }

  // 5. Alokasi
  const bucketIds = new Set(d.allocationBuckets.map((b) => b.id));
  if (
    d.allocationCategoryLinks.some(
      (l) => !categoryIds.has(l.categoryId) || !bucketIds.has(l.bucketId)
    )
  ) {
    set({
      allocationCategoryLinks: d.allocationCategoryLinks.filter(
        (l) => categoryIds.has(l.categoryId) && bucketIds.has(l.bucketId)
      ),
    });
  }
  if (
    d.allocationWalletLinks.some(
      (l) => !walletIds.has(l.walletId) || !bucketIds.has(l.bucketId)
    )
  ) {
    set({
      allocationWalletLinks: d.allocationWalletLinks.filter(
        (l) => walletIds.has(l.walletId) && bucketIds.has(l.bucketId)
      ),
    });
  }
  if (d.allocationIncomeCategories.some((l) => !categoryIds.has(l.categoryId))) {
    set({
      allocationIncomeCategories: d.allocationIncomeCategories.filter((l) =>
        categoryIds.has(l.categoryId)
      ),
    });
  }
  if (d.categoryLimits.some((l) => !categoryIds.has(l.categoryId))) {
    set({
      categoryLimits: d.categoryLimits.filter((l) => categoryIds.has(l.categoryId)),
    });
  }

  // 6. jatah jajan: kategori hilang -> dibuang dari daftar
  if (d.snack && d.snack.categoryIds.some((id) => !categoryIds.has(id))) {
    set({
      snack: {
        ...d.snack,
        categoryIds: d.snack.categoryIds.filter((id) => categoryIds.has(id)),
      },
    });
  }

  return d;
}

// Tanggal gajian dan tanggal mulai khusus tiap periode, bentuk yang dipakai
// src/lib/period.ts.
export function computeGuestPayday(data: GuestData): PaydayPlan {
  return {
    day: data.settings.paydayDay,
    overrides: data.settings.paydayOverrides,
  };
}

function freshData(): GuestData {
  const now = new Date();
  return {
    ...emptyGuestData(),
    categories: DEFAULT_CATEGORIES.map((c) => ({
      id: makeId(),
      userId: GUEST_USER_ID,
      name: c.name,
      type: c.type,
      icon: c.icon,
      color: c.color,
      isDefault: true,
      createdAt: now,
    })),
  };
}

// createdAt disimpan sebagai string ISO di JSON, dibalikin ke Date saat
// dibaca supaya tipenya tetap cocok dengan Wallet/Category/Transaction
// yang dipakai komponen UI yang sama dengan mode login.
function reviveDates(key: string, value: unknown) {
  if (key === "createdAt" && typeof value === "string") return new Date(value);
  return value;
}

let cache: GuestData | null = null;
const listeners = new Set<() => void>();

function readFromStorage(): GuestData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = freshData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    return normalizeGuestData(JSON.parse(raw, reviveDates) as Partial<GuestData>);
  } catch {
    const fresh = freshData();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    return fresh;
  }
}

// Snapshot stabil untuk useSyncExternalStore: baca sekali dari localStorage
// per sesi, sesudahnya selalu dari cache in-memory sampai ada commit() baru.
export function loadGuestData(): GuestData {
  if (typeof window === "undefined") return EMPTY_SNAPSHOT;
  if (!cache) cache = readFromStorage();
  return cache;
}

// Selalu ganti referensi top-level (bukan mutasi in place) supaya
// useSyncExternalStore mendeteksi perubahan lewat Object.is, lalu simpan
// ke localStorage & beri tahu semua pemakai useGuestData().
function commit(data: GuestData) {
  const clean = pruneGuestData(data);
  cache = clean;
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  }
  listeners.forEach((l) => l());
}

// Dipakai modul fitur di src/lib/guest/*: ubah data lewat fungsi murni yang
// menerima data sekarang dan mengembalikan data baru (jangan mutasi in place).
export function commitGuestData(data: GuestData) {
  commit(data);
}

export function updateGuestData(fn: (current: GuestData) => GuestData) {
  commit(fn(loadGuestData()));
}

function subscribeGuestData(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

// Hook reaktif dipakai halaman guest — re-render otomatis tiap ada mutasi,
// tanpa useEffect/setState manual.
export function useGuestData(): GuestData {
  return useSyncExternalStore(subscribeGuestData, loadGuestData, () => EMPTY_SNAPSHOT);
}

// Dipakai GuestMigrationCheck (dirender di (app)/layout.tsx) untuk tahu
// kapan menawarkan migrasi, reaktif terhadap clearGuestData() sesudah
// migrasi selesai — tanpa useEffect/setState manual.
export function useHasGuestData(): boolean {
  return useSyncExternalStore(subscribeGuestData, hasGuestData, () => false);
}

// Dipakai untuk menawarkan migrasi ke akun setelah login/daftar —
// hanya dianggap "ada data" kalau user benar-benar mencatat sesuatu,
// bukan cuma kategori bawaan yang otomatis terisi.
export function hasGuestData(): boolean {
  if (typeof window === "undefined") return false;
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return false;
  try {
    const data = JSON.parse(raw) as Partial<GuestData>;
    return (
      (data.wallets?.length ?? 0) > 0 ||
      (data.transactions?.length ?? 0) > 0 ||
      (data.goals?.length ?? 0) > 0 ||
      (data.recurringRules?.length ?? 0) > 0 ||
      (data.splits?.length ?? 0) > 0 ||
      (data.allocationBuckets?.length ?? 0) > 0 ||
      (data.categoryLimits?.length ?? 0) > 0 ||
      (data.settings?.paydayDay ?? 1) > 1 ||
      Object.keys(data.settings?.paydayOverrides ?? {}).length > 0 ||
      !!data.snack
    );
  } catch {
    return false;
  }
}

export function clearGuestData() {
  cache = null;
  if (typeof window !== "undefined") localStorage.removeItem(STORAGE_KEY);
  listeners.forEach((l) => l());
}

// ---------- Dompet ----------

// Fungsi murni (terima data sebagai argumen), dipakai di halaman lewat
// useMemo(() => computeWalletsWithBalances(data), [data]).
export function computeWalletsWithBalances(data: GuestData): WalletWithBalance[] {
  return data.wallets.map((w) => {
    let delta = 0;
    for (const t of data.transactions) {
      const amount = Number(t.amount);
      if (t.walletId === w.id) {
        // income & adjustment (nilainya sudah bertanda) menambah,
        // expense & transfer keluar mengurangi — sama seperti db/queries.ts
        if (t.type === "income" || t.type === "adjustment") delta += amount;
        else delta -= amount;
      }
      if (t.type === "transfer" && t.transferToWalletId === w.id) {
        delta += amount;
      }
    }
    return { ...w, balance: Number(w.initialBalance) + delta };
  });
}

export async function createGuestWallet(input: WalletInput): Promise<ActionResult> {
  const parsed = walletSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const current = loadGuestData();
  const wallet: Wallet = {
    id: makeId(),
    userId: GUEST_USER_ID,
    name: parsed.data.name,
    type: parsed.data.type,
    initialBalance: String(parsed.data.initialBalance),
    color: parsed.data.color,
    createdAt: new Date(),
  };
  commit({ ...current, wallets: [...current.wallets, wallet] });
  return { success: true };
}

export async function updateGuestWallet(
  id: string,
  input: WalletInput
): Promise<ActionResult> {
  const parsed = walletSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const current = loadGuestData();
  if (!current.wallets.some((w) => w.id === id)) {
    return { error: "Dompet tidak ditemukan" };
  }
  commit({
    ...current,
    wallets: current.wallets.map((w) =>
      w.id === id
        ? {
            ...w,
            name: parsed.data.name,
            type: parsed.data.type,
            initialBalance: String(parsed.data.initialBalance),
            color: parsed.data.color,
          }
        : w
    ),
  });
  return { success: true };
}

// Pemakaian tiap dompet oleh data lain (sama dengan getWalletUsage di
// src/db/queries.ts)
export function computeWalletUsage(data: GuestData): Record<string, WalletUsage> {
  const usage: Record<string, WalletUsage> = {};
  const of = (id: string) => (usage[id] ??= { ...EMPTY_WALLET_USAGE });
  for (const t of data.transactions) {
    if (t.type === "transfer") {
      of(t.walletId).transfers += 1;
      if (t.transferToWalletId) of(t.transferToWalletId).transfers += 1;
    } else {
      of(t.walletId).transactions += 1;
    }
  }
  for (const g of data.goals) {
    if (g.walletId) of(g.walletId).goals += 1;
  }
  for (const l of data.allocationWalletLinks) of(l.walletId).buckets += 1;
  for (const r of data.recurringRules) {
    of(r.walletId).recurring += 1;
    if (r.transferToWalletId) of(r.transferToWalletId).recurring += 1;
  }
  return usage;
}

export async function deleteGuestWallet(id: string): Promise<ActionResult> {
  const current = loadGuestData();
  const usage = computeWalletUsage(current)[id];
  const blocked = usage ? walletDeleteBlockedMessage(usage) : null;
  if (blocked) return { error: blocked };
  commit({
    ...current,
    wallets: current.wallets.filter((w) => w.id !== id),
    // transaksi pada dompet ini ikut terhapus (meniru cascade di DB)
    transactions: current.transactions.filter(
      (t) => t.walletId !== id && t.transferToWalletId !== id
    ),
  });
  return { success: true };
}

export async function adjustGuestWalletBalance(
  walletId: string,
  input: AdjustBalanceInput
): Promise<ActionResult> {
  const parsed = adjustBalanceSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const current = loadGuestData();
  const wallet = computeWalletsWithBalances(current).find((w) => w.id === walletId);
  if (!wallet) return { error: "Dompet tidak ditemukan" };

  const diff = parsed.data.actualBalance - wallet.balance;
  if (diff === 0) {
    return { error: "Saldo sudah sesuai, tidak ada yang perlu disesuaikan" };
  }

  const tx: Transaction = {
    id: makeId(),
    userId: GUEST_USER_ID,
    walletId,
    categoryId: null,
    type: "adjustment",
    amount: String(diff),
    date: todayString(),
    note: parsed.data.note,
    transferToWalletId: null,
    feeForId: null,
    createdAt: new Date(),
  };
  commit({ ...current, transactions: [...current.transactions, tx] });
  return { success: true };
}

// ---------- Kategori ----------

export async function createGuestCategory(input: CategoryInput): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const current = loadGuestData();
  const category: Category = {
    id: makeId(),
    userId: GUEST_USER_ID,
    name: parsed.data.name,
    type: parsed.data.type,
    icon: parsed.data.icon,
    color: parsed.data.color,
    isDefault: false,
    createdAt: new Date(),
  };
  commit({ ...current, categories: [...current.categories, category] });
  return { success: true };
}

export async function updateGuestCategory(
  id: string,
  input: CategoryInput
): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const current = loadGuestData();
  if (!current.categories.some((c) => c.id === id)) {
    return { error: "Kategori tidak ditemukan" };
  }
  commit({
    ...current,
    categories: current.categories.map((c) =>
      c.id === id
        ? {
            ...c,
            name: parsed.data.name,
            type: parsed.data.type,
            icon: parsed.data.icon,
            color: parsed.data.color,
          }
        : c
    ),
  });
  return { success: true };
}

export async function deleteGuestCategory(id: string): Promise<ActionResult> {
  const current = loadGuestData();
  commit({
    ...current,
    categories: current.categories.filter((c) => c.id !== id),
    // transaksi dengan kategori ini tidak ikut terhapus, hanya jadi tanpa
    // kategori (meniru onDelete: "set null" di DB)
    transactions: current.transactions.map((t) =>
      t.categoryId === id ? { ...t, categoryId: null } : t
    ),
  });
  return { success: true };
}

// ---------- Transaksi ----------

function toTransactionValues(data: TransactionInput) {
  return {
    walletId: data.walletId,
    categoryId: data.type === "transfer" ? null : (data.categoryId ?? null),
    type: data.type as TransactionType,
    amount: String(data.amount),
    date: data.date,
    note: data.note || null,
    transferToWalletId:
      data.type === "transfer" ? (data.transferToWalletId ?? null) : null,
  };
}

// Kategori "Biaya Admin" dibuat saat pertama kali dibutuhkan
function withFeeCategory(data: GuestData): { data: GuestData; id: string } {
  const found = data.categories.find(
    (c) => c.name === FEE_CATEGORY_NAME && c.type === "expense"
  );
  if (found) return { data, id: found.id };
  const category: Category = {
    id: makeId(),
    userId: GUEST_USER_ID,
    name: FEE_CATEGORY_NAME,
    type: "expense",
    icon: FEE_CATEGORY_ICON,
    color: FEE_CATEGORY_COLOR,
    isDefault: false,
    createdAt: new Date(),
  };
  return { data: { ...data, categories: [...data.categories, category] }, id: category.id };
}

function guestFeeRow(
  parentId: string,
  base: ReturnType<typeof toTransactionValues>,
  fee: number,
  categoryId: string
): Omit<Transaction, "id" | "createdAt"> {
  return {
    userId: GUEST_USER_ID,
    walletId: base.walletId,
    categoryId,
    type: "expense",
    amount: String(fee),
    date: base.date,
    note: FEE_NOTE,
    transferToWalletId: null,
    feeForId: parentId,
  };
}

export async function createGuestTransaction(
  input: TransactionInput
): Promise<ActionResult> {
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  let current = loadGuestData();
  const values = toTransactionValues(parsed.data);
  const tx: Transaction = {
    id: makeId(),
    userId: GUEST_USER_ID,
    createdAt: new Date(),
    feeForId: null,
    ...values,
  };
  const added: Transaction[] = [tx];
  const fee = feeApplies(parsed.data.type) ? (parsed.data.fee ?? 0) : 0;
  if (fee > 0) {
    const ensured = withFeeCategory(current);
    current = ensured.data;
    added.push({
      id: makeId(),
      createdAt: new Date(),
      ...guestFeeRow(tx.id, values, fee, ensured.id),
    });
  }
  commit({ ...current, transactions: [...current.transactions, ...added] });
  return { success: true };
}

export async function updateGuestTransaction(
  id: string,
  input: TransactionInput
): Promise<ActionResult> {
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  let current = loadGuestData();
  const existing = current.transactions.find((t) => t.id === id);
  if (!existing) return { error: "Transaksi tidak ditemukan" };
  if (existing.feeForId) {
    return { error: "Biaya admin diubah lewat transaksi induknya" };
  }

  const values = toTransactionValues(parsed.data);
  let list = current.transactions.map((t) =>
    t.id === id ? { ...t, ...values } : t
  );
  const child = list.find((t) => t.feeForId === id);
  const fee = feeApplies(parsed.data.type) ? (parsed.data.fee ?? 0) : 0;
  if (fee > 0) {
    const ensured = withFeeCategory(current);
    current = ensured.data;
    const row = guestFeeRow(id, values, fee, ensured.id);
    list = child
      ? list.map((t) => (t.id === child.id ? { ...t, ...row } : t))
      : [...list, { id: makeId(), createdAt: new Date(), ...row }];
  } else if (child) {
    list = list.filter((t) => t.id !== child.id);
  }
  commit({ ...current, transactions: list });
  return { success: true };
}

// Menghapus transaksi beserta biaya admin yang menempel, dan mengembalikan
// isinya (snapshot) supaya bisa diurungkan lewat restoreGuestTransactions.
// Bentuk snapshot sama dengan deleteTransaction di src/actions/transactions.ts,
// termasuk pembayaran dan tautan Talangan yang ikut putus.
export async function deleteGuestTransaction(
  id: string
): Promise<{ success: true; snapshot?: DeletedTransactions }> {
  const current = loadGuestData();
  const parent = current.transactions.find((t) => t.id === id);
  if (!parent) return { success: true };

  // biaya admin yang menempel ikut terhapus (meniru cascade di DB)
  const rows = [parent, ...current.transactions.filter((t) => t.feeForId === id)];
  const ids = new Set(rows.map((r) => r.id));

  const snapshot: DeletedTransactions = {
    transactions: rows.map((r) => ({
      id: r.id,
      walletId: r.walletId,
      categoryId: r.categoryId,
      type: r.type,
      amount: r.amount,
      date: r.date,
      note: r.note,
      transferToWalletId: r.transferToWalletId,
      feeForId: r.feeForId,
      createdAt: r.createdAt.toISOString(),
    })),
    splitLinks: current.splits.flatMap((s) =>
      s.transactionId && ids.has(s.transactionId)
        ? [{ splitId: s.id, transactionId: s.transactionId }]
        : []
    ),
    payments: current.splitPayments.flatMap((p) =>
      p.transactionId && ids.has(p.transactionId)
        ? [
            {
              id: p.id,
              memberId: p.memberId,
              amount: p.amount,
              date: p.date,
              transactionId: p.transactionId,
            },
          ]
        : []
    ),
  };

  // pembayaran Talangan ikut hilang dan tautan Talangan dilepas lewat
  // pruneGuestData (meniru cascade / set null di DB)
  commit({
    ...current,
    transactions: current.transactions.filter((t) => !ids.has(t.id)),
  });
  return { success: true, snapshot };
}

// Urungkan hapus di mode tanpa akun. Aturan dan pesan errornya sama dengan
// restoreTransactions di src/actions/transactions.ts: isi snapshot divalidasi
// ulang, dan sambungan ke Talangan hanya dipulihkan kalau Talangannya masih ada.
export async function restoreGuestTransactions(
  raw: unknown
): Promise<ActionResult> {
  const parsed = deletedTransactionsSchema.safeParse(raw);
  if (!parsed.success) return { error: "Data tidak valid" };
  const snap = parsed.data;
  const current = loadGuestData();

  const walletIds = new Set(current.wallets.map((w) => w.id));
  for (const t of snap.transactions) {
    if (
      !walletIds.has(t.walletId) ||
      (t.transferToWalletId && !walletIds.has(t.transferToWalletId))
    ) {
      return { error: "Dompetnya sudah dihapus, transaksi tidak bisa dipulihkan" };
    }
  }

  const categoryIds = new Set(current.categories.map((c) => c.id));
  const snapIds = new Set(snap.transactions.map((t) => t.id));
  const existing = new Set(current.transactions.map((t) => t.id));
  for (const t of snap.transactions) {
    if (t.feeForId && !snapIds.has(t.feeForId) && !existing.has(t.feeForId)) {
      return { error: "Transaksi induknya sudah tidak ada" };
    }
  }

  // satu perintah di DB: salah satu id sudah ada berarti semuanya gagal
  const createdAt = snap.transactions.map((t) => new Date(t.createdAt));
  if (
    snapIds.size !== snap.transactions.length ||
    snap.transactions.some((t) => existing.has(t.id)) ||
    createdAt.some((d) => Number.isNaN(d.getTime()))
  ) {
    return { error: "Tidak bisa dipulihkan, mungkin sudah dipulihkan" };
  }

  const restored: Transaction[] = snap.transactions.map((t, i) => ({
    id: t.id,
    userId: GUEST_USER_ID,
    walletId: t.walletId,
    categoryId: t.categoryId && categoryIds.has(t.categoryId) ? t.categoryId : null,
    type: t.type,
    amount: t.amount,
    date: t.date,
    note: t.note,
    transferToWalletId: t.transferToWalletId,
    feeForId: t.feeForId,
    createdAt: createdAt[i],
  }));

  // sambungan ke Talangan (kalau orangnya atau Talangannya sudah dihapus,
  // dilewati); pembayaran yang id-nya sudah ada tidak ditimpa
  const memberIds = new Set(current.splitMembers.map((m) => m.id));
  const paymentIds = new Set(current.splitPayments.map((p) => p.id));
  const payments = snap.payments
    .filter((p) => memberIds.has(p.memberId) && !paymentIds.has(p.id))
    .map((p) => ({
      id: p.id,
      memberId: p.memberId,
      userId: GUEST_USER_ID,
      amount: p.amount,
      date: p.date,
      transactionId: p.transactionId,
      createdAt: new Date(),
    }));
  const links = new Map(snap.splitLinks.map((l) => [l.splitId, l.transactionId]));

  commit({
    ...current,
    transactions: [...current.transactions, ...restored],
    splits: current.splits.map((s) =>
      links.has(s.id) ? { ...s, transactionId: links.get(s.id)! } : s
    ),
    splitPayments: [...current.splitPayments, ...payments],
  });
  return { success: true };
}

export function computeTransactionsPage(
  data: GuestData,
  filters: TransactionFilters = {}
): {
  rows: TransactionRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
} {
  const walletMap = new Map(data.wallets.map((w) => [w.id, w]));
  const categoryMap = new Map(data.categories.map((c) => [c.id, c]));
  const q = filters.q?.toLowerCase();

  const filtered = data.transactions.filter((t) => {
    if (filters.type && t.type !== filters.type) return false;
    if (filters.walletId && t.walletId !== filters.walletId) return false;
    if (filters.categoryId && t.categoryId !== filters.categoryId) return false;
    if (filters.dateFrom && t.date < filters.dateFrom) return false;
    if (filters.dateTo && t.date > filters.dateTo) return false;
    if (q && !(t.note ?? "").toLowerCase().includes(q)) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.createdAt < b.createdAt ? 1 : -1;
  });

  const pageSize = filters.pageSize ?? 20;
  const page = Math.max(1, filters.page ?? 1);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const feeByParent = new Map<string, number>();
  for (const t of data.transactions) {
    if (t.feeForId) {
      feeByParent.set(t.feeForId, (feeByParent.get(t.feeForId) ?? 0) + Number(t.amount));
    }
  }

  const rows: TransactionRow[] = paged.map((t) => {
    const wallet = walletMap.get(t.walletId);
    const category = t.categoryId ? categoryMap.get(t.categoryId) : undefined;
    const transferWallet = t.transferToWalletId
      ? walletMap.get(t.transferToWalletId)
      : undefined;
    return {
      id: t.id,
      type: t.type,
      amount: t.amount,
      date: t.date,
      note: t.note,
      walletId: t.walletId,
      walletName: wallet?.name ?? "",
      categoryId: t.categoryId,
      categoryName: category?.name ?? null,
      categoryColor: category?.color ?? null,
      categoryIcon: category?.icon ?? null,
      transferToWalletId: t.transferToWalletId,
      transferToWalletName: transferWallet?.name ?? null,
      feeForId: t.feeForId ?? null,
      fee: String(feeByParent.get(t.id) ?? 0),
    };
  });

  return { rows, total, page, pageSize, totalPages };
}

export function getGuestTransactionsPage(filters: TransactionFilters = {}) {
  return computeTransactionsPage(loadGuestData(), filters);
}

export function computeRecentTransactions(data: GuestData, limit = 8): TransactionRow[] {
  return computeTransactionsPage(data, { pageSize: limit, page: 1 }).rows;
}

export function computeMonthSummary(data: GuestData, month: string) {
  let income = 0;
  let expense = 0;
  for (const t of data.transactions) {
    if (t.date.slice(0, 7) !== month) continue;
    if (t.type === "income") income += Number(t.amount);
    if (t.type === "expense") expense += Number(t.amount);
  }
  return { income, expense };
}

export function computeExpenseByCategory(data: GuestData, month: string) {
  const categoryMap = new Map(data.categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();
  for (const t of data.transactions) {
    if (t.type !== "expense" || t.date.slice(0, 7) !== month) continue;
    const key = t.categoryId ?? "__none__";
    totals.set(key, (totals.get(key) ?? 0) + Number(t.amount));
  }
  return Array.from(totals.entries())
    .map(([categoryId, total]) => {
      const category = categoryId !== "__none__" ? categoryMap.get(categoryId) : undefined;
      return {
        categoryId: categoryId === "__none__" ? null : categoryId,
        name: category?.name ?? "Tanpa Kategori",
        color: category?.color ?? "#737373",
        total,
      };
    })
    .sort((a, b) => b.total - a.total);
}

// Total per kategori (pemasukan dan pengeluaran) di satu bulan, untuk
// halaman Kategori. Kunci = id kategori.
export function computeCategoryTotals(
  data: GuestData,
  month: string
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const t of data.transactions) {
    if (!t.categoryId || t.date.slice(0, 7) !== month) continue;
    if (t.type !== "expense" && t.type !== "income") continue;
    totals[t.categoryId] = (totals[t.categoryId] ?? 0) + Number(t.amount);
  }
  return totals;
}

// ---------- Export ----------

export function exportGuestDataJson(): string {
  return JSON.stringify(loadGuestData(), null, 2);
}

export function exportGuestTransactionsCsv(filters: TransactionFilters = {}): string {
  const TYPE_LABELS: Record<TransactionType, string> = {
    income: "Masuk",
    expense: "Keluar",
    transfer: "Transfer",
    adjustment: "Penyesuaian",
  };
  function csvCell(value: string | null | undefined): string {
    const s = value ?? "";
    return /[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  }

  const { rows } = getGuestTransactionsPage({ ...filters, page: 1, pageSize: 1000000 });
  const header = ["Tanggal", "Tipe", "Kategori", "Dompet", "Dompet Tujuan", "Jumlah", "Catatan"];
  const lines = rows.map((r) =>
    [
      r.date,
      TYPE_LABELS[r.type],
      csvCell(
        r.type === "transfer"
          ? ""
          : r.type === "adjustment"
            ? "Penyesuaian Saldo"
            : (r.categoryName ?? "Tanpa Kategori")
      ),
      csvCell(r.walletName),
      csvCell(r.transferToWalletName),
      r.amount,
      csvCell(r.note),
    ].join(",")
  );
  return "﻿" + [header.join(","), ...lines].join("\r\n");
}

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadGuestDataJson() {
  downloadFile(
    exportGuestDataJson(),
    `duitku-backup-${todayString()}.json`,
    "application/json"
  );
}

export function downloadGuestTransactionsCsv(filters: TransactionFilters = {}) {
  downloadFile(
    exportGuestTransactionsCsv(filters),
    `duitku-transaksi-${todayString()}.csv`,
    "text/csv;charset=utf-8"
  );
}

// Ubah hasil guestImportSchema menjadi GuestData: userId diisi GUEST_USER_ID,
// createdAt dijadikan Date (kosong atau rusak -> sekarang). Referensi
// menggantung dibersihkan lewat normalizeGuestData (pruneGuestData), jadi
// aturan FK-nya sama persis dengan yang berlaku di setiap commit().
export function guestDataFromImport(d: GuestImportData): GuestData {
  const now = new Date();
  const meta = <T extends { createdAt?: string }>(r: T) => ({
    ...r,
    userId: GUEST_USER_ID,
    createdAt: r.createdAt ? new Date(r.createdAt) : now,
  });
  const owned = <T extends object>(r: T) => ({ ...r, userId: GUEST_USER_ID });

  return normalizeGuestData({
    wallets: d.wallets.map(meta),
    categories: d.categories.map(meta),
    transactions: d.transactions.map(meta),
    recurringRules: d.recurringRules.map(meta),
    goals: d.goals.map(meta),
    splits: d.splits.map(meta),
    splitMembers: d.splitMembers.map(meta),
    splitPayments: d.splitPayments.map(meta),
    allocationBuckets: d.allocationBuckets.map(meta),
    allocationCategoryLinks: d.allocationCategoryLinks.map(owned),
    allocationWalletLinks: d.allocationWalletLinks.map(owned),
    allocationIncomeCategories: d.allocationIncomeCategories.map(owned),
    categoryLimits: d.categoryLimits.map(owned),
    allocationIncomeOverrides: d.allocationIncomeOverrides.map(meta),
    settings: d.settings,
    snack: d.snack,
  });
}

// Batas ukuran teks file cadangan sebelum di-parse (kira-kira 50 ribu
// transaksi); lebih dari ini hampir pasti bukan cadangan DuitKu.
const MAX_BACKUP_CHARS = 40_000_000;

// Baca file cadangan (hasil downloadGuestDataJson) tanpa langsung menimpa
// data, supaya UI bisa menampilkan isinya dulu untuk dikonfirmasi.
// Divalidasi ketat: file bisa berasal dari mana saja, dan data yang rusak di
// localStorage akan merusak semua halaman mode tanpa akun. Cadangan lama
// (hanya dompet, kategori, transaksi) tetap terbaca; bidang yang tidak ada
// jadi kosong.
export function readGuestBackup(
  json: string
): { data: GuestData } | { error: string } {
  if (json.length > MAX_BACKUP_CHARS) {
    return { error: "File terlalu besar untuk berupa cadangan DuitKu." };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { error: "File tidak bisa dibaca. Pastikan itu file cadangan DuitKu (.json)." };
  }
  const parsed = guestImportSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: "Isi file tidak sesuai format cadangan DuitKu." };
  }
  return { data: guestDataFromImport(parsed.data) };
}

// Menimpa seluruh data mode tanpa akun di browser ini dengan isi cadangan.
export function restoreGuestBackup(data: GuestData) {
  commit(data);
}
