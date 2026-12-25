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
  type TransactionGuestActions,
  type TransactionPreset,
} from "@/components/transaction-form-dialog";
import type { TransactionFormData } from "@/db/queries";

type FormRequest = {
  editing?: EditableTransaction;
  preset?: TransactionPreset;
};

const OpenFormContext = createContext<(request?: FormRequest) => void>(() => {});

// Satu form transaksi untuk seluruh aplikasi, dipasang di layout. Halaman mana
// pun cukup memanggil useTransactionForm() untuk mencatat, mengedit, atau
// transfer.
export function useTransactionForm() {
  return useContext(OpenFormContext);
}

export function TransactionFormProvider({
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
  const openForm = useCallback((next: FormRequest = {}) => setRequest(next), []);

  return (
    <OpenFormContext.Provider value={openForm}>
      {children}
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
  guest?: TransactionGuestActions;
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
