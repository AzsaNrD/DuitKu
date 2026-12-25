"use client";

import { Snowflake } from "lucide-react";
import { useSnow } from "@/lib/snow";

// Sebaran tetap (bukan acak) memakai kelipatan rasio emas, supaya merata
// tanpa pola yang kentara.
const FLAKES = Array.from({ length: 32 }, (_, i) => {
  const spread = (i * 0.618034) % 1;
  const vary = (i * 0.754878) % 1;
  const duration = 11 + vary * 10;
  return {
    crystal: i % 4 === 0,
    size: i % 4 === 0 ? 12 + vary * 8 : 4 + vary * 4,
    style: {
      left: `${spread * 100}%`,
      opacity: 0.45 + vary * 0.4,
      animationDuration: `${duration}s`,
      // mulai di tengah jalan, jadi salju langsung tersebar di seluruh layar
      animationDelay: `${-duration * ((i * 0.414214) % 1)}s`,
      "--snow-drift": `${(spread - 0.5) * 120}px`,
    } as React.CSSProperties,
  };
});

// Salju turun di atas halaman, di bawah header dan dialog. Tidak menangkap
// klik, dan tidak tampil kalau perangkat meminta gerakan dikurangi.
export function Snowfall() {
  const { on } = useSnow();
  if (!on) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden motion-reduce:hidden"
    >
      {FLAKES.map(({ crystal, size, style }, i) => (
        <span key={i} className="snowflake max-md:nth-[n+19]:hidden" style={style}>
          {crystal ? (
            <Snowflake size={size} className="text-sky-400 dark:text-white" />
          ) : (
            // bayangan tipis supaya butir putih tetap terlihat di latar terang
            <span
              className="block rounded-full bg-white shadow-[0_0_3px_1px_rgb(100_116_139/0.45)] dark:shadow-none"
              style={{ width: size, height: size }}
            />
          )}
        </span>
      ))}
    </div>
  );
}

// Tumpukan salju di tepi atas kartu. Induknya harus relative.
export function SnowCap() {
  const { on } = useSnow();
  if (!on) return null;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 20"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 top-0 h-5 w-full fill-white drop-shadow-sm motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-700"
    >
      <path d="M0 0H400V12C396 20 386 20 382 12C380 8 372 8 370 12C366 19 352 19 348 11C345 6 336 6 333 10C328 16 316 15 312 9C308 5 298 5 294 9C288 20 272 20 267 10C264 6 255 6 252 9C248 14 238 14 234 9C230 5 220 5 216 8C211 17 196 17 191 9C188 5 178 5 174 8C170 12 158 12 154 8C150 5 140 5 136 8C130 14 116 14 111 8C107 5 98 5 94 7C88 11 74 11 69 7C65 5 54 5 50 7C44 11 28 11 23 7C18 5 8 6 0 10Z" />
    </svg>
  );
}
