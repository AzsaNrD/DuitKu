"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { importGuestData } from "@/actions/guest";
import {
  clearGuestData,
  useGuestData,
  type GuestData,
} from "@/lib/guest-store";
import type { GuestImportInput } from "@/lib/zod-schemas";

// Daftar isi yang akan/sudah dipindahkan, hanya yang jumlahnya > 0
function describeContent(counts: {
  wallets: number;
  transactions: number;
  goals: number;
  recurring: number;
  splits: number;
  buckets: number;
  limits: number;
  snack: boolean;
  payday: boolean;
}): string {
  const parts = [
    counts.wallets > 0 && `${counts.wallets} dompet`,
    counts.transactions > 0 && `${counts.transactions} transaksi`,
    counts.recurring > 0 && `${counts.recurring} jadwal berulang`,
    counts.goals > 0 && `${counts.goals} impian`,
    counts.splits > 0 && `${counts.splits} talangan`,
    counts.buckets > 0 && `${counts.buckets} pos alokasi`,
    counts.limits > 0 && `${counts.limits} batas kategori`,
    counts.snack && "jatah jajan",
    counts.payday && "tanggal gajian",
  ].filter(Boolean) as string[];
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")}, dan ${parts[parts.length - 1]}`;
}

function guestContent(data: GuestData): string {
  return describeContent({
    wallets: data.wallets.length,
    transactions: data.transactions.length,
    goals: data.goals.length,
    recurring: data.recurringRules.length,
    splits: data.splits.length,
    buckets: data.allocationBuckets.length,
    limits: data.categoryLimits.length,
    snack: !!data.snack,
    payday:
      data.settings.paydayDay > 1 ||
      Object.keys(data.settings.paydayOverrides).length > 0,
  });
}

// Isi localStorage dikirim apa adanya sebagai JSON biasa (Date jadi string
// ISO). userId "guest" dibuang: server memaksa userId dari sesi, dan tanpa itu
// muatannya lebih kecil (batas ukuran body server action cukup ketat).
function toPayload(data: GuestData): GuestImportInput {
  return JSON.parse(
    JSON.stringify(data, (key, value) => (key === "userId" ? undefined : value))
  ) as GuestImportInput;
}

// Ditampilkan sekali setelah login/daftar berhasil, kalau browser ini
// masih menyimpan data dari mode tanpa akun (lihat hasGuestData()).
export function GuestMigrationDialog({
  open,
  onDone,
}: {
  open: boolean;
  onDone: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const data = useGuestData();
  const content = guestContent(data);

  async function migrate() {
    setLoading(true);
    let res: Awaited<ReturnType<typeof importGuestData>>;
    try {
      res = await importGuestData(toPayload(data));
    } catch {
      setLoading(false);
      toast.error("Gagal memindahkan data. Periksa koneksi lalu coba lagi.");
      return;
    }
    setLoading(false);

    if ("error" in res) {
      toast.error(res.error);
      return;
    }
    clearGuestData();
    const moved = describeContent({
      wallets: res.walletsImported,
      transactions: res.transactionsImported,
      goals: res.goalsImported,
      recurring: res.recurringImported,
      splits: res.splitsImported,
      buckets: res.allocationBucketsImported,
      limits: res.categoryLimitsImported,
      snack: res.snackImported,
      payday: res.paydayImported,
    });
    toast.success("Data lokal berhasil dipindahkan ke akunmu", {
      description: [
        moved && `Dipindahkan: ${moved}.`,
        res.allocationSkipped &&
          "Rencana alokasi dari mode tanpa akun tidak dipakai karena akunmu sudah punya rencana alokasi.",
      ]
        .filter(Boolean)
        .join(" ") || undefined,
    });
    onDone();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onDone()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pindahkan data lokal ke akun ini?</DialogTitle>
          <DialogDescription>
            Kamu punya data dari mode tanpa akun
            {content ? ` (${content})` : ""}, tersimpan di browser ini.
            Pindahkan supaya datanya aman di server dan bisa diakses dari
            perangkat lain. Data yang sudah ada di akun ini tidak ditimpa.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onDone} disabled={loading}>
            Nanti Saja
          </Button>
          <Button onClick={migrate} disabled={loading}>
            {loading ? "Memindahkan..." : "Pindahkan Data"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
