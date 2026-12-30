// Penyimpanan transaksi akun. Dipakai server action (form saat online) dan
// /api/transactions (kiriman antrean offline), jadi aturannya pasti sama.
import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { getTransactionDates } from "@/db/queries";
import { categories, transactions, wallets } from "@/db/schema";
import {
  FEE_CATEGORY_COLOR,
  FEE_CATEGORY_ICON,
  FEE_CATEGORY_NAME,
  FEE_NOTE,
  feeApplies,
} from "@/lib/fee";
import { todayString } from "@/lib/format";
import { extendedStreak } from "@/lib/streak";
import { transactionSchema, type TransactionInput } from "@/lib/zod-schemas";

export function toValues(userId: string, data: TransactionInput) {
  return {
    userId,
    walletId: data.walletId,
    categoryId: data.type === "transfer" ? null : (data.categoryId ?? null),
    type: data.type,
    amount: String(data.amount),
    date: data.date,
    note: data.note || null,
    transferToWalletId:
      data.type === "transfer" ? (data.transferToWalletId ?? null) : null,
  };
}

type TransactionValues = ReturnType<typeof toValues>;

// Kategori "Biaya Admin" dibuat saat pertama kali dibutuhkan, supaya akun
// lama tidak perlu migrasi data
export async function ensureFeeCategory(userId: string): Promise<string> {
  const existing = await db.query.categories.findFirst({
    where: and(
      eq(categories.userId, userId),
      eq(categories.name, FEE_CATEGORY_NAME),
      eq(categories.type, "expense")
    ),
  });
  if (existing) return existing.id;
  const [created] = await db
    .insert(categories)
    .values({
      userId,
      name: FEE_CATEGORY_NAME,
      type: "expense",
      icon: FEE_CATEGORY_ICON,
      color: FEE_CATEGORY_COLOR,
      isDefault: false,
    })
    .returning({ id: categories.id });
  return created.id;
}

export function feeValues(
  userId: string,
  parentId: string,
  base: TransactionValues,
  fee: number,
  categoryId: string
) {
  return {
    userId,
    walletId: base.walletId,
    categoryId,
    type: "expense" as const,
    amount: String(fee),
    date: base.date,
    note: FEE_NOTE,
    transferToWalletId: null,
    feeForId: parentId,
  };
}

// Dompet dan kategori harus milik akun ini. Id-nya datang dari perangkat, dan
// catatan offline bisa menunjuk dompet yang sudah dihapus dari perangkat lain.
export async function findOwnershipError(
  userId: string,
  values: TransactionValues
): Promise<string | null> {
  const walletIds = [values.walletId, values.transferToWalletId].filter(
    (id) => id !== null
  );
  const [ownWallets, ownCategory] = await Promise.all([
    db
      .select({ id: wallets.id })
      .from(wallets)
      .where(and(eq(wallets.userId, userId), inArray(wallets.id, walletIds))),
    values.categoryId
      ? db.query.categories.findFirst({
          where: and(
            eq(categories.userId, userId),
            eq(categories.id, values.categoryId)
          ),
        })
      : null,
  ]);
  if (ownWallets.length !== walletIds.length) return "Dompetnya sudah tidak ada";
  if (values.categoryId && !ownCategory) return "Kategorinya sudah tidak ada";
  return null;
}

// Id biaya admin diturunkan dari id induknya, supaya kiriman ulang juga tidak
// menggandakan biayanya
function feeIdFor(parentId: string): string {
  const hex = createHash("sha256").update(`fee:${parentId}`).digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

// `id` dibuat di perangkat, sekali untuk tiap catatan. Kalau jawaban server
// hilang di jalan, perangkat mengirim id yang sama lagi dan catatannya tetap
// satu.
export async function recordTransaction(
  userId: string,
  id: string,
  input: unknown
): Promise<{ error: string } | { success: true; streak?: number }> {
  const parsed = transactionSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const values = toValues(userId, parsed.data);

  const [existing, ownershipError, datesBefore] = await Promise.all([
    db.query.transactions.findFirst({ where: eq(transactions.id, id) }),
    findOwnershipError(userId, values),
    getTransactionDates(userId),
  ]);
  if (existing) {
    return existing.userId === userId
      ? { success: true }
      : { error: "Data tidak valid" };
  }
  if (ownershipError) return { error: ownershipError };

  const rows: (typeof transactions.$inferInsert)[] = [{ id, ...values }];
  const fee = feeApplies(parsed.data.type) ? (parsed.data.fee ?? 0) : 0;
  if (fee > 0) {
    const categoryId = await ensureFeeCategory(userId);
    rows.push({
      id: feeIdFor(id),
      ...feeValues(userId, id, values, fee, categoryId),
    });
  }
  // satu perintah INSERT, supaya induk dan biayanya tersimpan bersama atau
  // tidak sama sekali
  await db.insert(transactions).values(rows).onConflictDoNothing();

  return {
    success: true,
    streak: extendedStreak(datesBefore, values.date, todayString()),
  };
}
