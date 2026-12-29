"use client";

import { useEffect, useRef, useState } from "react";
import { registerCelebrationHost, type Celebration } from "@/lib/celebrate";
import { formatIDR } from "@/lib/format";
import { ACTS } from "@/lib/mascot/acts";
import { loadStage } from "@/lib/mascot/load";
import type { Stage } from "@/lib/mascot/stage";
import { cn } from "@/lib/utils";

const TITLES: Record<Celebration["kind"], string[]> = {
  expense: ["Kecatat!", "Sip, masuk!", "Rapi banget!"],
  income: ["Cuan masuk!", "Asik, nambah!", "Rezeki nih!"],
  transfer: ["Udah pindah!", "Beres, pindah!"],
  saving: ["Makin dekat!", "Mantap, nabung!", "Dikit-dikit jadi bukit!"],
  goal: ["Impian tercapai!"],
};

const SIGNS: Partial<Record<Celebration["kind"], string>> = {
  expense: "-",
  income: "+",
  saving: "+",
  goal: "+",
};

const FADE_MS = 200;

type Shown = Celebration & { id: number; title: string };

// Tempat perayaan tampil, dipasang sekali di kerangka halaman dan dipicu lewat
// celebrate() dari mana saja.
export function CelebrationHost() {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    let id = 0;
    return registerCelebrationHost((celebration) => {
      const titles = TITLES[celebration.kind];
      const title = titles[Math.floor(Math.random() * titles.length)];
      setShown({ ...celebration, id: ++id, title });
    });
  }, []);

  return shown && (
    <CelebrationOverlay key={shown.id} {...shown} onDone={() => setShown(null)} />
  );
}

// Menutup sendiri setelah adegannya selesai, atau lebih cepat kalau layar
// ditekan atau pengguna mulai mengetik.
function CelebrationOverlay({
  kind,
  title,
  amount,
  detail,
  onDone,
}: Shown & { onDone: () => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let stage: Stage | undefined;
    let cancelled = false;
    loadStage()
      .then(({ createStage }) => {
        if (cancelled || !stageRef.current) return;
        stage = createStage(stageRef.current, { height: 8.6, centerY: 0.7 });
        stage.play(kind);
      })
      // tanpa WebGL tulisannya tetap tampil sebagai kabar sukses
      .catch(() => {});

    const leave = () => setLeaving(true);
    const timer = window.setTimeout(leave, ACTS[kind].duration * 1000);
    window.addEventListener("keydown", leave);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("keydown", leave);
      stage?.dispose();
    };
  }, [kind]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onDone, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, onDone]);

  return (
    <div
      role="status"
      onPointerDown={() => setLeaving(true)}
      className={cn(
        "fixed inset-0 z-[60] bg-background/95 transition-opacity duration-200 animate-in fade-in-0",
        leaving && "opacity-0"
      )}
    >
      <div ref={stageRef} aria-hidden="true" className="absolute inset-0" />
      <div className="celebration-text absolute inset-x-0 top-[62%] space-y-1.5 px-6 text-center">
        <p className="text-3xl font-extrabold tracking-tight text-primary md:text-4xl">
          {title}
        </p>
        <p className="money text-xl font-bold">
          {SIGNS[kind]}
          {formatIDR(amount)}
        </p>
        {detail && (
          <p className="truncate text-sm text-muted-foreground">{detail}</p>
        )}
      </div>
    </div>
  );
}
