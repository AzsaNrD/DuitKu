"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

// Isi error.tsx di root, (app), dan guest. Detail teknisnya hanya ke console.
export function ErrorState({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <EmptyState
        icon={TriangleAlert}
        title="Waduh, halamannya gagal dimuat"
        description="Datamu tetap aman. Coba muat lagi, biasanya cuma gangguan sebentar."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => unstable_retry()}>Coba Lagi</Button>
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/" />}
            >
              Ke Beranda
            </Button>
          </div>
        }
      />
    </div>
  );
}
