"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Download,
  HandCoins,
  Plus,
  Repeat,
  Search,
} from "lucide-react";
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
import { EmptyState } from "@/components/empty-state";
import { useTransactionForm } from "@/components/transaction-form-provider";
import { TransactionItem } from "@/components/transaction-item";
import { deleteTransaction, restoreTransactions } from "@/actions/transactions";
import { undoableToast, type ActionResult } from "@/lib/action-toast";
import { formatIDR, formatDate, todayString } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  getTransactionsPage,
  TransactionRow,
  TransactionFilters,
} from "@/db/queries";
import type { Category, Wallet } from "@/db/schema";
import { TransactionDetailDialog } from "./transaction-detail-dialog";
import {
  TransactionFilterBar,
  useTransactionFilterParams,
} from "./transaction-filter-bar";

type PageData = Awaited<ReturnType<typeof getTransactionsPage>>;

// override untuk mode tanpa akun (localStorage) — defaultnya action server
// asli + tombol export CSV lewat /api/export, jadi halaman yang sudah ada
// (login) tidak perlu berubah sama sekali
export type TransactionsGuestActions = {
  deleteTransaction: (
    id: string
  ) => Promise<ActionResult & { snapshot?: unknown }>;
  restoreTransactions: (snapshot: never) => Promise<ActionResult>;
  onExportCsv: () => void;
};

// kelompokkan baris (sudah terurut tanggal desc) per tanggal,
// dengan selisih harian (income - expense, transfer diabaikan)
function groupByDate(rows: TransactionRow[]) {
  const groups: { date: string; rows: TransactionRow[]; net: number }[] = [];
  for (const row of rows) {
    let group = groups[groups.length - 1];
    if (!group || group.date !== row.date) {
      group = { date: row.date, rows: [], net: 0 };
      groups.push(group);
    }
    group.rows.push(row);
    if (row.type === "income") group.net += Number(row.amount);
    if (row.type === "expense") group.net -= Number(row.amount);
  }
  return groups;
}

function dateLabel(date: string) {
  const today = todayString();
  if (date === today) return "Hari Ini";
  const [y, m, d] = date.split("-").map(Number);
  const yesterday = new Date(Date.UTC(y, m - 1, d));
  const todayParts = today.split("-").map(Number);
  const diffDays = Math.round(
    (Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2]) -
      yesterday.getTime()) /
      86400000
  );
  if (diffDays === 1) return "Kemarin";
  return formatDate(date);
}

export function TransactionsClient({
  data,
  wallets,
  categories,
  filters,
  guest,
}: {
  data: PageData;
  wallets: Wallet[];
  categories: Category[];
  filters: TransactionFilters;
  guest?: TransactionsGuestActions;
}) {
  const searchParams = useSearchParams();
  const { setParam, reset } = useTransactionFilterParams();
  const openForm = useTransactionForm();
  const [selected, setSelected] = useState<TransactionRow | null>(null);
  const [confirmExport, setConfirmExport] = useState(false);

  const base = guest ? "/guest" : "";
  const hasFilters =
    filters.type ||
    filters.walletId ||
    filters.categoryId ||
    filters.dateFrom ||
    filters.dateTo ||
    filters.q;

  function openEdit(row: TransactionRow) {
    // penyesuaian saldo tidak punya tombol edit; ini hanya menyempitkan tipe
    if (row.type === "adjustment") return;
    setSelected(null);
    openForm({
      editing: {
        id: row.id,
        type: row.type,
        amount: row.amount,
        walletId: row.walletId,
        categoryId: row.categoryId,
        transferToWalletId: row.transferToWalletId,
        date: row.date,
        note: row.note,
        fee: Number(row.fee),
      },
    });
  }

  // langsung dihapus tanpa konfirmasi; salah tekan bisa diurungkan dari toast
  function handleDelete(row: TransactionRow) {
    setSelected(null);
    const deleteFn = guest?.deleteTransaction ?? deleteTransaction;
    const restoreFn = guest?.restoreTransactions ?? restoreTransactions;
    undoableToast(
      deleteFn(row.id),
      restoreFn as (s: unknown) => Promise<ActionResult>,
      {
        loading: "Menghapus transaksi...",
        success: "Transaksi dihapus",
        restored: "Transaksi dipulihkan",
      }
    );
  }

  function startExport() {
    if (guest) {
      guest.onExportCsv();
      return;
    }
    // route handler /api/export menerima query filter yang sama
    const a = document.createElement("a");
    a.href = `/api/export?${searchParams.toString()}`;
    a.download = "";
    a.click();
  }

  // CSV kosong cuma berisi baris judul, jadi tanya dulu sebelum mengunduh
  function handleExport() {
    if (data.total === 0) setConfirmExport(true);
    else startExport();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Transaksi</h1>
        <div className="flex gap-2">
          <Button
            variant="outline"
            title="Unduh CSV (mengikuti filter aktif)"
            onClick={handleExport}
          >
            <Download /> <span className="hidden sm:inline">Ekspor</span>
          </Button>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href={`${base}/recurring`} />}
            aria-label="Transaksi berulang"
          >
            <Repeat /> <span className="hidden sm:inline">Berulang</span>
          </Button>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href={`${base}/splits`} />}
            aria-label="Talangan"
          >
            <HandCoins /> <span className="hidden sm:inline">Talangan</span>
          </Button>
        </div>
      </div>

      <TransactionFilterBar
        filters={filters}
        wallets={wallets}
        categories={categories}
      />

      {/* List */}
      {data.rows.length === 0 ? (
        <Card>
          <CardContent>
            {hasFilters ? (
              <EmptyState
                icon={Search}
                title="Tidak ada transaksi yang cocok"
                description="Coba ubah atau reset filter untuk melihat transaksi lainnya."
                action={
                  <Button variant="outline" size="sm" onClick={reset}>
                    Reset Filter
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={ArrowLeftRight}
                title="Belum ada transaksi"
                description="Mulai catat uang masuk dan keluar supaya keuanganmu terpantau."
                action={
                  <Button onClick={() => openForm()}>
                    <Plus /> Catat Transaksi Pertama
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {groupByDate(data.rows).map(({ date, rows, net }) => (
            <Card key={date} className="py-0">
              <CardContent className="p-0">
                <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {dateLabel(date)}
                  </span>
                  {net !== 0 && (
                    <span
                      className={cn(
                        "money text-xs font-semibold",
                        net > 0
                          ? "text-income"
                          : "text-expense"
                      )}
                    >
                      {net > 0 ? "+" : "-"}
                      {formatIDR(Math.abs(net))}
                    </span>
                  )}
                </div>
                <div className="divide-y">
                  {rows.map((row) => (
                    <TransactionItem
                      key={row.id}
                      row={row}
                      hideDate
                      onSelect={() => setSelected(row)}
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {data.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="icon"
            disabled={data.page <= 1}
            onClick={() => setParam("page", String(data.page - 1))}
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm text-muted-foreground">
            Halaman {data.page} dari {data.totalPages} ({data.total} transaksi)
          </span>
          <Button
            variant="outline"
            size="icon"
            disabled={data.page >= data.totalPages}
            onClick={() => setParam("page", String(data.page + 1))}
            aria-label="Halaman berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {selected && (
        <TransactionDetailDialog
          row={selected}
          onClose={() => setSelected(null)}
          onEdit={() => openEdit(selected)}
          onDelete={() => handleDelete(selected)}
        />
      )}

      <Dialog open={confirmExport} onOpenChange={setConfirmExport}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tidak ada transaksi untuk diunduh</DialogTitle>
            <DialogDescription>
              {hasFilters
                ? "Tidak ada transaksi yang cocok dengan filter aktif."
                : "Kamu belum mencatat transaksi apa pun."}{" "}
              File CSV hanya akan berisi baris judul kolom. Tetap lanjut
              mengunduh?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmExport(false)}>
              Batal
            </Button>
            <Button
              onClick={() => {
                setConfirmExport(false);
                startExport();
              }}
            >
              Tetap Unduh
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
