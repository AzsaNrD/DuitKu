import Link from "next/link";
import { Repeat } from "lucide-react";
import { CategoryIcon } from "@/components/category-icon";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardViewData } from "@/lib/dashboard";
import { formatDate, formatIDR } from "@/lib/format";
import { daysBetweenInclusive } from "@/lib/period";
import { cn } from "@/lib/utils";

const MAX_ROWS = 4;

function whenLabel(date: string, today: string) {
  const days = daysBetweenInclusive(today, date) - 1;
  if (days <= 0) return "Hari ini";
  return days === 1 ? "Besok" : `${days} hari lagi`;
}

export function UpcomingBillsCard({
  upcoming,
  today,
  base,
  className,
}: {
  upcoming: NonNullable<DashboardViewData["upcoming"]>;
  today: string;
  base: "" | "/guest";
  className?: string;
}) {
  const { bills, total, balanceAfter, excludesSavings, until } = upcoming;
  const shown = bills.slice(0, MAX_ROWS);
  const rest = bills.length - shown.length;

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="space-y-0.5">
          <CardTitle className="text-base">Tagihan Mendatang</CardTitle>
          <p className="text-xs text-muted-foreground">
            Dari transaksi berulang, sampai {formatDate(until)}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={`${base}/recurring`} />}
        >
          Kelola
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
          {shown.map((bill) => (
            <li key={bill.id} className="flex items-center gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: bill.color ?? "#737373" }}
              >
                {bill.icon ? (
                  <CategoryIcon icon={bill.icon} className="h-4 w-4" />
                ) : (
                  <Repeat className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{bill.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {whenLabel(bill.next, today)}
                  {bill.count > 1 && ` · ${bill.count} kali`}
                </p>
              </div>
              <span className="money shrink-0 font-semibold">
                {formatIDR(bill.total)}
              </span>
            </li>
          ))}
        </ul>
        {rest > 0 && (
          <p className="text-xs text-muted-foreground">
            Dan {rest} tagihan lainnya, sudah ikut dihitung di bawah.
          </p>
        )}
        <dl className="grid gap-1.5 rounded-xl bg-muted/50 p-3">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Total tagihan</dt>
            <dd className="money font-semibold">{formatIDR(total)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">
              Sisa saldo setelah dibayar
              {excludesSavings && " (tanpa tabungan)"}
            </dt>
            <dd
              className={cn(
                "money shrink-0 font-semibold",
                balanceAfter < 0 && "text-expense"
              )}
            >
              {formatIDR(balanceAfter)}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
