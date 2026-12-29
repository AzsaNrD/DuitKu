// Minggu beruntun: berapa minggu berturut-turut (Senin sampai Minggu) ada
// minimal satu transaksi. Sengaja dihitung per minggu, bukan per hari: hari
// tanpa catatan bisa saja karena sedang hemat, dan itu tidak boleh dihukum.
import { addDays } from "@/lib/period";

export type Streak = {
  weeks: number;
  recordedThisWeek: boolean;
  // Senin sampai Minggu di minggu berjalan
  days: { date: string; recorded: boolean }[];
};

function weekStart(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const sinceMonday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return addDays(date, -sinceMonday);
}

export function buildStreak(dates: string[], today: string): Streak {
  const recorded = new Set(dates.filter((date) => date <= today));
  const weeksWithRecord = new Set([...recorded].map(weekStart));
  const thisWeek = weekStart(today);
  const recordedThisWeek = weeksWithRecord.has(thisWeek);

  // minggu berjalan yang masih kosong belum memutus hitungan
  let weeks = 0;
  let week = recordedThisWeek ? thisWeek : addDays(thisWeek, -7);
  while (weeksWithRecord.has(week)) {
    weeks++;
    week = addDays(week, -7);
  }

  return {
    weeks,
    recordedThisWeek,
    days: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(thisWeek, i);
      return { date, recorded: recorded.has(date) };
    }),
  };
}

// Panjang hitungan kalau catatan baru di `date` membuatnya bertambah, selain
// itu undefined. Minggu pertama belum disebut beruntun.
export function extendedStreak(
  datesBefore: string[],
  date: string,
  today: string
): number | undefined {
  const before = buildStreak(datesBefore, today).weeks;
  const after = buildStreak([...datesBefore, date], today).weeks;
  return after > before && after > 1 ? after : undefined;
}

export function streakLabel(weeks: number): string {
  return `${weeks} minggu beruntun mencatat`;
}
