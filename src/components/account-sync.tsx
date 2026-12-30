"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { CloudUpload, History, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NAV_ITEMS } from "@/components/nav-links";
import { OutboxDialog } from "@/components/outbox-dialog";
import {
  markAccountChanged,
  saveAccountPages,
  savedCopyTime,
  saveLatestAccountPages,
  setAccountOwner,
} from "@/lib/offline";
import { flushOutbox, setOutboxOwner, useOutbox } from "@/lib/outbox";
import { cn } from "@/lib/utils";

const RETRY_MS = 20_000;
const SAVE_DELAY_MS = 3_000;
// Muat ulang otomatis dari salinan ke versi server, paling sering sekali
// semenit. Tanpa batas ini, jaringan yang sangat lambat bisa membuat halaman
// dimuat ulang terus-menerus.
const RELOAD_KEY = "duitku-last-reload";
const RELOAD_GAP_MS = 60_000;

const noSubscription = () => () => {};

const timeFormat = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

// Jangan memuat ulang saat pengguna sedang mengisi sesuatu
function isBusy() {
  return (
    document.querySelector('[role="dialog"], dialog[open]') !== null ||
    document.activeElement?.matches("input, textarea, select") === true
  );
}

async function serverReachable() {
  try {
    const response = await fetch("/manifest.webmanifest", {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function replaceSavedCopy() {
  const last = Number(sessionStorage.getItem(RELOAD_KEY));
  if (isBusy() || Date.now() - last < RELOAD_GAP_MS) return;
  if (!(await serverReachable()) || isBusy()) return;
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  window.location.reload();
}

// Penghubung mode akun dengan penyimpanan offline: menyiapkan salinan halaman,
// mengirim antrean catatan, dan memberi tahu kalau yang tampil data lama.
export function AccountSync({ userId }: { userId: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const items = useOutbox();
  const [needsLogin, setNeedsLogin] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const savedAt = useSyncExternalStore(noSubscription, savedCopyTime, () => null);

  const sync = useCallback(async () => {
    if (!navigator.onLine) return;
    const result = await flushOutbox();
    setNeedsLogin(result.needsLogin);
    if (result.sent > 0) {
      markAccountChanged();
      toast.success(`${result.sent} catatan terkirim`, { id: "outbox-sent" });
      router.refresh();
    }
    if (savedCopyTime()) await replaceSavedCopy();
  }, [router]);

  useEffect(() => {
    setOutboxOwner(userId);
    setAccountOwner(userId);
  }, [userId]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    const first = setTimeout(sync);
    const timer = setInterval(sync, RETRY_MS);
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [sync]);

  useEffect(() => {
    const timer = setTimeout(
      () => saveAccountPages(pathname, NAV_ITEMS.map((item) => item.href)),
      SAVE_DELAY_MS
    );
    const onHidden = () => {
      if (document.visibilityState === "hidden") saveLatestAccountPages(pathname);
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [pathname]);

  if (!savedAt && items.length === 0) return null;
  const failed = items.filter((item) => item.error).length;

  return (
    <div className="mb-5 space-y-2 text-sm">
      {savedAt && (
        <p className="flex items-center gap-2.5 rounded-xl bg-muted px-3.5 py-2.5 text-muted-foreground">
          <History className="h-4 w-4 shrink-0" aria-hidden="true" />
          Kamu melihat data terakhir, {timeFormat.format(savedAt)}.
        </p>
      )}
      {items.length > 0 && (
        <div
          role="status"
          className={cn(
            "flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-xl px-3.5 py-2",
            failed > 0 ? "bg-expense/10" : "bg-primary/10"
          )}
        >
          {failed > 0 ? (
            <TriangleAlert className="h-4 w-4 shrink-0 text-expense" aria-hidden="true" />
          ) : (
            <CloudUpload className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          )}
          <p className="min-w-0 flex-1">
            {failed > 0
              ? `${failed} catatan tidak bisa dikirim. Perlu kamu cek.`
              : `${items.length} catatan menunggu dikirim, belum dihitung di saldo.`}
          </p>
          {needsLogin && (
            <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/login" />}>
              Masuk lagi
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setListOpen(true)}>
            Lihat
          </Button>
        </div>
      )}
      {listOpen && (
        <OutboxDialog items={items} onSend={sync} onClose={() => setListOpen(false)} />
      )}
    </div>
  );
}
