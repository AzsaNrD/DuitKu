// Isi file CSV transaksi, dipakai bersama /api/export (akun) dan ekspor mode
// tanpa akun supaya kolom dan formatnya sama persis.
import type { TransactionRow } from "@/db/queries";
import type { TransactionType } from "@/db/schema";

const TYPE_LABELS: Record<TransactionType, string> = {
  income: "Masuk",
  expense: "Keluar",
  transfer: "Transfer",
  adjustment: "Penyesuaian",
};

const HEADER = [
  "Tanggal",
  "Tipe",
  "Kategori",
  "Dompet",
  "Dompet Tujuan",
  "Jumlah",
  "Catatan",
];

function csvCell(value: string | null): string {
  const s = value ?? "";
  return /[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function categoryLabel(row: TransactionRow): string {
  if (row.type === "transfer") return "";
  if (row.type === "adjustment") return "Penyesuaian Saldo";
  return row.categoryName ?? "Tanpa Kategori";
}

export function buildTransactionsCsv(rows: TransactionRow[]): string {
  const lines = rows.map((r) =>
    [
      r.date,
      TYPE_LABELS[r.type],
      csvCell(categoryLabel(r)),
      csvCell(r.walletName),
      csvCell(r.transferToWalletName),
      r.amount,
      csvCell(r.note),
    ].join(",")
  );
  // BOM supaya Excel membaca UTF-8 dengan benar
  return "\uFEFF" + [HEADER.join(","), ...lines].join("\r\n");
}
