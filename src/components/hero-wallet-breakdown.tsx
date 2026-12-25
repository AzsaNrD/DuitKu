import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatIDR } from "@/lib/format";
import { cn } from "@/lib/utils";

type WalletLike = { id: string; name: string; balance: number };

// Putih dengan kepekatan menurun, supaya terbaca di atas gradasi hijau
// tanpa bergantung pada warna dompet yang dipilih pengguna.
const SHADES = ["bg-white", "bg-white/75", "bg-white/55", "bg-white/40", "bg-white/25"];
const MAX_ROWS = SHADES.length;

// Rincian saldo di kartu Total Saldo: bilah proporsi dan dompet terbesar.
// Maknanya ada di daftar angka; bilahnya hanya penguat visual.
export function HeroWalletBreakdown({
  wallets,
  href,
}: {
  wallets: WalletLike[];
  href: string;
}) {
  const sorted = [...wallets].sort((a, b) => b.balance - a.balance);
  // baris terakhir dipakai untuk gabungan sisanya kalau tidak muat
  const shown = sorted.length > MAX_ROWS ? sorted.slice(0, MAX_ROWS - 1) : sorted;
  const rest = sorted.slice(shown.length);
  const restTotal = rest.reduce((sum, w) => sum + w.balance, 0);

  const rows = [
    ...shown.map((w, i) => ({
      key: w.id,
      name: w.name,
      balance: w.balance,
      shade: SHADES[i],
    })),
    ...(rest.length > 0
      ? [
          {
            key: "rest",
            name: `${rest.length} dompet lainnya`,
            balance: restTotal,
            shade: SHADES[MAX_ROWS - 1],
          },
        ]
      : []),
  ];

  const positiveTotal = rows.reduce((sum, r) => sum + Math.max(0, r.balance), 0);

  return (
    <div className="space-y-3">
      {positiveTotal > 0 && (
        <div
          aria-hidden="true"
          className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-white/15"
        >
          {rows
            .filter((r) => r.balance > 0)
            .map((r) => (
              <div
                key={r.key}
                className={cn("h-full first:rounded-l-full last:rounded-r-full", r.shade)}
                style={{ width: `${(r.balance / positiveTotal) * 100}%` }}
              />
            ))}
        </div>
      )}
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className={cn("h-2 w-2 shrink-0 rounded-full", r.shade)}
              />
              <span className="truncate text-white/85">{r.name}</span>
            </span>
            <span className="money shrink-0 font-medium">{formatIDR(r.balance)}</span>
          </li>
        ))}
      </ul>
      <Link
        href={href}
        className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-white underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-white/50 pointer-coarse:py-2"
      >
        Kelola dompet <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
