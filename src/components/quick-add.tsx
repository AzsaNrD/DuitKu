"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTransactionForm } from "@/components/transaction-form-provider";

// Tombol catat yang ada di semua halaman: di header untuk layar lebar, dan
// melayang di atas menu bawah untuk HP supaya terjangkau jempol.
export function QuickAddButton() {
  const openForm = useTransactionForm();
  return (
    <Button size="sm" className="hidden md:inline-flex" onClick={() => openForm()}>
      <Plus /> Catat Transaksi
    </Button>
  );
}

export function QuickAddFab() {
  const openForm = useTransactionForm();
  return (
    <button
      type="button"
      onClick={() => openForm()}
      aria-label="Catat transaksi"
      className="fixed right-4 bottom-18 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-bento-hover outline-none transition-transform focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95 md:hidden"
    >
      <Plus className="h-6 w-6" aria-hidden="true" />
    </button>
  );
}
