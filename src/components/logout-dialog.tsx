"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Hanya muncul kalau masih ada catatan yang belum sampai ke server
export function LogoutDialog({
  unsent,
  onLogout,
  onClose,
}: {
  unsent: number;
  onLogout: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{unsent} catatan belum terkirim</DialogTitle>
          <DialogDescription>
            Kalau kamu keluar sekarang, catatan itu dihapus dari perangkat ini
            dan tidak bisa dikembalikan. Tunggu sampai terkirim, atau cek dulu
            daftarnya di bagian atas halaman.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button variant="destructive" onClick={onLogout}>
            Hapus dan keluar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
