"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChartPie } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { EmptyState } from "@/components/empty-state";
import { formatIDR } from "@/lib/format";
import { categoryTransactionsHref } from "@/lib/transaction-filters";

type CategoryTotal = {
  categoryId: string | null;
  name: string;
  color: string;
  total: number;
};

// Legenda dibatasi supaya tinggi kartu tidak ikut membengkak: 5 kategori
// terbesar ditampilkan sendiri, sisanya digabung jadi satu irisan "Lainnya".
const MAX_SLICES = 6;

function limitSlices(data: CategoryTotal[]): CategoryTotal[] {
  if (data.length <= MAX_SLICES) return data;
  const sorted = [...data].sort((a, b) => b.total - a.total);
  const top = sorted.slice(0, MAX_SLICES - 1);
  const rest = sorted.slice(MAX_SLICES - 1);
  return [
    ...top,
    {
      categoryId: null,
      name: `${rest.length} kategori lain`,
      color: "#737373",
      total: rest.reduce((sum, c) => sum + c.total, 0),
    },
  ];
}

export function ExpensePieChart({
  data,
  range,
  base,
  repaid = 0,
}: {
  data: CategoryTotal[];
  // rentang tanggal data, untuk tautan ke daftar transaksinya
  range: { start: string; end: string };
  base: "" | "/guest";
  // pengembalian Talangan yang belum dikurangkan dari total per kategori
  repaid?: number;
}) {
  const router = useRouter();

  if (data.length === 0) {
    return (
      <EmptyState
        compact
        icon={ChartPie}
        title="Belum ada pengeluaran"
        description="Grafik komposisi kategori akan muncul setelah ada transaksi keluar."
      />
    );
  }

  const total = data.reduce((sum, c) => sum + c.total, 0);
  const slices = limitSlices(data).map((c) => ({
    ...c,
    href: c.categoryId
      ? categoryTransactionsHref(base, {
          categoryId: c.categoryId,
          type: "expense",
          range,
        })
      : null,
  }));

  return (
    <div className="space-y-4">
      <div className="relative">
        <ResponsiveContainer width="100%" height={210}>
          <PieChart>
            <Pie
              data={slices}
              dataKey="total"
              nameKey="name"
              innerRadius={68}
              outerRadius={98}
              paddingAngle={2}
              strokeWidth={0}
              onClick={(_, index) => {
                const href = slices[index]?.href;
                if (href) router.push(href);
              }}
            >
              {slices.map((slice) => (
                <Cell
                  key={slice.name}
                  fill={slice.color}
                  cursor={slice.href ? "pointer" : undefined}
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => formatIDR(Number(value))}
              // di atas tulisan total di tengah donat
              wrapperStyle={{ zIndex: 1 }}
              contentStyle={{
                backgroundColor: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: "8px",
                color: "var(--popover-foreground)",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs text-muted-foreground">Total</span>
          <span className="money text-sm font-bold">{formatIDR(total)}</span>
        </div>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
        {slices.map((slice) => {
          const label = (
            <>
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: slice.color }}
              />
              {slice.name}
            </>
          );
          const className = "flex items-center gap-1.5 py-1 pointer-coarse:py-2";
          return (
            <li key={slice.name}>
              {slice.href ? (
                <Link
                  href={slice.href}
                  className={`${className} underline-offset-4 hover:underline`}
                >
                  {label}
                </Link>
              ) : (
                <span className={className}>{label}</span>
              )}
            </li>
          );
        })}
      </ul>
      {repaid > 0 && (
        <p className="text-center text-xs text-muted-foreground">
          Belum dikurangi pengembalian Talangan{" "}
          <span className="money">{formatIDR(repaid)}</span>.
        </p>
      )}
    </div>
  );
}
