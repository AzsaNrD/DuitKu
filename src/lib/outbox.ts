// Antrean catatan baru di mode akun.
//
// Tiap catatan ditulis dulu ke perangkat, baru dikirim, dan baru dihapus dari
// perangkat setelah server menjawab. Jadi koneksi putus, tab tertutup, atau
// server gagal di titik mana pun tidak menghilangkan catatan. Id-nya dibuat
// sekali di sini dan server mengabaikan id yang sudah ada, jadi mengirim ulang
// tidak membuat catatan dobel.
//
// Satu catatan = satu kunci localStorage, supaya dua tab tidak saling menimpa.
import { useSyncExternalStore } from "react";
import { createTransaction } from "@/actions/transactions";
import type { ActionResult } from "@/lib/action-toast";
import {
  OUTBOX_BATCH,
  type OutboxResult,
  type TransactionInput,
} from "@/lib/zod-schemas";

export type OutboxItem = {
  id: string;
  // pemilik catatan; akun lain di browser yang sama tidak melihat atau
  // mengirimnya
  userId: string;
  input: TransactionInput;
  // nama kategori atau dompet, untuk ditampilkan di daftar antrean
  label: string;
  createdAt: number;
  // true setelah kiriman pertama tidak berhasil. Sebelum itu catatannya
  // sedang disimpan seperti biasa dan tidak ditampilkan sebagai antrean.
  queued: boolean;
  sendingSince: number | null;
  attempts: number;
  // alasan server menolak; tidak dikirim lagi sampai pengguna memintanya
  error: string | null;
};

const PREFIX = "duitku-outbox";
const FIRST_TRY_MS = 15_000;
const BATCH_TIMEOUT_MS = 30_000;
// kiriman yang lebih lama dari ini dianggap terputus, mis. tabnya ditutup
const STALE_MS = 60_000;
const MAX_ATTEMPTS = 5;

let owner: string | null = null;
let items: OutboxItem[] = [];
const NONE: OutboxItem[] = [];
const listeners = new Set<() => void>();

const keyOf = (item: OutboxItem) => `${PREFIX}:${item.userId}:${item.id}`;

export const isSending = (item: OutboxItem) =>
  item.sendingSince !== null &&
  Math.abs(Date.now() - item.sendingSince) < STALE_MS;

function parse(raw: string | null): OutboxItem | null {
  try {
    return JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
}

function readAll(userId: string | null): OutboxItem[] {
  if (!userId) return NONE;
  let found: (OutboxItem | null)[];
  try {
    found = Object.keys(localStorage)
      .filter((key) => key.startsWith(`${PREFIX}:${userId}:`))
      .map((key) => parse(localStorage.getItem(key)));
  } catch {
    return NONE;
  }
  return found
    .filter((item) => item !== null)
    .sort((a, b) => a.createdAt - b.createdAt);
}

// Yang tampil di antrean dan boleh dikirim ulang
function read(userId: string | null): OutboxItem[] {
  return readAll(userId).filter((item) => item.queued || !isSending(item));
}

function refresh() {
  items = read(owner);
  listeners.forEach((notify) => notify());
}

function write(item: OutboxItem): boolean {
  try {
    localStorage.setItem(keyOf(item), JSON.stringify(item));
  } catch {
    return false;
  }
  refresh();
  return true;
}

function remove(item: OutboxItem) {
  try {
    localStorage.removeItem(keyOf(item));
  } catch {
    // tidak bisa ditulis berarti memang tidak pernah tersimpan
  }
  refresh();
}

export function setOutboxOwner(userId: string) {
  owner = userId;
  refresh();
}

function subscribe(callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key.startsWith(PREFIX)) refresh();
  };
  listeners.add(callback);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function useOutbox(): OutboxItem[] {
  return useSyncExternalStore(
    subscribe,
    () => items,
    () => NONE
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("Server terlalu lama menjawab")), ms);
    }),
  ]);
}

export async function submitTransaction(
  input: TransactionInput,
  label: string
): Promise<ActionResult> {
  if (!owner) return { error: "Halaman belum siap, coba lagi" };
  const item: OutboxItem = {
    id: crypto.randomUUID(),
    userId: owner,
    input,
    label,
    createdAt: Date.now(),
    queued: false,
    sendingSince: Date.now(),
    attempts: 0,
    error: null,
  };
  const waiting = { ...item, queued: true, sendingSince: null };

  if (!navigator.onLine) {
    return write(waiting)
      ? { success: true, queued: true }
      : { error: "Perangkat ini tidak bisa menyimpan catatan saat offline" };
  }

  const stored = write(item);
  try {
    const result = await withTimeout(
      createTransaction(item.id, input),
      FIRST_TRY_MS
    );
    if ("error" in result) {
      write({ ...waiting, error: result.error });
    } else {
      remove(item);
    }
    return result;
  } catch (error) {
    if (!stored) throw error;
    write(waiting);
    return { success: true, queued: true };
  }
}

export type FlushResult = { sent: number; needsLogin: boolean };

let flushing: Promise<FlushResult> | null = null;

// Mengirim semua yang menunggu. Panggilan bersamaan memakai pengiriman yang
// sama.
export function flushOutbox(): Promise<FlushResult> {
  flushing ??= sendAll().finally(() => {
    flushing = null;
  });
  return flushing;
}

async function sendAll(): Promise<FlushResult> {
  const sender = owner;
  const tried = new Set<string>();
  let sent = 0;

  while (sender && navigator.onLine) {
    // dibaca ulang tiap putaran: catatan bisa dihapus pengguna, atau sedang
    // dikirim tab lain, sementara kiriman sebelumnya berjalan
    const batch = read(sender)
      .filter((item) => !item.error && !isSending(item) && !tried.has(item.id))
      .slice(0, OUTBOX_BATCH);
    if (batch.length === 0) break;

    batch.forEach((item) => {
      tried.add(item.id);
      write({ ...item, queued: true, sendingSince: Date.now() });
    });
    const { status, results } = await post(sender, batch);
    for (const item of batch) {
      const result = results.find((r) => r.id === item.id);
      if (result?.status === "saved") {
        remove(item);
        sent++;
      } else {
        write(afterFailure(item, result));
      }
    }
    if (status !== 200) return { sent, needsLogin: status === 401 };
  }
  return { sent, needsLogin: false };
}

// status 0 = tidak ada jawaban dari server
async function post(
  userId: string,
  batch: OutboxItem[]
): Promise<{ status: number; results: OutboxResult[] }> {
  try {
    const response = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId,
        items: batch.map(({ id, input }) => ({ id, input })),
      }),
      signal: AbortSignal.timeout(BATCH_TIMEOUT_MS),
    });
    if (!response.ok) return { status: response.status, results: [] };
    return { status: 200, results: (await response.json()).results };
  } catch {
    return { status: 0, results: [] };
  }
}

// Tetap di antrean. Yang ditolak server, atau terus gagal disimpan, berhenti
// dikirim otomatis dan menunggu keputusan pengguna.
function afterFailure(item: OutboxItem, result?: OutboxResult): OutboxItem {
  const attempts = item.attempts + (result?.status === "retry" ? 1 : 0);
  let error: string | null = null;
  if (result?.status === "rejected") error = result.error;
  else if (attempts >= MAX_ATTEMPTS) error = "Server gagal menyimpannya";
  return { ...item, queued: true, sendingSince: null, attempts, error };
}

export function retryItem(item: OutboxItem) {
  write({ ...item, attempts: 0, error: null, sendingSince: null });
}

export function discardItem(item: OutboxItem) {
  remove(item);
}

export function discardAll() {
  readAll(owner).forEach(remove);
}

// termasuk yang kiriman pertamanya masih berjalan
export function countUnsent(): number {
  return readAll(owner).length;
}
