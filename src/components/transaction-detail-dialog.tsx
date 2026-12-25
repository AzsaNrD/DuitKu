import { Pencil, RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  TransactionAmount,
  TransactionIcon,
  transactionTitle,
  transferRoute,
} from "@/components/transaction-item";
import { formatDate, formatIDR } from "@/lib/format";
import type { TransactionRow } from "@/db/queries";

export function TransactionDetailDialog({
  row,
  onClose,
  onEdit,
  onRepeat,
  onDelete,
}: {
  row: TransactionRow;
  onClose: () => void;
  onEdit: () => void;
  onRepeat: () => void;
  onDelete: () => void;
}) {
  const fee = Number(row.fee);
  // biaya admin diubah lewat transaksi induknya; penyesuaian saldo dibuat
  // ulang dari halaman Dompet. Keduanya hanya bisa dihapus.
  const isFee = !!row.feeForId;
  const editable = !isFee && row.type !== "adjustment";

  const details = [
    { label: "Tanggal", value: formatDate(row.date) },
    { label: "Dompet", value: row.type === "transfer" ? transferRoute(row) : row.walletName },
    ...(row.note ? [{ label: "Catatan", value: row.note }] : []),
  ];

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-3">
            <TransactionIcon row={row} />
            <DialogTitle className="min-w-0 break-words">
              {transactionTitle(row)}
            </DialogTitle>
          </div>
          <DialogDescription className="sr-only">Rincian transaksi</DialogDescription>
        </DialogHeader>

        <TransactionAmount row={row} className="text-3xl tracking-tight" />

        <dl className="space-y-2.5">
          {details.map(({ label, value }) => (
            <div key={label} className="flex justify-between gap-6">
              <dt className="shrink-0 text-muted-foreground">{label}</dt>
              <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
            </div>
          ))}
          {fee > 0 && (
            <div className="flex justify-between gap-6">
              <dt className="shrink-0 text-muted-foreground">Biaya admin</dt>
              <dd className="money font-medium">{formatIDR(fee)}</dd>
            </div>
          )}
        </dl>

        {isFee && (
          <p className="text-xs text-muted-foreground">
            Ini biaya admin dari transaksi lain. Nominalnya diubah lewat
            transaksi itu.
          </p>
        )}

        <DialogFooter className="flex-row *:flex-1 sm:*:flex-none">
          <Button variant="destructive" onClick={onDelete}>
            <Trash2 /> Hapus
          </Button>
          {editable && (
            <>
              <Button variant="outline" onClick={onRepeat}>
                <RotateCw /> Catat lagi
              </Button>
              <Button onClick={onEdit}>
                <Pencil /> Edit
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
