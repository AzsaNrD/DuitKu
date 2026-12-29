import { useEffect } from "react";
import { effects3DActive } from "@/lib/effects-3d";
import { isStageLoaded, loadStage } from "@/lib/mascot/load";

export type Celebration = {
  kind: "expense" | "income" | "transfer" | "saving" | "goal";
  amount: number;
  // keterangan di bawah nominal, mis. nama kategori atau impian
  detail?: string;
};

type Show = (celebration: Celebration) => void;
let show: Show | null = null;

// Dipasang oleh CelebrationHost di kerangka halaman
export function registerCelebrationHost(host: Show) {
  show = host;
  return () => {
    if (show === host) show = null;
  };
}

// Mengembalikan false kalau perayaan tidak bisa langsung tampil (dimatikan,
// gerakan dikurangi, atau Three.js belum selesai diunduh). Pemanggil lalu
// memakai toast biasa, jadi pengguna selalu tahu catatannya tersimpan.
export function celebrate(celebration: Celebration): boolean {
  if (!show || !effects3DActive() || !isStageLoaded()) return false;
  show(celebration);
  return true;
}

// Dipakai form yang berujung perayaan: Three.js diunduh selagi form diisi
export function usePreloadCelebration() {
  useEffect(() => {
    if (effects3DActive()) loadStage().catch(() => {});
  }, []);
}
