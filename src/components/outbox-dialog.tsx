"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDate, formatIDR } from "@/lib/format";
import {
  discardItem,
  isSending,
  retryItem,
  type OutboxItem,
} from "@/lib/outbox";

const SIGNS = { income: "+", expense: "-", transfer: "" } as const;

// Daftar catatan yang belum sampai ke server
export function OutboxDialog({
  items,
  onSend,
  onClose,
}: {
  items: OutboxItem[];
  onSend: () => Promise<void>;
  onClose: () => void;
}) {
  // menghapus dari antrean berarti catatannya hilang, jadi diminta dua kali
  const [confirming, setConfirming] = useState<string | null>(null);

  async function sendNow() {
    items.filter((item) => item.error).forEach(retryItem);
    await onSend();
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Catatan belum terkirim</DialogTitle>
          <DialogDescription>
            Tersimpan di perangkat ini dan dikirim otomatis saat tersambung.
          </DialogDescription>
        </DialogHeader>
        {items.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Semua sudah terkirim.
          </p>
        ) : (
          <ul className="divide-y">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.label}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDate(item.input.date)}
                    {item.input.note && `, ${item.input.note}`}
                  </p>
                  {item.error && (
                    <p className="text-xs text-expense">{item.error}</p>
                  )}
                </div>
                <span className="money shrink-0 text-sm font-semibold">
                  {SIGNS[item.input.type]}
                  {formatIDR(item.input.amount)}
                </span>
                {confirming === item.id ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={isSending(item)}
                    onClick={() => discardItem(item)}
                  >
                    Hapus?
                  </Button>
                ) : (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Hapus ${item.label} dari antrean`}
                    disabled={isSending(item)}
                    onClick={() => setConfirming(item.id)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Tutup
          </Button>
          {items.length > 0 && <Button onClick={sendNow}>Kirim sekarang</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
