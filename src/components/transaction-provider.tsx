"use client";

import {
  createContext,
  Suspense,
  use,
  useCallback,
  useContext,
  useState,
} from "react";
import Link from "next/link";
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
  TransactionFormDialog,
  type EditableTransaction,
  type TransactionFormGuestActions,
  type TransactionPreset,
} from "@/components/transaction-form-dialog";
import { TransactionDetailDialog } from "@/components/transaction-detail-dialog";
import { deleteTransaction, restoreTransactions } from "@/actions/transactions";
import { undoableToast, type ActionResult } from "@/lib/action-toast";
import type { TransactionFormData, TransactionRow } from "@/db/queries";

type FormRequest = {
  editing?: EditableTransaction;
  preset?: TransactionPreset;
};

export type TransactionGuestActions = TransactionFormGuestActions & {
  deleteTransaction: (
    id: string
  ) => Promise<ActionResult & { snapshot?: unknown }>;
  restoreTransactions: (snapshot: never) => Promise<ActionResult>;
};

const OpenFormContext = createContext<(request?: FormRequest) => void>(() => {});
const OpenDetailContext = createContext<(row: TransactionRow) => void>(() => {});

// Form dan rincian transaksi cukup satu untuk seluruh aplikasi, dipasang di
// layout. Halaman mana pun membukanya lewat dua hook ini.
export function useTransactionForm() {
  return useContext(OpenFormContext);
}

export function useTransactionDetail() {
  return useContext(OpenDetailContext);
}

export function TransactionProvider({
  data,
  guest,
  children,
}: {
  // Mode akun mengirim promise supaya layout tidak menunggu query-nya; baru
  // dibaca saat form dibuka. Mode tanpa akun mengirim datanya langsung.
  data: TransactionFormData | Promise<TransactionFormData>;
  guest?: TransactionGuestActions;
  children: React.ReactNode;
}) {
  const [request, setRequest] = useState<FormRequest | null>(null);
  const [detail, setDetail] = useState<TransactionRow | null>(null);
  const openForm = useCallback((next: FormRequest = {}) => setRequest(next), []);

  function openFormFrom(row: TransactionRow, mode: "edit" | "repeat") {
    // penyesuaian saldo tidak punya tombolnya; ini hanya menyempitkan tipe
    if (row.type === "adjustment") return;
    const values = {
      type: row.type,
      amount: row.amount,
      walletId: row.walletId,
      categoryId: row.categoryId,
      transferToWalletId: row.transferToWalletId,
      note: row.note,
      fee: Number(row.fee),
    };
    setDetail(null);
    setRequest(
      mode === "edit"
        ? { editing: { ...values, id: row.id, date: row.date } }
        : { preset: values }
    );
  }

  // langsung dihapus tanpa konfirmasi; salah tekan bisa diurungkan dari toast
  function handleDelete(row: TransactionRow) {
    setDetail(null);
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

  return (
    <OpenFormContext.Provider value={openForm}>
      <OpenDetailContext.Provider value={setDetail}>
        {children}
      </OpenDetailContext.Provider>
      {detail && (
        <TransactionDetailDialog
          row={detail}
          onClose={() => setDetail(null)}
          onEdit={() => openFormFrom(detail, "edit")}
          onRepeat={() => openFormFrom(detail, "repeat")}
          onDelete={() => handleDelete(detail)}
        />
      )}
      {request && (
        <Suspense>
          <RequestedForm
            {...request}
            data={data}
            guest={guest}
            onClose={() => setRequest(null)}
          />
        </Suspense>
      )}
    </OpenFormContext.Provider>
  );
}

function RequestedForm({
  data,
  guest,
  onClose,
  ...request
}: FormRequest & {
  data: TransactionFormData | Promise<TransactionFormData>;
  guest?: TransactionFormGuestActions;
  onClose: () => void;
}) {
  const { wallets, categories } = "then" in data ? use(data) : data;

  if (wallets.length === 0) {
    return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah dompet dulu, yuk</DialogTitle>
            <DialogDescription>
              Transaksi harus tahu uangnya keluar atau masuk ke mana. Bikin satu
              dompet dulu, misalnya Cash atau rekening bank.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              nativeButton={false}
              onClick={onClose}
              render={<Link href={`${guest ? "/guest" : ""}/wallets`} />}
            >
              Tambah Dompet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <TransactionFormDialog
      {...request}
      wallets={wallets}
      categories={categories}
      guest={guest}
      onClose={onClose}
    />
  );
}
