"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Check, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useHasGuestData } from "@/lib/guest-store";
import { WHATS_NEW } from "@/lib/whats-new";

const STORAGE_KEY = "duitku-whats-new-seen";

// id rilis yang terakhir ditutup disimpan di localStorage. Dibaca lewat
// useSyncExternalStore (bukan useEffect + setState) supaya render pertama di
// server dan saat hidrasi sama, lalu popup baru muncul setelah hidrasi.
const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getSeen(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    // localStorage tidak bisa dibaca (mode privat): anggap sudah dilihat,
    // daripada popup muncul di setiap halaman
    return WHATS_NEW.id;
  }
}

function markSeen() {
  try {
    localStorage.setItem(STORAGE_KEY, WHATS_NEW.id);
  } catch {
    // gagal menyimpan: state lokal di komponen yang menutup popup
  }
  listeners.forEach((notify) => notify());
}

// Jeda sebelum popup boleh terbuka. Dialog memberi atribut inert/aria-hidden ke
// konten halaman; kalau itu terjadi sebelum bagian halaman yang dibungkus
// Suspense (mis. Laporan tamu) selesai hidrasi, React melaporkan ketidakcocokan
// hidrasi. Jeda ini juga membuat popup muncul setelah halaman tampil utuh.
const OPEN_DELAY_MS = 900;

// deferToMigration: di mode akun, dialog pemindahan data tamu punya
// prioritas. Popup ini menunggu sampai dialog itu selesai supaya tidak ada
// dua dialog bertumpuk. Di mode tanpa akun data tamu selalu ada, jadi di sana
// nilainya false.
export function WhatsNewDialog({
  deferToMigration = false,
}: {
  deferToMigration?: boolean;
}) {
  const seen = useSyncExternalStore(subscribe, getSeen, () => WHATS_NEW.id);
  const migrationPending = useHasGuestData();
  const [closed, setClosed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), OPEN_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const open =
    ready &&
    !closed &&
    seen !== WHATS_NEW.id &&
    !(deferToMigration && migrationPending);

  function close() {
    setClosed(true);
    markSeen();
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <DialogTitle>{WHATS_NEW.title}</DialogTitle>
          <DialogDescription>
            Beberapa hal yang baru kami rapikan buat kamu.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-3">
          {WHATS_NEW.items.map((item) => (
            <li key={item.title} className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="h-3 w-3" />
              </span>
              <span className="min-w-0 text-sm">
                <span className="block font-medium">{item.title}</span>
                <span className="block text-muted-foreground">{item.desc}</span>
              </span>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button onClick={close}>Oke, paham!</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
