"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { processDueGuestRecurring } from "@/lib/guest/recurring";

// Di mode akun jadwal berulang yang jatuh tempo dibuat ketika dashboard atau
// halaman transaksi dibuka (loadWithDueRecurring). Mode tanpa akun tidak punya
// server, jadi pemrosesan yang sama dijalankan di sini setiap pindah ke dua
// halaman itu. Aman dipanggil berulang: nextRun dimajukan setelah transaksi
// dibuat, jadi pemanggilan kedua tidak membuat apa-apa.
const PROCESS_ON = ["/guest/dashboard", "/guest/transactions"];

export function GuestRecurringRunner() {
  const pathname = usePathname();

  useEffect(() => {
    if (PROCESS_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      processDueGuestRecurring();
    }
  }, [pathname]);

  return null;
}
