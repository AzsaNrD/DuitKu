import type { Metadata } from "next";
import { requireUserId } from "@/lib/require-user";
import { loadWithDueRecurring } from "@/lib/recurring";
import {
  getTransactionsPage,
  getUserCategories,
  getWalletsWithBalances,
} from "@/db/queries";
import { parseTransactionFilters } from "@/lib/transaction-filters";
import { TransactionsClient } from "./transactions-client";

export const metadata: Metadata = { title: "Transaksi" };

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const userId = await requireUserId();
  const params = await searchParams;

  const filters = parseTransactionFilters((key) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  });

  const [data, wallets, categories] = await loadWithDueRecurring(userId, () =>
    Promise.all([
      getTransactionsPage(userId, filters),
      getWalletsWithBalances(userId),
      getUserCategories(userId),
    ])
  );

  return (
    <TransactionsClient
      data={data}
      wallets={wallets}
      categories={categories}
      filters={filters}
    />
  );
}
