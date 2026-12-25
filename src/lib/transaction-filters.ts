// Filter halaman Transaksi di alamat URL, dipakai bersama halaman akun,
// halaman tamu, dan ekspor CSV supaya ketiganya membaca parameter yang sama.
import type { TransactionFilters } from "@/db/queries";
import type { TransactionType } from "@/db/schema";

const TX_TYPES: readonly TransactionType[] = [
  "income",
  "expense",
  "transfer",
  "adjustment",
];

export function parseTransactionFilters(
  get: (key: string) => string | null | undefined
): TransactionFilters {
  return {
    type: TX_TYPES.find((t) => t === get("type")),
    walletId: get("wallet") || undefined,
    categoryId: get("category") || undefined,
    dateFrom: get("from") || undefined,
    dateTo: get("to") || undefined,
    q: get("q") || undefined,
    page: Number(get("page")) || 1,
  };
}

// Tautan dari grafik atau rincian kategori ke daftar transaksinya
export function categoryTransactionsHref(
  base: "" | "/guest",
  {
    categoryId,
    type,
    range,
  }: {
    categoryId: string;
    type: "income" | "expense";
    range: { start: string; end: string };
  }
): string {
  const params = new URLSearchParams({
    type,
    category: categoryId,
    from: range.start,
    to: range.end,
  });
  return `${base}/transactions?${params}`;
}
