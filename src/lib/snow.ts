import { useSyncExternalStore } from "react";
import { todayString } from "@/lib/format";

const STORAGE_KEY = "duitku-snow";

// Hiasan musim dingin: Desember sampai Februari, muncul dan hilang sendiri
// tiap tahun tanpa perlu mengubah kode.
const SNOW_MONTHS = ["12", "01", "02"];

const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function isSeason() {
  return SNOW_MONTHS.includes(todayString().slice(5, 7));
}

function isOn() {
  if (!isSeason()) return false;
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

// Server tidak tahu pilihan pengguna, jadi salju baru muncul setelah hidrasi
export function useSnow(): { inSeason: boolean; on: boolean } {
  const inSeason = useSyncExternalStore(subscribe, isSeason, () => false);
  const on = useSyncExternalStore(subscribe, isOn, () => false);
  return { inSeason, on };
}

export function setSnow(on: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // mode privat: pilihannya tidak tersimpan
  }
  listeners.forEach((notify) => notify());
}
