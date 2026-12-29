import { useSyncExternalStore } from "react";
import { todayString } from "@/lib/format";
import { createToggle } from "@/lib/toggle";

// Hiasan musim dingin: Desember sampai Februari, muncul dan hilang sendiri
// tiap tahun tanpa perlu mengubah kode.
const SNOW_MONTHS = ["12", "01", "02"];

const toggle = createToggle("duitku-snow");
export const setSnow = toggle.set;

function isSeason() {
  return SNOW_MONTHS.includes(todayString().slice(5, 7));
}

const isOn = () => isSeason() && toggle.isOn();

// Server tidak tahu pilihan pengguna, jadi salju baru muncul setelah hidrasi
export function useSnow(): { inSeason: boolean; on: boolean } {
  const inSeason = useSyncExternalStore(toggle.subscribe, isSeason, () => false);
  const on = useSyncExternalStore(toggle.subscribe, isOn, () => false);
  return { inSeason, on };
}
