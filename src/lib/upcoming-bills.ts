import type { RecurringRow } from "@/db/queries";
import { nextOccurrence } from "@/lib/recurring-schedule";

export type UpcomingBill = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  // tanggal terdekat, jumlah kemunculan sampai batasnya, dan totalnya
  next: string;
  count: number;
  total: number;
};

// Pengeluaran berulang yang masih akan jatuh tempo sampai `until`, dari yang
// paling dekat. Jadwal yang sudah lewat menjadi transaksi biasa, dan nextRun
// selalu menunjuk kemunculan yang belum tercatat.
export function upcomingBills(rules: RecurringRow[], until: string): UpcomingBill[] {
  return rules
    .filter((r) => r.active && r.type === "expense" && r.nextRun <= until)
    .map((r) => {
      const anchorDay = Number(r.startDate.slice(8));
      let count = 0;
      for (let run = r.nextRun; run <= until; count++) {
        run = nextOccurrence(run, r.frequency, anchorDay);
      }
      return {
        id: r.id,
        name: r.note || r.categoryName || "Tanpa Kategori",
        color: r.categoryColor,
        icon: r.categoryIcon,
        next: r.nextRun,
        count,
        total: Number(r.amount) * count,
      };
    })
    .sort((a, b) => a.next.localeCompare(b.next) || b.total - a.total);
}
