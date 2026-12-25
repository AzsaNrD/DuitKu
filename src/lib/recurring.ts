import { and, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { recurringRules } from "@/db/schema";
import { todayString } from "@/lib/format";
import { dueRuns } from "@/lib/recurring-schedule";

// Buat transaksi untuk semua jadwal berulang yang sudah jatuh tempo.
// Dipanggil saat user membuka halaman utama.
//
// Memajukan nextRun dan membuat transaksinya terjadi dalam satu perintah SQL,
// dan hanya kalau nextRun masih sama dengan yang dibaca. Jadi walau aplikasi
// dibuka di dua tab bersamaan, hanya satu yang mencatat, dan tidak ada
// jadwal yang maju tanpa transaksinya.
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
    const { dates, nextRun } = dueRuns(rule, today);
    await db.execute(sql`
      with claimed as (
        update recurring_rules set next_run = ${nextRun}
        where id = ${rule.id} and next_run = ${rule.nextRun} and active
        returning *
      )
      insert into transactions
        (id, user_id, wallet_id, category_id, type, amount, date, note, transfer_to_wallet_id)
      select
        gen_random_uuid()::text, c.user_id, c.wallet_id,
        case when c.type <> 'transfer' then c.category_id end,
        c.type, c.amount, run.date::date, c.note,
        case when c.type = 'transfer' then c.transfer_to_wallet_id end
      from claimed c, unnest(string_to_array(${dates.join(",")}, ',')) as run(date)
    `);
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
