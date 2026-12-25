import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  Scale,
} from "lucide-react";
import { CategoryIcon } from "@/components/category-icon";
import { formatIDR, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TransactionRow } from "@/db/queries";

export function transactionTitle(row: TransactionRow): string {
  if (row.type === "transfer") return "Transfer";
  if (row.type === "adjustment") return "Penyesuaian Saldo";
  return row.categoryName ?? "Tanpa Kategori";
}

export function transferRoute(row: TransactionRow): string {
  return `${row.walletName} → ${row.transferToWalletName ?? "?"}`;
}

export function TransactionAmount({
  row,
  className,
}: {
  row: TransactionRow;
  className?: string;
}) {
  const amount = Number(row.amount);
  // nilai penyesuaian sudah bertanda; tipe lain tandanya ikut tipenya
  const sign = {
    income: "+",
    expense: "-",
    transfer: "",
    adjustment: amount >= 0 ? "+" : "-",
  }[row.type];

  return (
    <span
      className={cn(
        "money font-semibold",
        row.type === "income" && "text-income",
        row.type === "expense" && "text-expense",
        row.type === "adjustment" && "text-warning",
        className
      )}
    >
      {sign}
      {formatIDR(Math.abs(amount))}
    </span>
  );
}

export function TransactionIcon({ row }: { row: TransactionRow }) {
  const color = {
    income: row.categoryColor ?? "#737373",
    expense: row.categoryColor ?? "#737373",
    transfer: "#64748b",
    adjustment: "#f59e0b",
  }[row.type];
  const Fallback = {
    income: ArrowDownLeft,
    expense: ArrowUpRight,
    transfer: ArrowLeftRight,
    adjustment: Scale,
  }[row.type];

  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
      style={{ backgroundColor: color }}
    >
      {row.categoryIcon ? (
        <CategoryIcon icon={row.categoryIcon} className="h-4 w-4" />
      ) : (
        <Fallback className="h-4 w-4" />
      )}
    </span>
  );
}

// Satu baris transaksi. Dengan onSelect barisnya jadi tombol pembuka rincian.
export function TransactionItem({
  row,
  onSelect,
  hideDate = false,
}: {
  row: TransactionRow;
  onSelect?: () => void;
  hideDate?: boolean;
}) {
  const fee = Number(row.fee);
  const details = [
    hideDate ? null : formatDate(row.date),
    row.type === "transfer" ? transferRoute(row) : row.walletName,
    row.note,
  ].filter(Boolean);

  const content = (
    <>
      <TransactionIcon row={row} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {transactionTitle(row)}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {details.join(" · ")}
          {fee > 0 && (
            <>
              {" · "}+ biaya admin <span className="money">{formatIDR(fee)}</span>
            </>
          )}
        </span>
      </span>
      <TransactionAmount row={row} className="shrink-0 text-sm" />
    </>
  );

  if (!onSelect) {
    return <div className="flex items-center gap-3 px-4 py-3">{content}</div>;
  }
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      {content}
      <ChevronRight
        className="-mr-1 h-4 w-4 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
    </button>
  );
}
