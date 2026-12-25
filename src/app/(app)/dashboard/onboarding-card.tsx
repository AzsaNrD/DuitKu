"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useTransactionForm } from "@/components/transaction-form-provider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DashboardViewData } from "@/lib/dashboard";
import { cn } from "@/lib/utils";

// Pengganti isi dashboard selama belum ada yang bisa diringkas
export function OnboardingCard({
  progress,
  base,
}: {
  progress: DashboardViewData["onboarding"];
  base: "" | "/guest";
}) {
  const openForm = useTransactionForm();
  const steps = [
    {
      done: progress.wallet,
      title: "Tambah dompet pertamamu",
      desc: "Cash, rekening bank, atau e-wallet, lengkap dengan saldonya sekarang.",
      action: (
        <Button nativeButton={false} render={<Link href={`${base}/wallets`} />}>
          Tambah Dompet
        </Button>
      ),
    },
    {
      done: progress.transaction,
      title: "Catat transaksi pertama",
      desc: "Jajan tadi pagi juga boleh. Cuma butuh beberapa detik.",
      action: <Button onClick={() => openForm()}>Catat Transaksi</Button>,
    },
    {
      done: progress.allocation,
      title: "Atur alokasi gaji",
      desc: "Bagi pemasukan ke kebutuhan, keinginan, dan tabungan. Boleh nanti.",
      action: (
        <Button nativeButton={false} render={<Link href={`${base}/allocation`} />}>
          Atur Alokasi
        </Button>
      ),
    },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Mulai dari sini, yuk</CardTitle>
        <CardDescription>
          Tiga langkah, habis itu ringkasan keuanganmu langsung muncul di sini.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="space-y-5">
          {steps.map(({ done, title, desc, action }, i) => (
            <li
              key={title}
              aria-current={i === current ? "step" : undefined}
              className="flex gap-3"
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                  done || i === current
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {done ? <Check className="h-4 w-4" aria-label="Selesai" /> : i + 1}
              </span>
              <div className="min-w-0 space-y-2.5 pt-1">
                <div className="space-y-0.5">
                  <p className={cn("font-medium", done && "text-muted-foreground line-through")}>
                    {title}
                  </p>
                  {!done && <p className="text-muted-foreground">{desc}</p>}
                </div>
                {i === current && action}
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
