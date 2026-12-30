import type { Metadata } from "next";
import { OfflineView } from "./offline-view";

export const metadata: Metadata = {
  title: "Sedang offline",
  robots: { index: false },
};

// Ditampilkan service worker kalau halaman yang diminta belum tersimpan
export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <OfflineView />
    </main>
  );
}
