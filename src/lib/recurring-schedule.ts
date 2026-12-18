import type { RecurringFrequency } from "@/db/schema";

// Logika jadwal berulang yang murni (tanpa DB, tanpa next), dipakai bersama
// oleh src/lib/recurring.ts (server) dan src/lib/guest/recurring.ts (mode
// tanpa akun) supaya tanggal transaksi hasil jadwal pasti sama di kedua sisi.

function pad(n: number) {
  return String(n).padStart(2, "0");
}

// Maju satu periode dari `current`. Untuk bulanan, tanggal patokan
// diambil dari startDate (mis. patokan 31: Jan 31 -> Feb 28 -> Mar 31).
export function nextOccurrence(
  current: string,
  frequency: RecurringFrequency,
  anchorDay: number
): string {
  const [y, m, d] = current.split("-").map(Number);

  if (frequency === "daily" || frequency === "weekly") {
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + (frequency === "daily" ? 1 : 7));
    return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
  }

  // monthly: bulan berikutnya, tanggal di-clamp ke akhir bulan
  const nextMonthIndex = m; // m sudah 1-based, jadi index bulan berikutnya
  const year = y + Math.floor(nextMonthIndex / 12);
  const month = (nextMonthIndex % 12) + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(anchorDay, lastDay);
  return `${year}-${pad(month)}-${pad(day)}`;
}

// batas iterasi per jadwal sebagai pengaman terhadap loop tak berujung
export const MAX_RUNS_PER_RULE = 100;

// Tanggal-tanggal transaksi yang harus dibuat untuk satu jadwal sampai
// `today`, plus nextRun barunya. Kosong bila belum jatuh tempo.
export function dueRuns(
  rule: { startDate: string; nextRun: string; frequency: RecurringFrequency },
  today: string
): { dates: string[]; nextRun: string } {
  const anchorDay = Number(rule.startDate.split("-")[2]);
  let run = rule.nextRun;
  const dates: string[] = [];
  for (let i = 0; run <= today && i < MAX_RUNS_PER_RULE; i++) {
    dates.push(run);
    run = nextOccurrence(run, rule.frequency, anchorDay);
  }
  return { dates, nextRun: run };
}
