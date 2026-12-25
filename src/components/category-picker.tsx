"use client";

import { useId, useState } from "react";
import { CategoryIcon } from "@/components/category-icon";
import { Button } from "@/components/ui/button";
import type { TransactionFormData } from "@/db/queries";

type CategoryOption = TransactionFormData["categories"][number];

// Dua baris berisi empat. Kalau lebih, tujuh yang paling sering dipakai tampil
// dulu dan slot kedelapan membuka sisanya.
const MAX_COLLAPSED = 8;

// Pilihan kategori berupa ikon yang tinggal ditekan. Memakai radio asli supaya
// tombol panah dan pembaca layar bekerja tanpa kode tambahan.
export function CategoryPicker({
  categories,
  value,
  onChange,
}: {
  // sudah terurut: yang paling sering dipakai lebih dulu
  categories: CategoryOption[];
  value: string | undefined;
  onChange: (id: string) => void;
}) {
  const name = useId();
  const [expanded, setExpanded] = useState(
    () => categories.findIndex((c) => c.id === value) >= MAX_COLLAPSED - 1
  );

  if (categories.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Belum ada kategori untuk tipe ini. Tambahkan lewat menu Kategori.
      </p>
    );
  }

  const collapsed = !expanded && categories.length > MAX_COLLAPSED;
  const visible = collapsed ? categories.slice(0, MAX_COLLAPSED - 1) : categories;

  return (
    <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Kategori">
      {visible.map((c) => (
        <label
          key={c.id}
          className="relative flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-xl border border-transparent px-1 py-2 text-center transition-colors hover:bg-muted/60 has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
        >
          <input
            type="radio"
            name={name}
            value={c.id}
            checked={c.id === value}
            onChange={() => onChange(c.id)}
            className="sr-only"
          />
          <span
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white"
            style={{ backgroundColor: c.color }}
          >
            <CategoryIcon icon={c.icon} className="h-4 w-4" />
          </span>
          <span className="line-clamp-2 w-full text-[11px] leading-tight break-words">
            {c.name}
          </span>
        </label>
      ))}
      {collapsed && (
        <Button
          type="button"
          variant="ghost"
          className="h-full pointer-coarse:h-full text-xs whitespace-normal text-muted-foreground"
          onClick={() => setExpanded(true)}
        >
          +{categories.length - visible.length} lagi
        </Button>
      )}
    </div>
  );
}
