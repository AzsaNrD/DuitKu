"use client";

const PRESETS = [10_000, 50_000, 100_000, 500_000, 1_000_000];

function compact(n: number) {
  if (n % 1_000 !== 0) return n.toLocaleString("id-ID");
  return n >= 1_000_000 ? `${n / 1_000_000}jt` : `${n / 1_000}rb`;
}

// Chip nominal cepat: menambah nilai input (bisa dikombinasi,
// mis. +100rb lalu +50rb = 150.000). Nilai di-set lewat native setter
// + event input supaya format ribuan & react-hook-form ikut ter-update,
// persis seperti mengetik manual.
// `replace` mengganti nilai (untuk nominal tetap seperti biaya admin),
// bukan menambahnya.
export function QuickAmounts({
  targetId,
  presets = PRESETS,
  replace = false,
}: {
  targetId: string;
  presets?: number[];
  replace?: boolean;
}) {
  function add(amount: number) {
    const el = document.getElementById(targetId) as HTMLInputElement | null;
    if (!el) return;
    const current = replace ? 0 : Number(el.value.replace(/\D/g, "")) || 0;
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    )?.set;
    setter?.call(el, String(current + amount));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.focus();
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {presets.map((preset) => (
        <button
          key={preset}
          type="button"
          onClick={() => add(preset)}
          className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95 max-sm:min-h-11 max-sm:flex-1 max-sm:px-1 max-sm:text-sm"
        >
          {replace ? "" : "+"}
          {compact(preset)}
        </button>
      ))}
    </div>
  );
}
