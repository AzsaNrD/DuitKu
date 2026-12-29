"use client";

import { useEffect, useRef } from "react";
import { useEffects3D } from "@/lib/effects-3d";
import { loadStage } from "@/lib/mascot/load";
import type { Stage } from "@/lib/mascot/stage";
import { cn } from "@/lib/utils";

// Celengan ayam di Dashboard: menoleh ke arah kursor dan melompat saat ditekan.
// Tidak dirender kalau animasi 3D dimatikan.
export function Mascot({ className }: { className?: string }) {
  const { on } = useEffects3D();
  return on && <MascotStage className={className} />;
}

function MascotStage({ className }: { className?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<Stage | null>(null);

  useEffect(() => {
    let cancelled = false;

    const start = () =>
      loadStage()
        .then(({ createStage }) => {
          if (cancelled || !ref.current) return;
          stageRef.current = createStage(ref.current, {
            height: 3.7,
            centerY: 1.4,
            maxFps: 30,
          });
          stageRef.current.play("hop");
        })
        // tanpa WebGL atau koneksi, Dashboard cukup tampil tanpa maskot
        .catch(() => {});

    // menunggu halaman lengang supaya tidak memperlambat isi utamanya
    // (Safari belum punya requestIdleCallback)
    const hasIdle = "requestIdleCallback" in window;
    const handle = hasIdle
      ? window.requestIdleCallback(start, { timeout: 3000 })
      : setTimeout(start, 800);

    const onMove = (e: PointerEvent) => {
      const rect = ref.current?.getBoundingClientRect();
      if (!rect) return;
      const x = (e.clientX - rect.left - rect.width / 2) / window.innerWidth;
      const y = (e.clientY - rect.top - rect.height / 2) / window.innerHeight;
      stageRef.current?.lookAt(Math.max(-1, x * 2), Math.min(1, y * 2));
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    return () => {
      cancelled = true;
      if (hasIdle) window.cancelIdleCallback(handle as number);
      else clearTimeout(handle);
      window.removeEventListener("pointermove", onMove);
      stageRef.current?.dispose();
      stageRef.current = null;
    };
  }, []);

  return (
    <button
      ref={ref}
      type="button"
      aria-label="Sapa maskot DuitKu"
      onClick={() => stageRef.current?.play("hop")}
      className={cn(
        "overflow-hidden rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className
      )}
    />
  );
}
