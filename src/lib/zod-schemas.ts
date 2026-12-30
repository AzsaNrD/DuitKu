import { z } from "zod";
import { isValidPayday, isValidPeriodStart } from "@/lib/period";

// Nominal uang dari AmountInput mengandung titik ribuan ("500.000") —
// buang titiknya dulu sebelum di-coerce ke number.
const stripThousands = (v: unknown) =>
  typeof v === "string" ? v.replaceAll(".", "") : v;

// Cast ke ZodType<number, number> supaya tipe form tetap `number`
// (runtime tetap menerima string berformat, sama seperti z.coerce).
const amountPositive = (message: string) =>
  z.preprocess(
    stripThousands,
    z.coerce.number<number>().int("Harus bilangan bulat").positive(message)
  ) as unknown as z.ZodType<number, number>;

const amountNonNegative = z.preprocess(
  stripThousands,
  z.coerce
    .number<number>()
    .int("Harus bilangan bulat")
    .min(0, "Tidak boleh negatif")
) as unknown as z.ZodType<number, number>;

// Nominal opsional: kosong atau 0 berarti tidak ada
const amountOptional = z.preprocess(
  (v) => {
    const s = stripThousands(v);
    return s === "" || s === null ? undefined : s;
  },
  z.coerce
    .number<number>()
    .int("Harus bilangan bulat")
    .min(0, "Tidak boleh negatif")
    .optional()
) as unknown as z.ZodType<number | undefined, number | undefined>;

export const loginSchema = z.object({
  email: z.email("Email tidak valid"),
  password: z.string().min(1, "Password wajib diisi"),
});

export const registerSchema = z.object({
  name: z.string().min(2, "Nama minimal 2 karakter"),
  email: z.email("Email tidak valid"),
  password: z.string().min(8, "Password minimal 8 karakter"),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(50, "Nama maksimal 50 karakter"),
});

export const walletSchema = z.object({
  name: z.string().min(1, "Nama wajib diisi").max(50),
  type: z.enum(["cash", "bank", "ewallet"]),
  initialBalance: amountNonNegative,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid"),
});

export const categorySchema = z.object({
  name: z.string().min(1, "Nama wajib diisi").max(50),
  type: z.enum(["income", "expense"]),
  icon: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid"),
});

export const transactionSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]),
    amount: amountPositive("Jumlah harus lebih dari 0"),
    walletId: z.string().min(1, "Pilih dompet"),
    categoryId: z.string().optional(),
    transferToWalletId: z.string().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
    note: z.string().max(255).optional(),
    // biaya admin, hanya untuk pengeluaran dan transfer
    fee: amountOptional.optional(),
  })
  .refine((d) => d.type === "transfer" || !!d.categoryId, {
    message: "Pilih kategori",
    path: ["categoryId"],
  })
  .refine((d) => d.type !== "transfer" || !!d.transferToWalletId, {
    message: "Pilih dompet tujuan",
    path: ["transferToWalletId"],
  })
  .refine(
    (d) => d.type !== "transfer" || d.walletId !== d.transferToWalletId,
    {
      message: "Dompet asal dan tujuan tidak boleh sama",
      path: ["transferToWalletId"],
    }
  )
  .refine((d) => d.type !== "income" || !d.fee, {
    message: "Biaya admin hanya untuk pengeluaran dan transfer",
    path: ["fee"],
  });

// Kiriman antrean offline. Isi tiap catatan diperiksa satu per satu dengan
// transactionSchema, supaya satu yang rusak tidak menolak semuanya.
export const OUTBOX_BATCH = 20;

export const outboxRequestSchema = z.object({
  userId: z.string().min(1),
  items: z
    .array(z.object({ id: z.uuid(), input: z.unknown() }))
    .min(1)
    .max(OUTBOX_BATCH),
});

export type OutboxResult =
  | { id: string; status: "saved" | "retry" }
  | { id: string; status: "rejected"; error: string };

const SPLIT_MAX_MEMBERS = 20;

const splitMemberFields = {
  name: z
    .string()
    .trim()
    .min(1, "Nama wajib diisi")
    .max(40, "Nama maksimal 40 karakter"),
  // kosong = belum ditentukan
  amount: amountOptional.optional(),
};

export const splitMemberSchema = z.object(splitMemberFields);

const splitBaseFields = {
  title: z
    .string()
    .trim()
    .min(1, "Judul wajib diisi")
    .max(60, "Judul maksimal 60 karakter"),
  total: amountPositive("Total harus lebih dari 0"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
  note: z.string().max(255).optional(),
};

export const splitUpdateSchema = z.object(splitBaseFields);

export const splitSchema = z
  .object({
    ...splitBaseFields,
    // apakah kamu sendiri ikut membagi, dan berapa bagianmu (opsional)
    includeSelf: z.boolean(),
    selfAmount: amountOptional.optional(),
    members: z
      .array(z.object(splitMemberFields))
      .min(1, "Tambahkan minimal satu orang")
      .max(SPLIT_MAX_MEMBERS, `Maksimal ${SPLIT_MAX_MEMBERS} orang`),
    // catat juga sebagai pengeluaran dari dompet
    recordExpense: z.boolean(),
    walletId: z.string().optional(),
    categoryId: z.string().optional(),
  })
  .refine((d) => !d.recordExpense || !!d.walletId, {
    message: "Pilih dompet yang membayar",
    path: ["walletId"],
  })
  .refine((d) => !d.recordExpense || !!d.categoryId, {
    message: "Pilih kategori",
    path: ["categoryId"],
  })
  .refine(
    (d) => {
      const assigned =
        (d.includeSelf ? (d.selfAmount ?? 0) : 0) +
        d.members.reduce((s, m) => s + (m.amount ?? 0), 0);
      return assigned <= d.total;
    },
    { message: "Jumlah yang ditentukan melebihi total", path: ["total"] }
  );

export const splitPaymentSchema = z.object({
  memberId: z.string().min(1),
  amount: amountPositive("Jumlah harus lebih dari 0"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
  // kosong = tidak dicatat ke dompet
  walletId: z.string().optional(),
});

export const recurringSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]),
    amount: amountPositive("Jumlah harus lebih dari 0"),
    walletId: z.string().min(1, "Pilih dompet"),
    categoryId: z.string().optional(),
    transferToWalletId: z.string().optional(),
    frequency: z.enum(["daily", "weekly", "monthly"]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
    note: z.string().max(255).optional(),
  })
  .refine((d) => d.type === "transfer" || !!d.categoryId, {
    message: "Pilih kategori",
    path: ["categoryId"],
  })
  .refine((d) => d.type !== "transfer" || !!d.transferToWalletId, {
    message: "Pilih dompet tujuan",
    path: ["transferToWalletId"],
  })
  .refine(
    (d) => d.type !== "transfer" || d.walletId !== d.transferToWalletId,
    {
      message: "Dompet asal dan tujuan tidak boleh sama",
      path: ["transferToWalletId"],
    }
  );

export const adjustBalanceSchema = z.object({
  actualBalance: amountNonNegative,
  note: z
    .string()
    .min(3, "Alasan minimal 3 karakter")
    .max(255, "Alasan maksimal 255 karakter"),
});

// batas pengeluaran per kategori, berlaku tiap bulan (bagian dari Alokasi)
export const categoryLimitSchema = z.object({
  categoryId: z.string().min(1, "Pilih kategori"),
  amount: amountPositive("Batas harus lebih dari 0"),
});

// jatah jajan: batas per bulan + kategori pengeluaran yang dihitung jajan
export const snackPlanSchema = z.object({
  monthlyLimit: amountPositive("Batas jajan harus lebih dari 0"),
  categoryIds: z
    .array(z.string().min(1))
    .min(1, "Pilih minimal satu kategori")
    .max(100),
});

export type SnackPlanInput = z.infer<typeof snackPlanSchema>;

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type WalletInput = z.infer<typeof walletSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type TransactionInput = z.infer<typeof transactionSchema>;
export type SplitInput = z.infer<typeof splitSchema>;
export type SplitUpdateInput = z.infer<typeof splitUpdateSchema>;
export type SplitMemberInputValues = z.infer<typeof splitMemberSchema>;
export type SplitPaymentInput = z.infer<typeof splitPaymentSchema>;
export const goalSchema = z.object({
  name: z.string().min(1, "Nama wajib diisi").max(60),
  targetAmount: amountPositive("Target harus lebih dari 0"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid"),
  targetDate: z
    .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")])
    .optional(),
  // "" = progres dicatat manual; id dompet = progres ikut saldo dompet itu
  walletId: z.string().optional(),
});

export const goalSavingSchema = z.object({
  amount: amountPositive("Jumlah harus lebih dari 0"),
});

export const allocationBucketSchema = z.object({
  // kosong = pos baru
  id: z.string().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Nama pos wajib diisi")
    .max(40, "Nama pos maksimal 40 karakter"),
  percent: z.coerce
    .number<number>()
    .int("Persen harus bilangan bulat")
    .min(1, "Persen minimal 1")
    .max(100, "Persen maksimal 100"),
  kind: z.enum(["expense", "savings"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid"),
});

export const allocationBucketsSchema = z
  .object({
    buckets: z
      .array(allocationBucketSchema)
      .min(1, "Minimal satu pos")
      .max(8, "Maksimal 8 pos"),
  })
  .refine((d) => d.buckets.reduce((s, b) => s + b.percent, 0) === 100, {
    message: "Total persen semua pos harus 100%",
    path: ["buckets"],
  });

export const allocationOverrideSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, "Bulan tidak valid"),
  amount: amountNonNegative,
});

export type AdjustBalanceInput = z.infer<typeof adjustBalanceSchema>;
export type AllocationBucketInput = z.infer<typeof allocationBucketSchema>;
export type AllocationBucketsInput = z.infer<typeof allocationBucketsSchema>;
export type AllocationOverrideInput = z.infer<typeof allocationOverrideSchema>;
// ---------- Cadangan & migrasi data mode tanpa akun ----------
//
// Satu skema untuk dua jalur: file cadangan JSON (dibaca di browser) dan
// aksi server importGuestData (data dari klien yang bisa saja sudah
// diutak-atik). Bentuknya meniru GuestData di guest-store.ts: satu array per
// tabel. Cadangan lama hanya punya wallets/categories/transactions, jadi
// semua array lain opsional dan jatuh ke kosong.
//
// Bidang tak dikenal (mis. userId bawaan baris tamu) dibuang diam-diam oleh
// zod; id ganda dalam satu array dibuang (yang pertama dipakai) karena id
// jadi primary key saat dimigrasi. Referensi menggantung antar-tabel TIDAK
// dicek di sini: pembersihannya beda tiap jalur (cadangan: pruneGuestData
// di guest-store, migrasi: ditolak oleh importGuestData).

// batas jumlah baris per array, supaya file raksasa ditolak sebelum
// menyentuh localStorage atau database
export const GUEST_IMPORT_LIMITS = {
  wallets: 100,
  categories: 500,
  transactions: 50_000,
  recurringRules: 500,
  goals: 300,
  splits: 3_000,
  splitMembers: 20_000,
  splitPayments: 20_000,
  allocationBuckets: 8,
  allocationCategoryLinks: 500,
  allocationWalletLinks: 100,
  allocationIncomeCategories: 500,
  categoryLimits: 500,
  allocationIncomeOverrides: 1_200,
  paydayOverrides: 1_200,
  snackCategories: 500,
} as const;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

// tanggal kalender sungguhan ("2026-02-30" ditolak Postgres, jadi tolak di sini)
function isRealDate(value: string): boolean {
  if (!DATE_ONLY.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  if (y < 1900 || y > 2200) return false;
  const real = new Date(Date.UTC(y, m - 1, d));
  return (
    real.getUTCFullYear() === y &&
    real.getUTCMonth() === m - 1 &&
    real.getUTCDate() === d
  );
}

const importDate = z.string().refine(isRealDate, "Tanggal tidak valid");
const importDateOrNull = importDate.nullish().transform((v) => v ?? null);

const importMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Bulan tidak valid");

// Kolom numeric(14,0): maksimal 14 digit. Terima string angka atau number
// bulat (JSON dari versi lain), keluaran selalu string tanpa nol di depan.
function importNumeric(re: RegExp, nonZero: boolean) {
  return z.union([z.string(), z.number()]).transform((v, ctx) => {
    const s = String(v);
    if (!re.test(s) || (nonZero && BigInt(s) === BigInt(0))) {
      ctx.addIssue({ code: "custom", message: "Nominal tidak valid" });
      return z.NEVER;
    }
    return String(BigInt(s));
  });
}
const importAmount = importNumeric(/^\d{1,14}$/, false);
const importAmountPositive = importNumeric(/^\d{1,14}$/, true);
const importAmountSigned = importNumeric(/^-?\d{1,14}$/, false);

const importUuidOrNull = z
  .uuid()
  .nullish()
  .transform((v) => v ?? null);

const importNote = z
  .string()
  .max(255)
  .nullish()
  .transform((v) => v ?? null);

// createdAt: string ISO yang bisa dibaca; selain itu dianggap tidak ada
// (pemakai mengisi dengan waktu sekarang)
const importCreatedAt = z.unknown().optional().transform((v) => {
  if (typeof v !== "string") return undefined;
  const t = Date.parse(v);
  if (Number.isNaN(t)) return undefined;
  const year = new Date(t).getUTCFullYear();
  return year >= 1970 && year <= 2200 ? new Date(t).toISOString() : undefined;
});

const importColor = z.string().regex(HEX_COLOR);

// id ganda dalam satu array: yang pertama dipakai
function uniqueBy<T>(rows: T[], key: (row: T) => string): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const k = key(row);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const importWallet = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(50),
  type: z.enum(["cash", "bank", "ewallet"]),
  initialBalance: importAmount,
  color: importColor,
  createdAt: importCreatedAt,
});

const importCategory = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(50),
  type: z.enum(["income", "expense"]),
  icon: z.string().regex(/^[\w-]{1,40}$/),
  color: importColor,
  isDefault: z.boolean(),
  createdAt: importCreatedAt,
});

const importTransaction = z
  .object({
    id: z.uuid(),
    walletId: z.uuid(),
    categoryId: importUuidOrNull,
    type: z.enum(["income", "expense", "transfer", "adjustment"]),
    // hanya penyesuaian saldo yang boleh bertanda minus
    amount: importAmountSigned,
    date: importDate,
    note: importNote,
    transferToWalletId: importUuidOrNull,
    // cadangan lama tidak punya kolom ini
    feeForId: importUuidOrNull,
    createdAt: importCreatedAt,
  })
  .superRefine((t, ctx) => {
    const fail = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (t.type !== "adjustment" && t.amount.startsWith("-")) {
      fail("Jumlah tidak boleh negatif");
    }
    if (t.type === "transfer") {
      if (!t.transferToWalletId || t.transferToWalletId === t.walletId) {
        fail("Dompet tujuan transfer tidak valid");
      }
    } else if (t.transferToWalletId) {
      fail("Hanya transfer yang punya dompet tujuan");
    }
    if (t.feeForId === t.id) fail("Biaya admin tidak boleh menunjuk dirinya");
  });

const importRecurring = z
  .object({
    id: z.uuid(),
    walletId: z.uuid(),
    categoryId: importUuidOrNull,
    type: z.enum(["income", "expense", "transfer"]),
    amount: importAmountPositive,
    note: importNote,
    transferToWalletId: importUuidOrNull,
    frequency: z.enum(["daily", "weekly", "monthly"]),
    startDate: importDate,
    nextRun: importDate,
    active: z.boolean(),
    createdAt: importCreatedAt,
  })
  .superRefine((r, ctx) => {
    if (r.type === "transfer") {
      if (!r.transferToWalletId || r.transferToWalletId === r.walletId) {
        ctx.addIssue({ code: "custom", message: "Dompet tujuan tidak valid" });
      }
    } else if (r.transferToWalletId) {
      ctx.addIssue({ code: "custom", message: "Hanya transfer yang punya tujuan" });
    }
  });

const importGoal = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(60),
  targetAmount: importAmountPositive,
  savedAmount: importAmount,
  walletId: importUuidOrNull,
  color: importColor,
  targetDate: importDateOrNull,
  createdAt: importCreatedAt,
});

const importSplit = z.object({
  id: z.uuid(),
  title: z.string().min(1).max(60),
  total: importAmountPositive,
  date: importDate,
  note: importNote,
  walletId: importUuidOrNull,
  transactionId: importUuidOrNull,
  createdAt: importCreatedAt,
});

const importSplitMember = z.object({
  id: z.uuid(),
  splitId: z.uuid(),
  name: z.string().min(1).max(40),
  isSelf: z.boolean(),
  // kosong = belum ditentukan
  amount: importAmount.nullish().transform((v) => v ?? null),
  sortOrder: z.number().int().min(0).max(1000),
  createdAt: importCreatedAt,
});

const importSplitPayment = z.object({
  id: z.uuid(),
  memberId: z.uuid(),
  amount: importAmountPositive,
  date: importDate,
  transactionId: importUuidOrNull,
  createdAt: importCreatedAt,
});

const importBucket = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(40),
  percent: z.number().int().min(1).max(100),
  kind: z.enum(["expense", "savings"]),
  color: importColor,
  sortOrder: z.number().int().min(0).max(100),
  createdAt: importCreatedAt,
});

const importCategoryLink = z.object({
  categoryId: z.uuid(),
  bucketId: z.uuid(),
});

const importWalletLink = z.object({
  walletId: z.uuid(),
  bucketId: z.uuid(),
});

const importIncomeCategory = z.object({ categoryId: z.uuid() });

const importCategoryLimit = z.object({
  categoryId: z.uuid(),
  amount: importAmountPositive,
});

const importIncomeOverride = z.object({
  id: z.uuid(),
  month: importMonth,
  amount: importAmount,
  createdAt: importCreatedAt,
});

// Pengaturan itu lunak: nilai yang rusak dibuang ke default (tanggal gajian
// 1, tanpa tanggal mulai khusus) alih-alih menolak seluruh file.
const importSettings = z
  .object({
    paydayDay: z.unknown(),
    paydayOverrides: z.unknown(),
  })
  .partial()
  .nullish()
  .transform((raw) => {
    const day = raw?.paydayDay;
    const paydayDay =
      typeof day === "number" && isValidPayday(day) ? day : 1;
    const overrides: Record<string, string> = {};
    const source = raw?.paydayOverrides;
    if (source && typeof source === "object" && !Array.isArray(source)) {
      for (const [month, start] of Object.entries(source)) {
        if (
          Object.keys(overrides).length < GUEST_IMPORT_LIMITS.paydayOverrides &&
          typeof start === "string" &&
          isValidPeriodStart(month, start) &&
          isRealDate(start)
        ) {
          overrides[month] = start;
        }
      }
    }
    return { paydayDay, paydayOverrides: overrides };
  });

const importSnack = z
  .object({
    monthlyLimit: importAmountPositive.transform(Number),
    categoryIds: z.array(z.uuid()).max(GUEST_IMPORT_LIMITS.snackCategories),
  })
  .nullish()
  .transform((v) =>
    v ? { ...v, categoryIds: [...new Set(v.categoryIds)] } : null
  );

function rows<T extends z.ZodType>(
  row: T,
  max: number,
  key: (r: z.output<T>) => string
) {
  return z
    .array(row)
    .max(max)
    .default([])
    .transform((list) => uniqueBy(list, key));
}

// Bentuk data yang dikirim dari localStorage (mode tanpa akun) atau dibaca
// dari file cadangan. wallets/categories/transactions wajib ada (ciri file
// cadangan DuitKu, sekaligus menolak "{}"); sisanya opsional.
export const guestImportSchema = z.object({
  wallets: z
    .array(importWallet)
    .max(GUEST_IMPORT_LIMITS.wallets)
    .transform((l) => uniqueBy(l, (r) => r.id)),
  categories: z
    .array(importCategory)
    .max(GUEST_IMPORT_LIMITS.categories)
    .transform((l) => uniqueBy(l, (r) => r.id)),
  transactions: z
    .array(importTransaction)
    .max(GUEST_IMPORT_LIMITS.transactions)
    .transform((l) => uniqueBy(l, (r) => r.id)),
  recurringRules: rows(importRecurring, GUEST_IMPORT_LIMITS.recurringRules, (r) => r.id),
  goals: rows(importGoal, GUEST_IMPORT_LIMITS.goals, (r) => r.id),
  splits: rows(importSplit, GUEST_IMPORT_LIMITS.splits, (r) => r.id),
  splitMembers: rows(importSplitMember, GUEST_IMPORT_LIMITS.splitMembers, (r) => r.id),
  splitPayments: rows(importSplitPayment, GUEST_IMPORT_LIMITS.splitPayments, (r) => r.id),
  allocationBuckets: rows(importBucket, GUEST_IMPORT_LIMITS.allocationBuckets, (r) => r.id),
  // PK = categoryId / walletId: satu kategori atau dompet hanya di satu pos
  allocationCategoryLinks: rows(
    importCategoryLink,
    GUEST_IMPORT_LIMITS.allocationCategoryLinks,
    (r) => r.categoryId
  ),
  allocationWalletLinks: rows(
    importWalletLink,
    GUEST_IMPORT_LIMITS.allocationWalletLinks,
    (r) => r.walletId
  ),
  allocationIncomeCategories: rows(
    importIncomeCategory,
    GUEST_IMPORT_LIMITS.allocationIncomeCategories,
    (r) => r.categoryId
  ),
  categoryLimits: rows(
    importCategoryLimit,
    GUEST_IMPORT_LIMITS.categoryLimits,
    (r) => r.categoryId
  ),
  // unik per bulan (indeks unik user+bulan di DB)
  allocationIncomeOverrides: rows(
    importIncomeOverride,
    GUEST_IMPORT_LIMITS.allocationIncomeOverrides,
    (r) => r.month
  ),
  settings: importSettings,
  snack: importSnack,
});

// Input = apa yang boleh dikirim (angka boleh string atau number, createdAt
// bebas); Data = hasil setelah dibersihkan.
export type GuestImportInput = z.input<typeof guestImportSchema>;
export type GuestImportData = z.output<typeof guestImportSchema>;

export type CategoryLimitInput = z.infer<typeof categoryLimitSchema>;
export type RecurringInput = z.infer<typeof recurringSchema>;
export type GoalInput = z.infer<typeof goalSchema>;
export type GoalSavingInput = z.infer<typeof goalSavingSchema>;

// Isi transaksi yang baru dihapus, dikirim balik ke server untuk "Urungkan".
// splitLinks dan payments memulihkan sambungan ke Talangan yang ikut putus
// saat transaksinya dihapus.
export const deletedTransactionsSchema = z.object({
  transactions: z
    .array(
      z.object({
        id: z.uuid(),
        walletId: z.uuid(),
        categoryId: z.uuid().nullable(),
        type: z.enum(["income", "expense", "transfer", "adjustment"]),
        amount: z.string().regex(/^-?\d+$/),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        note: z.string().nullable(),
        transferToWalletId: z.uuid().nullable(),
        feeForId: z.uuid().nullable(),
        createdAt: z.string(),
      })
    )
    .min(1)
    .max(10),
  splitLinks: z
    .array(z.object({ splitId: z.uuid(), transactionId: z.uuid() }))
    .max(10),
  payments: z
    .array(
      z.object({
        id: z.uuid(),
        memberId: z.uuid(),
        amount: z.string().regex(/^\d+$/),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        transactionId: z.uuid(),
      })
    )
    .max(10),
});

export type DeletedTransactions = z.infer<typeof deletedTransactionsSchema>;
