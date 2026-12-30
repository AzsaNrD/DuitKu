// Penghubung halaman dengan service worker (public/sw.js). Tanpa service
// worker (mode dev, browser lama) semuanya diam saja dan aplikasi berjalan
// seperti biasa.

const ACCOUNT_CACHE = "duitku-account-v1";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// yang paling sering dicari saat offline
const KEY_PAGES = ["/dashboard", "/transactions", "/wallets"];

const supported = () =>
  typeof navigator !== "undefined" && "serviceWorker" in navigator;

export function registerServiceWorker() {
  if (!supported()) return;
  if (process.env.NODE_ENV === "production") {
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .catch(() => {});
    return;
  }
  // Nama berkas di mode dev tetap sama walau isinya berubah, jadi sisa
  // service worker dari build produksi di alamat yang sama harus dilepas.
  navigator.serviceWorker
    .getRegistrations()
    .then((all) => all.forEach((r) => r.unregister()));
}

async function send(message: object, transfer: Transferable[] = []) {
  if (!supported()) return;
  const registration = await navigator.serviceWorker.ready;
  registration.active?.postMessage(message, transfer);
}

function savePages(pages: string[], maxAge: number) {
  if (navigator.onLine) void send({ type: "save-pages", pages, maxAge });
}

export function saveGuestPages(pages: string[]) {
  savePages(pages, HOUR);
}

// Data berubah: salinan halaman yang ada sudah tertinggal
let changed = false;
export function markAccountChanged() {
  changed = true;
}

export function saveAccountPages(current: string, all: string[]) {
  savePages([current], 5 * MINUTE);
  savePages(all, DAY);
}

// Dipanggil saat aplikasi ditinggalkan, supaya salinannya memuat perubahan
// terakhir
export function saveLatestAccountPages(current: string) {
  if (changed) savePages([...new Set([current, ...KEY_PAGES])], 0);
  changed = false;
}

export function setAccountOwner(userId: string) {
  void send({ type: "set-owner", userId });
}

export async function clearAccountPages() {
  if (!supported() || !("caches" in window)) return;
  await caches.delete(ACCOUNT_CACHE);
  // service worker juga harus tahu, supaya halaman yang sedang diambilnya
  // tidak disimpan lagi sesudah ini
  if (!navigator.serviceWorker.controller) return;
  await new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => resolve();
    setTimeout(resolve, 2000);
    void send({ type: "clear-account" }, [port2]);
  });
}

// Kapan salinan ini disimpan (ms), atau null kalau halamannya datang langsung
// dari server
export function savedCopyTime(): number | null {
  return Number(document.documentElement.dataset.savedAt) || null;
}
