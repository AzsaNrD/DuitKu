"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ChevronUp } from "lucide-react";
import { formatIDR } from "@/lib/format";
import { categoryTransactionsHref } from "@/lib/transaction-filters";

// Daftar panjang dipotong ke beberapa teratas supaya kartu tidak jauh lebih
// tinggi dari kartu di sebelahnya; sisanya dibuka lewat tombol, bukan scroll.
const LIMIT = 5;

export function CategoryBars({
  title,
  type,
  items,
  range,
  base,
}: {
  title: string;
  type: "income" | "expense";
  items: {
    categoryId: string | null;
    name: string;
    color: string;
    total: number;
  }[];
  range: { start: string; end: string };
  base: "" | "/guest";
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, LIMIT);
  const hidden = items.length - LIMIT;
  const total = items.reduce((sum, item) => sum + item.total, 0);

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Tidak ada data.</p>
      ) : (
        visible.map((item) => {
          const pct = total > 0 ? (item.total / total) * 100 : 0;
          const content = (
            <>
              <span className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="money font-medium">
                    {formatIDR(item.total)}{" "}
                    <span className="text-xs text-muted-foreground">
                      ({pct.toFixed(0)}%)
                    </span>
                  </span>
                  {item.categoryId && (
                    <ChevronRight
                      className="h-4 w-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                </span>
              </span>
              <span className="block h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${pct}%`, backgroundColor: item.color }}
                />
              </span>
            </>
          );
          const key = item.categoryId ?? item.name;
          return item.categoryId ? (
            <Link
              key={key}
              href={categoryTransactionsHref(base, {
                categoryId: item.categoryId,
                type,
                range,
              })}
              className="-mx-2 block space-y-1 rounded-lg px-2 py-1 transition-colors hover:bg-muted/50"
            >
              {content}
            </Link>
          ) : (
            <div key={key} className="space-y-1 py-1">
              {content}
            </div>
          );
        })
      )}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 rounded-md py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {expanded ? (
            <>
              Tampilkan lebih sedikit <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </>
          ) : (
            <>
              Tampilkan {hidden} lainnya <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      )}
    </div>
  );
}
