import { and, eq, lte } from "drizzle-orm";
import { db } from "@/db";
import { recurringRules, transactions } from "@/db/schema";
import { todayString } from "@/lib/format";
import { dueRuns } from "@/lib/recurring-schedule";

// Buat transaksi untuk semua jadwal berulang yang sudah jatuh tempo.
// Dipanggil saat user membuka halaman utama — idempoten karena nextRun
// selalu dimajukan setelah transaksi dibuat.
export async function processDueRecurring(userId: string) {
  const today = todayString();
  const due = await db.query.recurringRules.findMany({
    where: and(
      eq(recurringRules.userId, userId),
      eq(recurringRules.active, true),
      lte(recurringRules.nextRun, today)
    ),
  });

  for (const rule of due) {
    const { dates, nextRun: run } = dueRuns(rule, today);
    const rows: (typeof transactions.$inferInsert)[] = dates.map((date) => ({
      userId,
      walletId: rule.walletId,
      categoryId: rule.type === "transfer" ? null : rule.categoryId,
      type: rule.type,
      amount: rule.amount,
      date,
      note: rule.note,
      transferToWalletId:
        rule.type === "transfer" ? rule.transferToWalletId : null,
    }));

    if (rows.length > 0) {
      await db.insert(transactions).values(rows);
      await db
        .update(recurringRules)
        .set({ nextRun: run })
        .where(eq(recurringRules.id, rule.id));
    }
  }

  return due.length;
}

// Ambil data halaman sambil mengecek jadwal berulang yang jatuh tempo, tidak
// berurutan. Hampir selalu tidak ada yang jatuh tempo, jadi data yang sudah
// diambil langsung dipakai. Hanya bila ada transaksi baru yang dibuat, data
// diambil ulang supaya transaksi itu ikut tampil.
export async function loadWithDueRecurring<T>(
  userId: string,
  load: () => Promise<T>
): Promise<T> {
  const [created, data] = await Promise.all([
    processDueRecurring(userId),
    load(),
  ]);
  return created > 0 ? load() : data;
}
