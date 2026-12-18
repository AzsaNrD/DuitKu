// Transaksi berulang untuk mode tanpa akun: meniru src/actions/recurring.ts,
// src/lib/recurring.ts, dan getRecurringRules di src/db/queries.ts, tapi
// bekerja pada data localStorage. Logika tanggalnya dipakai bersama lewat
// src/lib/recurring-schedule.ts supaya hasilnya pasti sama dengan versi akun.
import type { RecurringRow } from "@/db/queries";
import type { RecurringRule, Transaction } from "@/db/schema";
import type { ActionResult } from "@/lib/action-toast";
import { todayString } from "@/lib/format";
import {
  GUEST_USER_ID,
  commitGuestData,
  loadGuestData,
  makeGuestId,
  type GuestData,
} from "@/lib/guest-store";
import { dueRuns } from "@/lib/recurring-schedule";
import { recurringSchema, type RecurringInput } from "@/lib/zod-schemas";

// Daftar jadwal untuk halaman Berulang. Sama dengan getRecurringRules: hanya
// jadwal yang dompetnya ada (inner join), terbaru dibuat di atas.
export function computeRecurringRules(data: GuestData): RecurringRow[] {
  const walletMap = new Map(data.wallets.map((w) => [w.id, w]));
  const categoryMap = new Map(data.categories.map((c) => [c.id, c]));

  // urutan penyimpanan = urutan dibuat; saat createdAt sama, yang disimpan
  // belakangan tampil di atas
  return data.recurringRules
    .map((r, index) => ({ r, index }))
    .sort(
      (a, b) =>
        b.r.createdAt.getTime() - a.r.createdAt.getTime() || b.index - a.index
    )
    .flatMap(({ r }): RecurringRow[] => {
      const wallet = walletMap.get(r.walletId);
      if (!wallet) return [];
      const category = r.categoryId ? categoryMap.get(r.categoryId) : undefined;
      const transferWallet = r.transferToWalletId
        ? walletMap.get(r.transferToWalletId)
        : undefined;
      return [
        {
          id: r.id,
          type: r.type,
          amount: r.amount,
          note: r.note,
          frequency: r.frequency,
          startDate: r.startDate,
          nextRun: r.nextRun,
          active: r.active,
          walletId: r.walletId,
          walletName: wallet.name,
          categoryId: r.categoryId,
          categoryName: category?.name ?? null,
          categoryColor: category?.color ?? null,
          categoryIcon: category?.icon ?? null,
          transferToWalletId: r.transferToWalletId,
          transferToWalletName: transferWallet?.name ?? null,
        },
      ];
    });
}

function toValues(data: RecurringInput) {
  return {
    walletId: data.walletId,
    categoryId: data.type === "transfer" ? null : (data.categoryId ?? null),
    type: data.type,
    amount: String(data.amount),
    note: data.note || null,
    transferToWalletId:
      data.type === "transfer" ? (data.transferToWalletId ?? null) : null,
    frequency: data.frequency,
    startDate: data.startDate,
  };
}

export async function createGuestRecurring(
  input: RecurringInput
): Promise<ActionResult> {
  const parsed = recurringSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const current = loadGuestData();
  const rule: RecurringRule = {
    id: makeGuestId(),
    userId: GUEST_USER_ID,
    ...toValues(parsed.data),
    nextRun: parsed.data.startDate,
    active: true,
    createdAt: new Date(),
  };
  commitGuestData({ ...current, recurringRules: [...current.recurringRules, rule] });
  return { success: true };
}

export async function updateGuestRecurring(
  id: string,
  input: RecurringInput
): Promise<ActionResult> {
  const parsed = recurringSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const current = loadGuestData();
  const existing = current.recurringRules.find((r) => r.id === id);
  if (!existing) return { error: "Jadwal tidak ditemukan" };

  commitGuestData({
    ...current,
    recurringRules: current.recurringRules.map((r) =>
      r.id === id
        ? {
            ...r,
            ...toValues(parsed.data),
            // jika tanggal mulai diganti, jadwalkan ulang;
            // jika tidak, pertahankan nextRun yang sudah berjalan
            nextRun:
              parsed.data.startDate !== existing.startDate
                ? parsed.data.startDate
                : existing.nextRun,
          }
        : r
    ),
  });
  return { success: true };
}

export async function toggleGuestRecurring(
  id: string,
  active: boolean
): Promise<ActionResult> {
  const current = loadGuestData();
  commitGuestData({
    ...current,
    recurringRules: current.recurringRules.map((r) =>
      r.id === id ? { ...r, active } : r
    ),
  });
  return { success: true };
}

export async function deleteGuestRecurring(id: string): Promise<ActionResult> {
  const current = loadGuestData();
  // hanya aturannya yang dihapus; transaksi yang sudah dibuat tetap ada
  commitGuestData({
    ...current,
    recurringRules: current.recurringRules.filter((r) => r.id !== id),
  });
  return { success: true };
}

// Versi murni processDueRecurring: buat transaksi untuk semua jadwal aktif
// yang sudah jatuh tempo pada `today`, lalu majukan nextRun-nya. Idempoten
// karena nextRun selalu dimajukan. `created` = jumlah jadwal yang diproses
// (sama dengan nilai kembalian processDueRecurring di server).
export function applyDueRecurring(
  data: GuestData,
  today: string = todayString()
): { data: GuestData; created: number } {
  const due = data.recurringRules.filter((r) => r.active && r.nextRun <= today);
  if (due.length === 0) return { data, created: 0 };

  const nextRuns = new Map<string, string>();
  const added: Transaction[] = [];
  for (const rule of due) {
    const { dates, nextRun } = dueRuns(rule, today);
    // satu waktu per jadwal, seperti satu INSERT di server
    const createdAt = new Date();
    for (const date of dates) {
      added.push({
        id: makeGuestId(),
        userId: GUEST_USER_ID,
        walletId: rule.walletId,
        categoryId: rule.type === "transfer" ? null : rule.categoryId,
        type: rule.type,
        amount: rule.amount,
        date,
        note: rule.note,
        transferToWalletId:
          rule.type === "transfer" ? rule.transferToWalletId : null,
        feeForId: null,
        createdAt,
      });
    }
    if (dates.length > 0) nextRuns.set(rule.id, nextRun);
  }

  return {
    data: {
      ...data,
      transactions: [...data.transactions, ...added],
      recurringRules: data.recurringRules.map((r) => {
        const nextRun = nextRuns.get(r.id);
        return nextRun ? { ...r, nextRun } : r;
      }),
    },
    created: due.length,
  };
}

// Dipanggil GuestRecurringRunner. Tanpa argumen memakai data tersimpan dan
// menyimpan hasilnya; mengembalikan jumlah jadwal yang diproses.
export function processDueGuestRecurring(data?: GuestData): number {
  const result = applyDueRecurring(data ?? loadGuestData());
  if (result.created > 0) commitGuestData(result.data);
  return result.created;
}
