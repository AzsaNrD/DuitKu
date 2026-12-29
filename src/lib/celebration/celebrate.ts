import { useEffect } from "react";
import { effects3DActive } from "@/lib/effects-3d";
import { isStageLoaded, loadStage } from "./load";

export type Celebration = {
  kind: "expense" | "income" | "transfer" | "saving" | "goal";
  amount: number;
  // keterangan di bawah nominal, mis. nama kategori atau impian
  detail?: string;
  // jumlah minggu beruntun, hanya kalau baru saja bertambah
  streak?: number;
};

type Show = (celebration: Celebration) => void;
let show: Show | null = null;
let celebrating = false;

// Dipasang oleh CelebrationHost di kerangka halaman
export function registerCelebrationHost(host: Show) {
  show = host;
  return () => {
    if (show !== host) return;
    show = null;
    celebrating = false;
  };
}

// Mengembalikan false kalau perayaan tidak bisa langsung tampil (dimatikan,
// gerakan dikurangi, atau Three.js belum selesai diunduh). Pemanggil lalu
// memakai toast biasa, jadi pengguna selalu tahu catatannya tersimpan.
export function celebrate(celebration: Celebration): boolean {
  if (!show || !effects3DActive() || !isStageLoaded()) return false;
  celebrating = true;
  show(celebration);
  return true;
}

export function endCelebration() {
  celebrating = false;
}

// Gerakan di halaman (mis. saldo yang menghitung) menunggu sampai layarnya
// tidak lagi tertutup perayaan.
export function isCelebrating(): boolean {
  return celebrating;
}

// Dipakai form yang berujung perayaan: Three.js diunduh selagi form diisi
export function usePreloadCelebration() {
  useEffect(() => {
    if (effects3DActive()) loadStage().catch(() => {});
  }, []);
}
