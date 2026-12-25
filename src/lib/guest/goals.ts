"use client";

// Impian di "mode tanpa akun": meniru getGoalsWithProgress (src/db/queries.ts),
// src/actions/goals.ts, dan hitungan laju di src/app/(app)/goals/page.tsx,
// tapi memakai data localStorage lewat guest-store.
import type { Goal } from "@/db/schema";
import type { GoalWithProgress } from "@/db/queries";
import type { ActionResult } from "@/lib/action-toast";
import { todayString } from "@/lib/format";
import { addDays } from "@/lib/period";
import {
  computeGoalPace,
  PACE_WINDOW_DAYS,
  type GoalPace,
} from "@/lib/goal-pace";
import {
  computeGuestPayday,
  computeWalletsWithBalances,
  GUEST_USER_ID,
  loadGuestData,
  commitGuestData,
  makeGuestId,
  type GuestData,
} from "@/lib/guest-store";
import { isCustomPeriod } from "@/lib/period";
import {
  goalSavingSchema,
  goalSchema,
  type GoalInput,
  type GoalSavingInput,
} from "@/lib/zod-schemas";

// Progres impian: saldo dompet yang terhubung (tidak pernah negatif), atau
// savedAmount yang dicatat manual kalau tidak terhubung ke dompet. Urut dari
// yang paling lama dibuat, sama dengan versi akun.
export function computeGoalsWithProgress(data: GuestData): GoalWithProgress[] {
  const walletById = new Map(
    computeWalletsWithBalances(data).map((w) => [w.id, w])
  );
  const sorted = data.goals
    .map((g, i) => ({ g, i }))
    .sort(
      (a, b) =>
        a.g.createdAt.getTime() - b.g.createdAt.getTime() || a.i - b.i
    )
    .map(({ g }) => g);

  return sorted.map((g) => {
    const wallet = g.walletId ? walletById.get(g.walletId) : undefined;
    return {
      ...g,
      saved: wallet ? Math.max(0, wallet.balance) : Number(g.savedAmount),
      walletName: wallet?.name ?? null,
    };
  });
}

// Perubahan bersih saldo tiap dompet sejak tanggal `from` (inklusif); rumus
// sama dengan getWalletNetChange di src/db/queries.ts.
export function computeWalletNetChange(
  data: GuestData,
  from: string
): Map<string, number> {
  const result = new Map<string, number>();
  for (const t of data.transactions) {
    if (t.date < from) continue;
    const amount = Number(t.amount);
    const own = t.type === "income" || t.type === "adjustment" ? amount : -amount;
    result.set(t.walletId, (result.get(t.walletId) ?? 0) + own);
    if (t.type === "transfer" && t.transferToWalletId) {
      result.set(
        t.transferToWalletId,
        (result.get(t.transferToWalletId) ?? 0) + amount
      );
    }
  }
  return result;
}

// Panduan laju per impian (id impian -> hasil hitung) beserta satuan
// kebutuhannya, sama dengan yang dihitung halaman Impian versi akun.
export function computeGoalPaces(
  data: GuestData,
  goals: GoalWithProgress[],
  today: string = todayString()
): { paces: Record<string, GoalPace>; paceUnit: "gajian" | "bulan" } {
  const payday = computeGuestPayday(data);
  const walletChange = computeWalletNetChange(
    data,
    addDays(today, -(PACE_WINDOW_DAYS - 1))
  );
  const paces: Record<string, GoalPace> = {};
  for (const g of goals) {
    paces[g.id] = computeGoalPace({
      target: Number(g.targetAmount),
      saved: g.saved,
      targetDate: g.targetDate,
      today,
      payday,
      windowChange: g.walletId ? (walletChange.get(g.walletId) ?? 0) : null,
      windowDays: PACE_WINDOW_DAYS,
    });
  }
  return { paces, paceUnit: isCustomPeriod(payday) ? "gajian" : "bulan" };
}

// null kalau walletId kosong (progres manual); error kalau dompetnya tidak ada
function toValues(data: GuestData, input: GoalInput) {
  let walletId: string | null = null;
  if (input.walletId) {
    const wallet = data.wallets.find((w) => w.id === input.walletId);
    if (!wallet) return { error: "Dompet tidak ditemukan" };
    walletId = wallet.id;
  }
  return {
    values: {
      name: input.name,
      targetAmount: String(input.targetAmount),
      color: input.color,
      targetDate: input.targetDate || null,
      walletId,
    },
  };
}

export async function createGuestGoal(input: GoalInput): Promise<ActionResult> {
  const parsed = goalSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const current = loadGuestData();
  const result = toValues(current, parsed.data);
  if ("error" in result) return { error: result.error };

  const goal: Goal = {
    id: makeGuestId(),
    userId: GUEST_USER_ID,
    savedAmount: "0",
    createdAt: new Date(),
    ...result.values,
  };
  commitGuestData({ ...current, goals: [...current.goals, goal] });
  return { success: true };
}

export async function updateGuestGoal(
  id: string,
  input: GoalInput
): Promise<ActionResult> {
  const parsed = goalSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const current = loadGuestData();
  const result = toValues(current, parsed.data);
  if ("error" in result) return { error: result.error };

  // id yang tidak ada diam-diam diabaikan, seperti UPDATE ... WHERE di server
  commitGuestData({
    ...current,
    goals: current.goals.map((g) =>
      g.id === id ? { ...g, ...result.values } : g
    ),
  });
  return { success: true };
}

// Tambah (direction=1) atau ambil (direction=-1) tabungan impian manual.
// Hanya catatan progres, saldo dompet tidak berubah.
export async function adjustGuestGoalSavings(
  id: string,
  input: GoalSavingInput,
  direction: 1 | -1
): Promise<ActionResult> {
  const parsed = goalSavingSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }
  const current = loadGuestData();
  const goal = current.goals.find((g) => g.id === id);
  if (!goal) return { error: "Impian tidak ditemukan" };
  if (goal.walletId) {
    return { error: "Progres impian ini mengikuti saldo dompet" };
  }

  const next = Number(goal.savedAmount) + direction * parsed.data.amount;
  if (next < 0) {
    return { error: "Jumlah melebihi tabungan yang terkumpul" };
  }

  commitGuestData({
    ...current,
    goals: current.goals.map((g) =>
      g.id === id ? { ...g, savedAmount: String(next) } : g
    ),
  });
  return { success: true };
}

export async function deleteGuestGoal(id: string): Promise<ActionResult> {
  const current = loadGuestData();
  commitGuestData({
    ...current,
    goals: current.goals.filter((g) => g.id !== id),
  });
  return { success: true };
}
