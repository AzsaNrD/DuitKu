"use client";

// Versi mode tanpa akun dari src/actions/settings.ts: tanggal gajian dan
// tanggal mulai khusus per periode, disimpan di localStorage. Validasi dan
// pesan errornya sama persis dengan aksi server.
import { commitGuestData, loadGuestData } from "@/lib/guest-store";
import type { ActionResult } from "@/lib/action-toast";
import {
  isValidPayday,
  isValidPeriodStart,
  MAX_PAYDAY,
  MIN_PAYDAY,
} from "@/lib/period";

export async function saveGuestPayday(day: number): Promise<ActionResult> {
  if (!isValidPayday(day)) {
    return {
      error: `Tanggal gajian harus antara ${MIN_PAYDAY} dan ${MAX_PAYDAY}`,
    };
  }
  const current = loadGuestData();
  commitGuestData({
    ...current,
    settings: { ...current.settings, paydayDay: day },
  });
  return { success: true };
}

// Geser tanggal mulai satu periode, mis. gaji bulan "2026-11" baru cair
// tanggal 24. Tanggalnya harus ada di bulan yang sama dengan kuncinya.
export async function saveGuestPaydayOverride(
  month: string,
  startDate: string
): Promise<ActionResult> {
  if (!isValidPeriodStart(month, startDate)) {
    return { error: "Tanggal harus ada di bulan yang dipilih" };
  }
  const current = loadGuestData();
  commitGuestData({
    ...current,
    settings: {
      ...current.settings,
      paydayOverrides: { ...current.settings.paydayOverrides, [month]: startDate },
    },
  });
  return { success: true };
}

// Kembalikan satu periode ke tanggal gajian biasa
export async function clearGuestPaydayOverride(
  month: string
): Promise<ActionResult> {
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return { error: "Bulan tidak valid" };
  }
  const current = loadGuestData();
  const { [month]: _removed, ...rest } = current.settings.paydayOverrides;
  void _removed;
  commitGuestData({
    ...current,
    settings: { ...current.settings, paydayOverrides: rest },
  });
  return { success: true };
}
