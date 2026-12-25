import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Halaman tidak ditemukan" };

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <EmptyState
        icon={SearchX}
        title="Halamannya nggak ketemu"
        description="Mungkin alamatnya salah ketik, atau halamannya sudah dipindah."
        action={
          <Button nativeButton={false} render={<Link href="/" />}>
            Ke Beranda
          </Button>
        }
      />
    </main>
  );
}
