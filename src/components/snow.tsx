"use client";

import { Snowflake } from "lucide-react";
import { useSnow } from "@/lib/snow";

// Sebaran tetap (bukan acak) memakai kelipatan rasio emas, supaya merata
// tanpa pola yang kentara. Semuanya berbentuk kristal: butir bulat di dekat
// nominal bisa terbaca sebagai titik pemisah ribuan.
const FLAKES = Array.from({ length: 20 }, (_, i) => {
  const spread = (i * 0.618034) % 1;
  const vary = (i * 0.754878) % 1;
  const duration = 9 + vary * 8;
  return {
    size: 11 + vary * 9,
    style: {
      left: `${spread * 100}%`,
      opacity: 0.3 + vary * 0.3,
      animationDuration: `${duration}s`,
      // mulai di tengah jalan, jadi salju langsung tersebar di seluruh kartu
      animationDelay: `${-duration * ((i * 0.414214) % 1)}s`,
      "--snow-drift": `${(spread - 0.5) * 50}px`,
    } as React.CSSProperties,
  };
});

// Salju di dalam kartu berwarna: tumpukan di tepi atas dan butir yang turun di
// belakang tulisan. Kartunya harus `relative isolate overflow-hidden`. Butir
// yang turun tidak tampil kalau perangkat meminta gerakan dikurangi.
export function CardSnow() {
  const { on } = useSnow();
  if (!on) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 text-white">
      <div className="motion-reduce:hidden">
        {FLAKES.map(({ size, style }, i) => (
          <span key={i} className="snowflake" style={style}>
            <Snowflake size={size} />
          </span>
        ))}
      </div>
      <svg
        viewBox="0 0 400 20"
        preserveAspectRatio="none"
        className="absolute inset-x-0 top-0 h-5 w-full fill-current"
      >
        <path d="M0 0H400V12C396 20 386 20 382 12C380 8 372 8 370 12C366 19 352 19 348 11C345 6 336 6 333 10C328 16 316 15 312 9C308 5 298 5 294 9C288 20 272 20 267 10C264 6 255 6 252 9C248 14 238 14 234 9C230 5 220 5 216 8C211 17 196 17 191 9C188 5 178 5 174 8C170 12 158 12 154 8C150 5 140 5 136 8C130 14 116 14 111 8C107 5 98 5 94 7C88 11 74 11 69 7C65 5 54 5 50 7C44 11 28 11 23 7C18 5 8 6 0 10Z" />
      </svg>
    </div>
  );
}
