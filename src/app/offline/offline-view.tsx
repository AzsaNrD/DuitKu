"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

const HOMES = [
  { href: "/dashboard", label: "Buka Dashboard" },
  { href: "/guest/dashboard", label: "Buka mode tanpa akun" },
];

// alamat yang tadi diminta; hanya alamat di situs ini yang diterima
function requestedPath() {
  const from = new URLSearchParams(window.location.search).get("from") ?? "/";
  const url = new URL(from, window.location.origin);
  return url.origin === window.location.origin ? url.pathname + url.search : "/";
}

export function OfflineView() {
  const [homes, setHomes] = useState<typeof HOMES>([]);

  useEffect(() => {
    if (!("caches" in window)) return;
    Promise.all(HOMES.map((home) => caches.match(home.href))).then((found) =>
      setHomes(HOMES.filter((_, i) => found[i]))
    );
  }, []);

  // Tautan biasa, bukan <Link>: tanpa internet halamannya harus lewat service
  // worker
  return (
    <EmptyState
      icon={WifiOff}
      title="Halaman ini butuh internet"
      description="Halamannya belum pernah tersimpan di perangkat ini. Coba lagi setelah tersambung."
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => window.location.replace(requestedPath())}>
            Coba lagi
          </Button>
          {homes.map(({ href, label }) => (
            <Button
              key={href}
              variant="outline"
              nativeButton={false}
              render={<a href={href} />}
            >
              {label}
            </Button>
          ))}
        </div>
      }
    />
  );
}
