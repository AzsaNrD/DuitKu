"use client";

import { useCallback, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useForm, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { actionToast, type ActionResult } from "@/lib/action-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { AmountInput } from "@/components/amount-input";
import { CategoryPicker } from "@/components/category-picker";
import { QuickAmounts } from "@/components/quick-amounts";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { updateTransaction } from "@/actions/transactions";
import { transactionSchema, type TransactionInput } from "@/lib/zod-schemas";
import { formatIDR, todayString } from "@/lib/format";
import { usePreloadCelebration, type Celebration } from "@/lib/celebration/celebrate";
import { FEE_PRESETS } from "@/lib/fee";
import { submitTransaction } from "@/lib/outbox";
import { addDays } from "@/lib/period";
import type { TransactionFormData } from "@/db/queries";
import type { TransactionType } from "@/db/schema";

// override untuk mode tanpa akun (localStorage) — defaultnya action server
// asli, jadi halaman yang sudah ada (login) tidak perlu berubah sama sekali
export type TransactionFormGuestActions = {
  createTransaction: (input: TransactionInput) => Promise<ActionResult>;
  updateTransaction: (id: string, input: TransactionInput) => Promise<ActionResult>;
};

export type EditableTransaction = {
  id: string;
  // "adjustment" tidak pernah dibuka lewat form ini (lihat R-26: tombol edit
  // disembunyikan untuk baris penyesuaian di transactions-client.tsx)
  type: Exclude<TransactionType, "adjustment">;
  amount: string | number;
  walletId: string;
  categoryId: string | null;
  transferToWalletId: string | null;
  date: string;
  note: string | null;
  // biaya admin yang menempel di transaksi ini (0 = tidak ada)
  fee?: number;
};

// Isian awal untuk transaksi baru, mis. tombol Transfer di kartu dompet atau
// "Catat lagi" di rincian transaksi. Tanggalnya selalu mulai dari hari ini.
export type TransactionPreset = Partial<Omit<EditableTransaction, "id" | "date">>;

// Dompet terakhir yang dipakai mencatat jadi pilihan awal berikutnya. Hanya
// kenyamanan per perangkat, jadi cukup di localStorage.
const LAST_WALLET_KEY = "duitku-last-wallet";

function readLastWallet(): string | null {
  try {
    return localStorage.getItem(LAST_WALLET_KEY);
  } catch {
    return null;
  }
}

function rememberWallet(id: string) {
  try {
    localStorage.setItem(LAST_WALLET_KEY, id);
  } catch {
    // mode privat: pilihan awal kembali ke dompet pertama
  }
}

// Dirender hanya selama form terbuka (lihat TransactionFormProvider)
export function TransactionFormDialog({
  onClose,
  wallets,
  categories,
  editing,
  preset,
  guest,
}: TransactionFormData & {
  onClose: () => void;
  editing?: EditableTransaction;
  preset?: TransactionPreset;
  guest?: TransactionFormGuestActions;
}) {
  usePreloadCelebration();
  const today = todayString();
  const initial = editing ?? preset;
  const amountRef = useRef<HTMLInputElement | null>(null);
  const [defaultWalletId] = useState(() => {
    const last = readLastWallet();
    return wallets.find((w) => w.id === last)?.id ?? wallets[0]?.id ?? "";
  });
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TransactionInput>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      type: initial?.type ?? "expense",
      amount: initial?.amount ? Number(initial.amount) : undefined,
      walletId: initial?.walletId ?? defaultWalletId,
      categoryId: initial?.categoryId ?? undefined,
      transferToWalletId: initial?.transferToWalletId ?? undefined,
      date: editing?.date ?? today,
      note: initial?.note ?? "",
      fee: initial?.fee || undefined,
    },
  });

  // Biaya admin jarang dipakai di pengeluaran tunai, jadi disembunyikan
  // sampai dibutuhkan. Terbuka otomatis kalau sedang mengedit transaksi yang
  // punya biaya, atau saat memilih Transfer.
  const [feeOpen, setFeeOpen] = useState(
    !!initial?.fee || preset?.type === "transfer"
  );
  const type = useWatch({ control, name: "type" });
  const walletId = useWatch({ control, name: "walletId" });
  const amountText = useWatch({ control, name: "amount" });
  const feeText = useWatch({ control, name: "fee" });
  const date = useWatch({ control, name: "date" });

  // nominal diketik dengan titik ribuan ("2.500"), jadi dibersihkan dulu
  const toNumber = (v: unknown) => Number(String(v ?? "").replace(/\D/g, "")) || 0;
  const feeAmount = toNumber(feeText);
  const totalOut = toNumber(amountText) + feeAmount;
  const sourceWalletName = wallets.find((w) => w.id === walletId)?.name;

  const walletItems = wallets.map((w) => ({ value: w.id, label: w.name }));
  const transferTargetItems = wallets
    .filter((w) => w.id !== walletId)
    .map((w) => ({ value: w.id, label: w.name }));

  // ref react-hook-form digabung dengan ref fokus awal dialog
  const { ref: registerAmount, ...amountField } = register("amount");
  const amountFieldRef = useCallback(
    (el: HTMLInputElement | null) => {
      amountRef.current = el;
      registerAmount(el);
    },
    [registerAmount]
  );

  function celebrationFor(data: TransactionInput): Celebration {
    const walletName = (id?: string | null) =>
      wallets.find((w) => w.id === id)?.name;
    return {
      kind: data.type,
      amount: data.amount,
      detail:
        data.type === "transfer"
          ? `${walletName(data.walletId)} ke ${walletName(data.transferToWalletId)}`
          : categories.find((c) => c.id === data.categoryId)?.name,
    };
  }

  function onSubmit(data: TransactionInput) {
    // tutup dialog seketika; proses berjalan di latar dengan toast
    onClose();
    if (!editing && data.type !== "transfer") rememberWallet(data.walletId);
    const celebration = celebrationFor(data);
    const createFn = () =>
      guest
        ? guest.createTransaction(data)
        : submitTransaction(data, celebration.detail ?? "Tanpa kategori");
    const updateFn = guest?.updateTransaction ?? updateTransaction;
    actionToast(
      editing ? updateFn(editing.id, data) : createFn(),
      {
        loading: "Menyimpan transaksi...",
        success: editing ? "Transaksi diperbarui" : "Transaksi dicatat",
        celebration: editing ? undefined : celebration,
      }
    );
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent initialFocus={editing ? undefined : amountRef}>
        <DialogHeader>
          <DialogTitle>
            {editing
              ? "Edit Transaksi"
              : preset?.type === "transfer"
                ? "Transfer Antar Dompet"
                : "Catat Transaksi"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Catat uang masuk, keluar, atau transfer antar dompet.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="min-w-0 space-y-4">
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <Tabs
                value={field.value}
                onValueChange={(v) => {
                  field.onChange(v);
                  // reset pilihan yang tidak relevan dengan tipe baru
                  setValue("categoryId", undefined);
                  setValue("transferToWalletId", undefined);
                  // biaya admin tidak berlaku untuk pemasukan
                  if (v === "income") setValue("fee", undefined);
                  // transfer paling sering kena biaya
                  if (v === "transfer") setFeeOpen(true);
                }}
              >
                <TabsList className="w-full">
                  <TabsTrigger value="expense" className="flex-1">
                    Keluar
                  </TabsTrigger>
                  <TabsTrigger value="income" className="flex-1">
                    Masuk
                  </TabsTrigger>
                  <TabsTrigger value="transfer" className="flex-1">
                    Transfer
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            )}
          />

          <div className="space-y-2">
            <Label htmlFor="tx-amount">Jumlah (Rp)</Label>
            <AmountInput
              id="tx-amount"
              min={1}
              placeholder="cth: 25.000"
              {...amountField}
              ref={amountFieldRef}
            />
            <QuickAmounts targetId="tx-amount" />
            {errors.amount && (
              <p className="text-sm text-destructive">
                {errors.amount.message}
              </p>
            )}
          </div>

          {type !== "income" && !feeOpen && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-mt-2 justify-start text-muted-foreground"
              onClick={() => setFeeOpen(true)}
            >
              <Plus /> Biaya admin
            </Button>
          )}
          {type !== "income" && feeOpen && (
            <div className="space-y-2 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 duration-200">
              <div className="flex items-center justify-between">
                <Label htmlFor="tx-fee">Biaya admin (opsional)</Label>
                <button
                  type="button"
                  onClick={() => {
                    setValue("fee", undefined);
                    setFeeOpen(false);
                  }}
                  className="text-xs text-muted-foreground underline-offset-4 hover:underline max-sm:py-2"
                >
                  Sembunyikan
                </button>
              </div>
              <AmountInput
                id="tx-fee"
                min={0}
                placeholder="cth: 2.500"
                {...register("fee")}
              />
              <QuickAmounts targetId="tx-fee" presets={FEE_PRESETS} replace />
              {errors.fee && (
                <p className="text-sm text-destructive">{errors.fee.message}</p>
              )}
              {feeAmount > 0 && sourceWalletName && (
                <p className="text-xs text-muted-foreground">
                  Total keluar dari {sourceWalletName}:{" "}
                  <span className="money font-medium text-foreground">
                    {formatIDR(totalOut)}
                  </span>
                  . Biaya dicatat sebagai pengeluaran Biaya Admin.
                </p>
              )}
            </div>
          )}

          {type !== "transfer" && (
            <div className="space-y-2">
              <Label>Kategori</Label>
              <Controller
                control={control}
                name="categoryId"
                render={({ field }) => (
                  <CategoryPicker
                    key={type}
                    categories={categories.filter((c) => c.type === type)}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
              {errors.categoryId && (
                <p className="text-sm text-destructive">
                  {errors.categoryId.message}
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label>{type === "transfer" ? "Dari Dompet" : "Dompet"}</Label>
            <Controller
              control={control}
              name="walletId"
              render={({ field }) => (
                <Select
                  items={walletItems}
                  value={field.value || null}
                  onValueChange={(v) => field.onChange(v ?? "")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Pilih dompet" />
                  </SelectTrigger>
                  <SelectContent>
                    {walletItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.walletId && (
              <p className="text-sm text-destructive">
                {errors.walletId.message}
              </p>
            )}
          </div>

          {type === "transfer" && (
            <div className="space-y-2">
              <Label>Ke Dompet</Label>
              <Controller
                control={control}
                name="transferToWalletId"
                render={({ field }) => (
                  <Select
                    items={transferTargetItems}
                    value={field.value || null}
                    onValueChange={(v) => field.onChange(v ?? undefined)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Pilih dompet tujuan" />
                    </SelectTrigger>
                    <SelectContent>
                      {transferTargetItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.transferToWalletId && (
                <p className="text-sm text-destructive">
                  {errors.transferToWalletId.message}
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="tx-date">Tanggal</Label>
            <div className="flex gap-2">
              {[
                { label: "Hari ini", value: today },
                { label: "Kemarin", value: addDays(today, -1) },
              ].map((d) => (
                <Button
                  key={d.value}
                  type="button"
                  variant={date === d.value ? "secondary" : "outline"}
                  aria-pressed={date === d.value}
                  onClick={() => setValue("date", d.value)}
                >
                  {d.label}
                </Button>
              ))}
              <Input
                id="tx-date"
                type="date"
                className="flex-1 pointer-coarse:h-11"
                {...register("date")}
              />
            </div>
            {errors.date && (
              <p className="text-sm text-destructive">{errors.date.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="tx-note">Catatan (opsional)</Label>
            <Input
              id="tx-note"
              placeholder="cth: makan siang di warteg"
              {...register("note")}
            />
          </div>

          <DialogFooter className="flex-row *:flex-1 sm:*:flex-none">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
            >
              Batal
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
