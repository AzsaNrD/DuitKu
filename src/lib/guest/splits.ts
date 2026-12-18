"use client";

// Talangan di "mode tanpa akun": meniru getSplits (src/db/queries.ts) dan
// src/actions/splits.ts, tapi memakai data localStorage lewat guest-store.
// Server memakai INSERT terpisah tanpa transaksi DB; di sini tiap aksi cukup
// satu updateGuestData() yang atomik. Pesan error sengaja sama persis.
import type {
  Category,
  Split,
  SplitMember,
  SplitPayment,
  Transaction,
} from "@/db/schema";
import type { SplitMemberView, SplitView } from "@/db/queries";
import type { ActionResult } from "@/lib/action-toast";
import {
  GUEST_USER_ID,
  loadGuestData,
  makeGuestId,
  updateGuestData,
  type GuestData,
} from "@/lib/guest-store";
import {
  equalShares,
  REPAYMENT_CATEGORY,
  summarizeSplit,
  type SplitMemberInput,
} from "@/lib/split";
import {
  splitMemberSchema,
  splitPaymentSchema,
  splitSchema,
  splitUpdateSchema,
  type SplitInput,
  type SplitMemberInputValues,
  type SplitPaymentInput,
  type SplitUpdateInput,
} from "@/lib/zod-schemas";

const firstError = (issues: { message: string }[]) =>
  issues[0]?.message ?? "Data tidak valid";

// Urutan terbaru dulu. createdAt bisa kembar (milidetik yang sama), padahal di
// DB tiap baris punya waktu yang unik; yang dimasukkan belakangan dianggap
// lebih baru.
function newestFirst<T extends { createdAt: Date }>(
  list: T[],
  primary: (a: T, b: T) => number
): T[] {
  return list
    .map((row, i) => ({ row, i }))
    .sort(
      (a, b) =>
        primary(a.row, b.row) ||
        b.row.createdAt.getTime() - a.row.createdAt.getTime() ||
        b.i - a.i
    )
    .map(({ row }) => row);
}

// Orang di satu talangan, urut sortOrder lalu waktu dibuat (sama dengan
// orderBy di getSplits dan loadSplit)
function sortMembers(members: SplitMember[]): SplitMember[] {
  return members
    .map((m, i) => ({ m, i }))
    .sort(
      (a, b) =>
        a.m.sortOrder - b.m.sortOrder ||
        a.m.createdAt.getTime() - b.m.createdAt.getTime() ||
        a.i - b.i
    )
    .map(({ m }) => m);
}

const byDateDesc = (a: { date: string }, b: { date: string }) =>
  a.date < b.date ? 1 : a.date > b.date ? -1 : 0;

export function computeSplits(data: GuestData): SplitView[] {
  const walletName = new Map(data.wallets.map((w) => [w.id, w.name]));

  const paymentsBy = new Map<string, SplitMemberView["payments"]>();
  for (const p of newestFirst(data.splitPayments, byDateDesc)) {
    const list = paymentsBy.get(p.memberId) ?? [];
    list.push({
      id: p.id,
      amount: Number(p.amount),
      date: p.date,
      inWallet: !!p.transactionId,
    });
    paymentsBy.set(p.memberId, list);
  }

  const membersBy = new Map<string, SplitMemberView[]>();
  for (const m of sortMembers(data.splitMembers)) {
    const payments = paymentsBy.get(m.id) ?? [];
    const list = membersBy.get(m.splitId) ?? [];
    list.push({
      id: m.id,
      name: m.name,
      isSelf: m.isSelf,
      amount: m.amount === null ? null : Number(m.amount),
      paid: payments.reduce((s, p) => s + p.amount, 0),
      payments,
    });
    membersBy.set(m.splitId, list);
  }

  return newestFirst(data.splits, byDateDesc).map((s) => ({
    id: s.id,
    title: s.title,
    total: Number(s.total),
    date: s.date,
    note: s.note,
    walletId: s.walletId,
    walletName: s.walletId ? (walletName.get(s.walletId) ?? null) : null,
    hasExpense: !!s.transactionId,
    members: membersBy.get(s.id) ?? [],
  }));
}

// satu talangan beserta orang dan total pembayarannya (setara loadSplit di
// server), atau null kalau tidak ada
function loadSplit(data: GuestData, splitId: string) {
  const split = data.splits.find((s) => s.id === splitId);
  if (!split) return null;
  const members = sortMembers(data.splitMembers.filter((m) => m.splitId === splitId));
  const paidBy = new Map<string, number>();
  for (const p of data.splitPayments) {
    paidBy.set(p.memberId, (paidBy.get(p.memberId) ?? 0) + Number(p.amount));
  }
  return {
    split,
    members: members.map((m) => ({
      row: m,
      id: m.id,
      name: m.name,
      isSelf: m.isSelf,
      amount: m.amount === null ? null : Number(m.amount),
      paid: paidBy.get(m.id) ?? 0,
    })),
  };
}

// Kategori pemasukan untuk uang yang dikembalikan teman, dibuat saat pertama
// dibutuhkan (seperti kategori "Biaya Admin")
function withRepaymentCategory(data: GuestData): { data: GuestData; id: string } {
  const found = data.categories.find(
    (c) => c.name === REPAYMENT_CATEGORY.name && c.type === "income"
  );
  if (found) return { data, id: found.id };
  const category: Category = {
    id: makeGuestId(),
    userId: GUEST_USER_ID,
    name: REPAYMENT_CATEGORY.name,
    type: "income",
    icon: REPAYMENT_CATEGORY.icon,
    color: REPAYMENT_CATEGORY.color,
    isDefault: false,
    createdAt: new Date(),
  };
  return { data: { ...data, categories: [...data.categories, category] }, id: category.id };
}

export async function createGuestSplit(input: SplitInput): Promise<ActionResult> {
  const parsed = splitSchema.safeParse(input);
  if (!parsed.success) return { error: firstError(parsed.error.issues) };
  const d = parsed.data;
  const current = loadGuestData();

  if (d.recordExpense) {
    const wallet = current.wallets.find((w) => w.id === d.walletId);
    const category = current.categories.find(
      (c) => c.id === d.categoryId && c.type === "expense"
    );
    if (!wallet) return { error: "Dompet tidak ditemukan" };
    if (!category) return { error: "Kategori tidak ditemukan" };
  }

  const now = new Date();
  const splitId = makeGuestId();
  const transactionId = d.recordExpense ? makeGuestId() : null;

  const transaction: Transaction | null = transactionId
    ? {
        id: transactionId,
        userId: GUEST_USER_ID,
        walletId: d.walletId!,
        categoryId: d.categoryId!,
        type: "expense",
        amount: String(d.total),
        date: d.date,
        note: d.title,
        transferToWalletId: null,
        feeForId: null,
        createdAt: now,
      }
    : null;

  const split: Split = {
    id: splitId,
    userId: GUEST_USER_ID,
    title: d.title,
    total: String(d.total),
    date: d.date,
    note: d.note || null,
    walletId: d.recordExpense ? d.walletId! : null,
    transactionId,
    createdAt: now,
  };

  const member = (
    name: string,
    isSelf: boolean,
    amount: number | undefined,
    sortOrder: number
  ): SplitMember => ({
    id: makeGuestId(),
    splitId,
    userId: GUEST_USER_ID,
    name,
    isSelf,
    amount: amount ? String(amount) : null,
    sortOrder,
    createdAt: now,
  });
  const rows: SplitMember[] = [];
  if (d.includeSelf) rows.push(member("Saya", true, d.selfAmount, 0));
  d.members.forEach((m, i) => rows.push(member(m.name, false, m.amount, i + 1)));

  updateGuestData((cur) => ({
    ...cur,
    transactions: transaction ? [...cur.transactions, transaction] : cur.transactions,
    splits: [...cur.splits, split],
    splitMembers: [...cur.splitMembers, ...rows],
  }));
  return { success: true };
}

export async function updateGuestSplit(
  id: string,
  input: SplitUpdateInput
): Promise<ActionResult> {
  const parsed = splitUpdateSchema.safeParse(input);
  if (!parsed.success) return { error: firstError(parsed.error.issues) };
  const d = parsed.data;

  const current = loadGuestData();
  const loaded = loadSplit(current, id);
  if (!loaded) return { error: "Talangan tidak ditemukan" };
  const summary = summarizeSplit(d.total, loaded.members);
  if (summary.over) {
    return { error: "Total lebih kecil dari jumlah yang sudah ditentukan" };
  }

  const linkedTx = loaded.split.transactionId;
  updateGuestData((cur) => ({
    ...cur,
    splits: cur.splits.map((s) =>
      s.id === id
        ? {
            ...s,
            title: d.title,
            total: String(d.total),
            date: d.date,
            note: d.note || null,
          }
        : s
    ),
    // pengeluaran aslinya ikut disamakan
    transactions: linkedTx
      ? cur.transactions.map((t) =>
          t.id === linkedTx
            ? { ...t, amount: String(d.total), date: d.date, note: d.title }
            : t
        )
      : cur.transactions,
  }));
  return { success: true };
}

// Hapus catatan talangan beserta orang dan pembayarannya. Dengan
// deleteTransactions, pengeluaran aslinya dan pemasukan dari pembayaran yang
// masuk ke dompet ikut dihapus. Tanpa itu, transaksinya tetap ada.
export async function deleteGuestSplit(
  id: string,
  deleteTransactions = false
): Promise<ActionResult> {
  const current = loadGuestData();
  const split = current.splits.find((s) => s.id === id);
  if (!split) return { error: "Talangan tidak ditemukan" };

  const transactionIds = new Set<string>();
  if (deleteTransactions) {
    if (split.transactionId) transactionIds.add(split.transactionId);
    const memberIds = new Set(
      current.splitMembers.filter((m) => m.splitId === id).map((m) => m.id)
    );
    for (const p of current.splitPayments) {
      if (memberIds.has(p.memberId) && p.transactionId) {
        transactionIds.add(p.transactionId);
      }
    }
  }

  // orang dan pembayaran ikut hilang lewat pruneGuestData; biaya admin yang
  // menempel pada transaksi yang dihapus juga
  updateGuestData((cur) => ({
    ...cur,
    splits: cur.splits.filter((s) => s.id !== id),
    transactions:
      transactionIds.size > 0
        ? cur.transactions.filter((t) => !transactionIds.has(t.id))
        : cur.transactions,
  }));
  return { success: true };
}

// Tambah orang baru (memberId kosong) atau ubah nama/nominal orang yang ada
export async function saveGuestSplitMember(
  splitId: string,
  memberId: string | null,
  input: SplitMemberInputValues
): Promise<ActionResult> {
  const parsed = splitMemberSchema.safeParse(input);
  if (!parsed.success) return { error: firstError(parsed.error.issues) };
  const d = parsed.data;
  const amount = d.amount ? d.amount : null;

  const loaded = loadSplit(loadGuestData(), splitId);
  if (!loaded) return { error: "Talangan tidak ditemukan" };

  const current = memberId
    ? loaded.members.find((m) => m.id === memberId)
    : undefined;
  if (memberId && !current) return { error: "Orang tidak ditemukan" };

  if (current) {
    if (amount === null && current.paid > 0) {
      return { error: "Orang ini sudah membayar, nominalnya tidak bisa dikosongkan" };
    }
    if (amount !== null && amount < current.paid) {
      return { error: "Nominal tidak boleh lebih kecil dari yang sudah dibayar" };
    }
  }

  const others = loaded.members.filter((m) => m.id !== memberId);
  const next: SplitMemberInput[] = [
    ...others,
    {
      id: memberId ?? "new",
      name: d.name,
      isSelf: current?.isSelf ?? false,
      amount,
      paid: current?.paid ?? 0,
    },
  ];
  if (summarizeSplit(Number(loaded.split.total), next).over) {
    return { error: "Jumlah yang ditentukan melebihi total" };
  }

  if (current) {
    updateGuestData((cur) => ({
      ...cur,
      splitMembers: cur.splitMembers.map((m) =>
        m.id === current.id
          ? {
              ...m,
              // nama bagianmu sendiri tetap "Saya"
              name: current.isSelf ? current.name : d.name,
              amount: amount === null ? null : String(amount),
            }
          : m
      ),
    }));
  } else {
    const row: SplitMember = {
      id: makeGuestId(),
      splitId,
      userId: GUEST_USER_ID,
      name: d.name,
      isSelf: false,
      amount: amount === null ? null : String(amount),
      sortOrder:
        loaded.members.reduce((max, m) => Math.max(max, m.row.sortOrder), 0) + 1,
      createdAt: new Date(),
    };
    updateGuestData((cur) => ({ ...cur, splitMembers: [...cur.splitMembers, row] }));
  }
  return { success: true };
}

export async function deleteGuestSplitMember(
  memberId: string
): Promise<ActionResult> {
  const current = loadGuestData();
  if (!current.splitMembers.some((m) => m.id === memberId)) {
    return { error: "Orang tidak ditemukan" };
  }
  if (current.splitPayments.some((p) => p.memberId === memberId)) {
    return {
      error: "Orang ini sudah punya pembayaran. Hapus pembayarannya dulu.",
    };
  }
  updateGuestData((cur) => ({
    ...cur,
    splitMembers: cur.splitMembers.filter((m) => m.id !== memberId),
  }));
  return { success: true };
}

// Bagi rata sisa yang belum dibagi ke semua orang yang nominalnya belum
// ditentukan (termasuk bagianmu kalau kamu ikut dan belum menentukannya)
export async function splitGuestRemainingEqually(
  splitId: string
): Promise<ActionResult> {
  const loaded = loadSplit(loadGuestData(), splitId);
  if (!loaded) return { error: "Talangan tidak ditemukan" };

  const summary = summarizeSplit(Number(loaded.split.total), loaded.members);
  const targets = loaded.members.filter((m) => m.amount === null);
  if (targets.length === 0) {
    return { error: "Semua orang sudah punya nominal" };
  }
  if (summary.remaining <= 0) {
    return { error: "Tidak ada sisa yang bisa dibagi" };
  }

  const shares = equalShares(summary.remaining, targets.length);
  const shareById = new Map(targets.map((m, i) => [m.id, String(shares[i])]));
  updateGuestData((cur) => ({
    ...cur,
    splitMembers: cur.splitMembers.map((m) =>
      shareById.has(m.id) ? { ...m, amount: shareById.get(m.id)! } : m
    ),
  }));
  return { success: true };
}

// Catat uang yang dikembalikan satu orang. Kalau dompet dipilih, uangnya juga
// tercatat sebagai pemasukan di dompet itu supaya saldonya benar.
export async function addGuestSplitPayment(
  input: SplitPaymentInput
): Promise<ActionResult> {
  const parsed = splitPaymentSchema.safeParse(input);
  if (!parsed.success) return { error: firstError(parsed.error.issues) };
  const d = parsed.data;

  const current = loadGuestData();
  const member = current.splitMembers.find((m) => m.id === d.memberId);
  if (!member || member.isSelf) return { error: "Orang tidak ditemukan" };
  if (member.amount === null) {
    return { error: "Tentukan nominal orang ini dulu" };
  }

  const loaded = loadSplit(current, member.splitId);
  if (!loaded) return { error: "Talangan tidak ditemukan" };
  const paid = loaded.members.find((m) => m.id === member.id)?.paid ?? 0;
  const outstanding = Number(member.amount) - paid;
  if (outstanding <= 0) return { error: "Orang ini sudah lunas" };
  if (d.amount > outstanding) {
    return { error: "Jumlah melebihi yang masih harus dibayar" };
  }

  let base = current;
  let transaction: Transaction | null = null;
  if (d.walletId) {
    if (!current.wallets.some((w) => w.id === d.walletId)) {
      return { error: "Dompet tidak ditemukan" };
    }
    const ensured = withRepaymentCategory(current);
    base = ensured.data;
    transaction = {
      id: makeGuestId(),
      userId: GUEST_USER_ID,
      walletId: d.walletId,
      categoryId: ensured.id,
      type: "income",
      amount: String(d.amount),
      date: d.date,
      note: `Dari ${member.name}: ${loaded.split.title}`,
      transferToWalletId: null,
      feeForId: null,
      createdAt: new Date(),
    };
  }

  const payment: SplitPayment = {
    id: makeGuestId(),
    memberId: member.id,
    userId: GUEST_USER_ID,
    amount: String(d.amount),
    date: d.date,
    transactionId: transaction?.id ?? null,
    createdAt: new Date(),
  };

  updateGuestData(() => ({
    ...base,
    transactions: transaction ? [...base.transactions, transaction] : base.transactions,
    splitPayments: [...base.splitPayments, payment],
  }));
  return { success: true };
}

export async function deleteGuestSplitPayment(
  paymentId: string
): Promise<ActionResult> {
  const current = loadGuestData();
  const payment = current.splitPayments.find((p) => p.id === paymentId);
  if (!payment) return { error: "Pembayaran tidak ditemukan" };

  updateGuestData((cur) => ({
    ...cur,
    splitPayments: cur.splitPayments.filter((p) => p.id !== paymentId),
    // pemasukan di dompetnya ikut dihapus supaya saldo kembali
    transactions: payment.transactionId
      ? cur.transactions.filter((t) => t.id !== payment.transactionId)
      : cur.transactions,
  }));
  return { success: true };
}
