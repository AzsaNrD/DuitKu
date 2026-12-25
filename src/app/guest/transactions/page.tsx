"use client";

import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import {
  TransactionsClient,
  type TransactionsGuestActions,
} from "@/app/(app)/transactions/transactions-client";
import {
  computeTransactionsPage,
  computeWalletsWithBalances,
  deleteGuestTransaction,
  restoreGuestTransactions,
  downloadGuestTransactionsCsv,
  useGuestData,
} from "@/lib/guest-store";
import { parseTransactionFilters } from "@/lib/transaction-filters";

export default function GuestTransactionsPage() {
  return (
    <Suspense>
      <GuestTransactionsContent />
    </Suspense>
  );
}

function GuestTransactionsContent() {
  const searchParams = useSearchParams();
  const filters = useMemo(
    () => parseTransactionFilters((key) => searchParams.get(key)),
    [searchParams]
  );
  const data = useGuestData();

  const pageData = useMemo(
    () => computeTransactionsPage(data, filters),
    [data, filters]
  );
  const wallets = useMemo(() => computeWalletsWithBalances(data), [data]);

  const actions = useMemo<TransactionsGuestActions>(
    () => ({
      deleteTransaction: deleteGuestTransaction,
      restoreTransactions: restoreGuestTransactions,
      onExportCsv: () => downloadGuestTransactionsCsv(filters),
    }),
    [filters]
  );

  return (
    <TransactionsClient
      data={pageData}
      wallets={wallets}
      categories={data.categories}
      filters={filters}
      guest={actions}
    />
  );
}
