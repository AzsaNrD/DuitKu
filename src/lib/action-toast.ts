import { toast } from "sonner";
import { celebrate, type Celebration } from "@/lib/celebration/celebrate";
import { markAccountChanged } from "@/lib/offline";
import { streakLabel } from "@/lib/streak";

// Bentuk hasil yang seragam dipakai server action maupun fungsi guest-store
// (mode tanpa akun), supaya keduanya bisa dipakai bergantian oleh komponen
// yang sama lewat actionToast.
// `streak` hanya terisi kalau catatan baru menambah hitungan minggu beruntun.
// `queued` berarti belum sampai ke server, baru tersimpan di perangkat.
export type ActionResult =
  | { error?: string }
  | { success: boolean; streak?: number; queued?: boolean };

// Jalankan server action di latar dengan toast loading → sukses/gagal.
// Dipanggil SETELAH dialog ditutup supaya UI terasa instan;
// kalau server menolak, user tetap diberi tahu lewat toast error.
// Dengan `celebration`, suksesnya dirayakan dengan animasi sebagai pengganti toast.
export function actionToast(
  promise: Promise<ActionResult>,
  messages: { loading: string; success: string; celebration?: Celebration }
) {
  const id = toast.loading(messages.loading);
  promise
    .then((res) => {
      if (res && "error" in res && res.error) throw new Error(res.error);
      if ("queued" in res && res.queued) {
        toast.success("Disimpan di perangkat ini", {
          id,
          description: "Dikirim otomatis begitu tersambung lagi.",
        });
        return;
      }
      markAccountChanged();
      const streak = "streak" in res ? res.streak : undefined;
      if (messages.celebration && celebrate({ ...messages.celebration, streak })) {
        // Sonner memunculkan toast lewat timer. Mode tanpa akun selesai
        // seketika, dan toast yang ditutup sebelum muncul akan tertinggal.
        setTimeout(() => toast.dismiss(id));
      } else {
        toast.success(messages.success, {
          id,
          description: streak && streakLabel(streak),
        });
      }
    })
    .catch((e: Error) => showError(e, id));
}

function showError(e: Error, id: string | number) {
  // server action yang gagal karena jaringan melempar TypeError
  const message =
    e instanceof TypeError || !navigator.onLine
      ? "Butuh internet untuk ini. Coba lagi setelah tersambung."
      : e.message || "Terjadi kesalahan, coba lagi";
  toast.error(message, { id });
}

// Hapus dengan tombol "Urungkan": hasil hapus membawa snapshot isi yang
// dihapus, dan toast sukses menawarkan memulihkannya selama beberapa detik.
// Tidak ada dialog konfirmasi, jadi salah tekan cukup diurungkan.
export function undoableToast<S>(
  promise: Promise<ActionResult & { snapshot?: S }>,
  restore: (snapshot: S) => Promise<ActionResult>,
  messages: { loading: string; success: string; restored: string }
) {
  const id = toast.loading(messages.loading);
  promise
    .then((res) => {
      if (res && "error" in res && res.error) throw new Error(res.error);
      markAccountChanged();
      const snapshot = res.snapshot;
      toast.success(messages.success, {
        id,
        duration: 8000,
        action: snapshot
          ? {
              label: "Urungkan",
              onClick: () =>
                actionToast(restore(snapshot), {
                  loading: "Memulihkan...",
                  success: messages.restored,
                }),
            }
          : undefined,
      });
    })
    .catch((e: Error) => showError(e, id));
}
