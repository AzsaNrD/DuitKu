"use client";

import { useEffect } from "react";
import { NAV_ITEMS } from "@/components/nav-links";
import {
  clearAccountPages,
  registerServiceWorker,
  saveGuestPages,
} from "@/lib/offline";

export function ServiceWorkerSetup() {
  useEffect(registerServiceWorker, []);
  return null;
}

// Mode tanpa akun tidak butuh server sama sekali, jadi semua halamannya
// disiapkan di depan
export function SaveGuestPages() {
  useEffect(() => {
    saveGuestPages(NAV_ITEMS.map((item) => `/guest${item.href}`));
  }, []);
  return null;
}

// Dipasang di halaman login. Halaman itu hanya tampil kalau tidak ada sesi,
// jadi salinan halaman akun yang masih ada harus dihapus.
export function ClearAccountPages() {
  useEffect(() => {
    void clearAccountPages();
  }, []);
  return null;
}
