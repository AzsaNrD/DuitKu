"use client";

import { TransactionItem } from "@/components/transaction-item";
import { useTransactionDetail } from "@/components/transaction-provider";
import type { TransactionRow } from "@/db/queries";

// Baris-baris transaksi yang membuka rinciannya saat ditekan
export function TransactionList({
  rows,
  hideDate,
}: {
  rows: TransactionRow[];
  hideDate?: boolean;
}) {
  const openDetail = useTransactionDetail();
  return (
    <div className="divide-y">
      {rows.map((row) => (
        <TransactionItem
          key={row.id}
          row={row}
          hideDate={hideDate}
          onSelect={() => openDetail(row)}
        />
      ))}
    </div>
  );
}
