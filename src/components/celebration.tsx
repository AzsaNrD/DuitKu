"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Flame } from "lucide-react";
import {
  endCelebration,
  registerCelebrationHost,
  type Celebration,
} from "@/lib/celebration/celebrate";
import type { Playing } from "@/lib/celebration/stage";
import { loadStage } from "@/lib/celebration/load";
import { formatIDR } from "@/lib/format";
import { streakLabel } from "@/lib/streak";
import { AnimatedMoney } from "@/components/animated-money";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TITLES: Record<Celebration["kind"], string[]> = {
  expense: ["Sudah dicatat!", "Oke, tersimpan!"],
  income: ["Uang masuk dicatat!", "Asik, saldo nambah!"],
  transfer: ["Transfer dicatat!", "Oke, saldo dipindah!"],
  saving: ["Tabungan bertambah!", "Impian makin dekat!"],
  goal: ["Impian tercapai!"],
};

const SIGNS: Partial<Record<Celebration["kind"], string>> = {
  expense: "-",
  income: "+",
  saving: "+",
  goal: "+",
};

const FADE_MS = 250;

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

  function handleDone() {
    setShown(null);
    endCelebration();
  }

  return shown && (
    <CelebrationOverlay key={shown.id} {...shown} onDone={handleDone} />
  );
}

// Tetap tampil sampai tombol Lanjut atau Escape ditekan. Ketukan di tempat lain
// hanya membuat koinnya melompat, supaya layarnya tidak tertutup tanpa sengaja.
// Memakai <dialog> supaya halaman di belakangnya tidak ikut menerima ketukan
// dan Enter.
function CelebrationOverlay({
  kind,
  title,
  amount,
  detail,
  streak,
  onDone,
}: Shown & { onDone: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<Playing | null>(null);
  const titleId = useId();
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadStage()
      .then(({ playScene }) => {
        if (cancelled || !stageRef.current) return;
        sceneRef.current = playScene(stageRef.current, kind);
      })
      // tanpa WebGL tulisannya tetap tampil sebagai kabar sukses
      .catch(() => {});

    return () => {
      cancelled = true;
      sceneRef.current?.stop();
      sceneRef.current = null;
    };
  }, [kind]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onDone, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, onDone]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClick={() => sceneRef.current?.poke()}
      onCancel={(e) => {
        e.preventDefault();
        setLeaving(true);
      }}
      // Enter yang masih tertahan dari form tidak boleh ikut menekan Lanjut
      onKeyDown={(e) => e.repeat && e.preventDefault()}
      className={cn(
        "fixed inset-0 size-full max-h-none max-w-none bg-background text-foreground transition-opacity duration-250 animate-in fade-in-0",
        leaving && "opacity-0"
      )}
    >
      <div
        ref={stageRef}
        aria-hidden="true"
        className={cn(
          // di layar pendek (HP miring) koinnya dinaikkan supaya tidak
          // menutupi judul
          "absolute inset-0 transition-transform duration-250 ease-in [@media(max-height:30rem)]:-top-14 [@media(max-height:30rem)]:bottom-14",
          leaving && "-translate-y-24 scale-75"
        )}
      />
      <div className="celebration-text absolute inset-x-0 top-[min(62%,calc(100%-12rem))] space-y-1.5 px-6 text-center">
        <p id={titleId} className="text-3xl font-extrabold tracking-tight text-primary md:text-4xl">
          {title}
        </p>
        <p className="money text-xl font-bold">
          <span className="sr-only">
            {SIGNS[kind]}
            {formatIDR(amount)}
          </span>
          <span aria-hidden="true">
            {SIGNS[kind]}
            <AnimatedMoney value={amount} duration={900} delay={470} duringCelebration />
          </span>
        </p>
        {detail && (
          <p className="truncate text-sm text-muted-foreground">{detail}</p>
        )}
        {streak && (
          <p className="mx-auto flex w-fit items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
            <Flame className="h-4 w-4" aria-hidden="true" />
            {streakLabel(streak)}
          </p>
        )}
        <Button
          size="lg"
          className="mt-5 min-w-40"
          onClick={(e) => {
            e.stopPropagation();
            setLeaving(true);
          }}
        >
          Lanjut
        </Button>
      </div>
    </dialog>
  );
}
