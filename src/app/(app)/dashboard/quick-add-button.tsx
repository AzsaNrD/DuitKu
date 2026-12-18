"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  TransactionFormDialog,
  type TransactionGuestActions,
} from "@/components/transaction-form-dialog";
import type { Category, Wallet } from "@/db/schema";

export function QuickAddButton({
  wallets,
  categories,
  guest,
}: {
  wallets: Pick<Wallet, "id" | "name">[];
  categories: Pick<Category, "id" | "name" | "type">[];
  // aksi mode tanpa akun; tanpa ini dipakai aksi server
  guest?: TransactionGuestActions;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={wallets.length === 0}>
        <Plus /> Catat Transaksi
      </Button>
      {open && (
        <TransactionFormDialog
          open={open}
          onOpenChange={setOpen}
          wallets={wallets}
          categories={categories}
          guest={guest}
        />
      )}
    </>
  );
}
