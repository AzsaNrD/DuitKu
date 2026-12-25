"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  downloadGuestDataJson,
  readGuestBackup,
  restoreGuestBackup,
  useHasGuestData,
  type GuestData,
} from "@/lib/guest-store";

// Daftar isi cadangan untuk dialog konfirmasi: hanya yang jumlahnya > 0.
function describeBackup(d: GuestData): string {
  const parts = [
    [d.wallets.length, "dompet"],
    [d.categories.length, "kategori"],
    [d.transactions.length, "transaksi"],
    [d.recurringRules.length, "jadwal berulang"],
    [d.goals.length, "impian"],
    [d.splits.length, "talangan"],
    [d.allocationBuckets.length, "pos alokasi"],
    [d.categoryLimits.length, "batas kategori"],
  ]
    .filter(([n]) => (n as number) > 0)
    .map(([n, label]) => `${n} ${label}`);
  if (d.snack) parts.push("jatah jajan");
  if (parts.length <= 1) return parts.join("") || "data kosong";
  return `${parts.slice(0, -1).join(", ")}, dan ${parts[parts.length - 1]}`;
}

// Satu-satunya cara memindahkan data mode tanpa akun ke perangkat lain
// (selain daftar akun), karena datanya hanya ada di localStorage.
export function GuestBackupCard() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<GuestData | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const hasData = useHasGuestData();

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const result = readGuestBackup(await file.text());
    if ("error" in result) {
      toast.error(result.error);
      return;
    }
    setPending(result.data);
  }

  function confirmRestore() {
    if (!pending) return;
    restoreGuestBackup(pending);
    setPending(null);
    toast.success("Data berhasil dipulihkan dari cadangan");
  }

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 max-w-xl space-y-1">
          <p className="font-medium">Cadangan data</p>
          <p className="text-sm text-muted-foreground">
            Data mode tanpa akun cuma ada di browser ini. Unduh cadangannya
            sebelum ganti perangkat, atau{" "}
            <Link
              href="/register"
              className="font-medium text-foreground underline underline-offset-4"
            >
              daftar akun gratis
            </Link>{" "}
            supaya tersimpan permanen. Yang sudah kamu catat bisa ikut
            dipindahkan.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => (hasData ? downloadGuestDataJson() : setConfirmEmpty(true))}
          >
            <Download /> Unduh Cadangan
          </Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload /> Pulihkan dari File
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-hidden
            tabIndex={-1}
            onChange={onFile}
          />
        </div>
      </CardContent>

      <Dialog open={confirmEmpty} onOpenChange={setConfirmEmpty}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Belum ada data untuk dicadangkan</DialogTitle>
            <DialogDescription>
              Kamu belum mencatat apa pun, jadi cadangan hanya berisi kategori
              bawaan. Tetap lanjut mengunduh?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmEmpty(false)}>
              Batal
            </Button>
            <Button
              onClick={() => {
                setConfirmEmpty(false);
                downloadGuestDataJson();
              }}
            >
              Tetap Unduh
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pulihkan dari cadangan?</DialogTitle>
            <DialogDescription>
              File ini berisi {pending ? describeBackup(pending) : ""}. Semua
              data mode tanpa akun di browser ini akan diganti dengan isi
              file.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)}>
              Batal
            </Button>
            <Button onClick={confirmRestore}>Ganti dengan Cadangan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
