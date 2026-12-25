"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TransactionFilters } from "@/db/queries";
import type { Category, Wallet } from "@/db/schema";

const ALL = "__all__";

const TYPE_ITEMS = [
  { value: "expense", label: "Keluar" },
  { value: "income", label: "Masuk" },
  { value: "transfer", label: "Transfer" },
  { value: "adjustment", label: "Penyesuaian" },
];

// Filter disimpan di URL, jadi bisa ditautkan dan ikut dipakai ekspor CSV
export function useTransactionFilterParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setParam(key: string, value: string | undefined) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    if (key !== "page") params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  return { setParam, reset: () => router.push(pathname) };
}

export function TransactionFilterBar({
  filters,
  wallets,
  categories,
}: {
  filters: TransactionFilters;
  wallets: Wallet[];
  categories: Category[];
}) {
  const { setParam, reset } = useTransactionFilterParams();
  // hanya berlaku di HP; di layar lebar pilihannya selalu tampil
  const [open, setOpen] = useState(false);

  const selects = [
    { key: "type", label: "Tipe", value: filters.type, items: TYPE_ITEMS },
    {
      key: "wallet",
      label: "Dompet",
      value: filters.walletId,
      items: wallets.map((w) => ({ value: w.id, label: w.name })),
    },
    {
      key: "category",
      label: "Kategori",
      value: filters.categoryId,
      items: categories.map((c) => ({ value: c.id, label: c.name })),
    },
  ];
  const dates = [
    { key: "from", label: "Dari", value: filters.dateFrom },
    { key: "to", label: "Sampai", value: filters.dateTo },
  ];

  const active = [
    ...selects.flatMap(({ key, value, items }) => {
      const item = items.find((i) => i.value === value);
      return item ? [{ key, text: item.label }] : [];
    }),
    ...dates.flatMap(({ key, label, value }) =>
      value ? [{ key, text: `${label} ${formatDate(value)}` }] : []
    ),
    ...(filters.q ? [{ key: "q", text: `"${filters.q}"` }] : []),
  ];

  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-3">
        <div className="flex gap-2">
          <form
            role="search"
            className="flex min-w-0 flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const q = new FormData(e.currentTarget).get("q") as string;
              setParam("q", q.trim() || undefined);
            }}
          >
            {/* key: isian ikut berubah saat pencarian dihapus lewat chip */}
            <Input
              key={filters.q}
              type="search"
              name="q"
              defaultValue={filters.q}
              aria-label="Cari transaksi"
              placeholder="Cari catatan, kategori, dompet"
              enterKeyHint="search"
              className="pointer-coarse:h-11"
            />
            {/* di HP cukup tombol cari pada keyboard */}
            <Button
              type="submit"
              variant="outline"
              size="icon"
              className="max-sm:hidden"
              aria-label="Cari"
            >
              <Search />
            </Button>
          </form>
          <Button
            variant={open ? "secondary" : "outline"}
            size="icon"
            className="sm:hidden"
            aria-label="Filter"
            aria-expanded={open}
            aria-controls="transaction-filters"
            onClick={() => setOpen(!open)}
          >
            <SlidersHorizontal />
          </Button>
        </div>

        <div
          id="transaction-filters"
          className={cn(
            "grid-cols-2 items-end gap-2 sm:grid sm:grid-cols-3 lg:grid-cols-5",
            open ? "grid" : "hidden"
          )}
        >
          {selects.map(({ key, label, value, items }) => {
            const options = [{ value: ALL, label: `Semua ${label}` }, ...items];
            return (
              <Select
                key={key}
                items={options}
                value={value ?? ALL}
                onValueChange={(v) => setParam(key, v === ALL ? undefined : (v as string))}
              >
                <SelectTrigger
                  className="w-full max-sm:first:col-span-2"
                  aria-label={`Filter ${label.toLowerCase()}`}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {options.map((i) => (
                    <SelectItem key={i.value} value={i.value}>
                      {i.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          })}
          {/* Kolom tanggal kosong tampil polos di beberapa browser HP (tanpa
              dd/mm/yyyy), jadi tiap kolom diberi label yang terlihat. */}
          {dates.map(({ key, label, value }) => (
            <label key={key} className="min-w-0 space-y-1 text-xs text-muted-foreground">
              {label} tanggal
              <Input
                type="date"
                value={value ?? ""}
                onChange={(e) => setParam(key, e.target.value || undefined)}
                className="text-foreground"
              />
            </label>
          ))}
        </div>

        {active.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {active.map(({ key, text }) => (
              <Button
                key={key}
                variant="secondary"
                size="sm"
                className="max-w-full"
                aria-label={`Hapus filter ${text}`}
                onClick={() => setParam(key, undefined)}
              >
                <span className="truncate">{text}</span> <X />
              </Button>
            ))}
            <Button variant="ghost" size="sm" onClick={reset}>
              Reset
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
