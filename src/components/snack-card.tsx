import Link from "next/link";
import { Ban, CircleCheck, Cookie, TriangleAlert } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";
import {
  SnackSettingsButton,
  type SnackCategoryOption,
  type SnackGuestActions,
} from "@/components/snack-settings";
import { computeDailyAllowance, type SnackStatus } from "@/lib/snack";
import type { SnackAllocationLink } from "@/lib/snack-allocation";
import { formatIDR } from "@/lib/format";
import { periodNoun, type PaydayPlan } from "@/lib/period";
import { cn } from "@/lib/utils";

type Overview = {
  plan: { limit: number; categoryIds: string[] };
  spentMonth: number;
  spentToday: number;
  // akhir periode berjalan dan namanya; periode = bulan kalender atau
  // rentang gajian, tergantung pengaturan tanggal gajian
  periodEnd: string;
  periodLabel: string;
  periodNoun: "bulan" | "periode";
} | null;

// Setiap status punya ikon dan kata sendiri, jadi artinya tidak bergantung
// pada warna. Warna isi progress dipilih >= 3:1 terhadap trek-nya.
const STATUS_STYLE: Record<
  SnackStatus,
  { label: string; Icon: typeof CircleCheck; chip: string }
> = {
  aman: {
    label: "Aman",
    Icon: CircleCheck,
    chip: "bg-income/10 text-income",
  },
  "hati-hati": {
    label: "Hampir habis",
    Icon: TriangleAlert,
    chip: "bg-warning/10 text-warning",
  },
  lewat: {
    label: "Lewat jatah",
    Icon: TriangleAlert,
    chip: "bg-expense/10 text-expense",
  },
  habis: {
    label: "Batas habis",
    Icon: Ban,
    chip: "bg-expense/10 text-expense",
  },
};

function monthBarColor(ratio: number) {
  if (ratio > 1) return "bg-expense";
  if (ratio >= 0.75) return "bg-warning";
  return "bg-income";
}

// Catatan hubungan batas jajan dengan alokasi. Maknanya ada di ikon dan
// kalimatnya, bukan hanya warna.
function AllocationNote({
  link,
  noun,
  base,
}: {
  link: SnackAllocationLink;
  noun: string;
  base: string;
}) {
  const allocationLink = (
    <Link
      href={`${base}/allocation`}
      className="font-medium text-foreground underline underline-offset-4"
    >
      Buka alokasi
    </Link>
  );

  if (link.kind === "over") {
    return (
      <p className="flex items-start gap-1.5 rounded-lg bg-warning/10 px-3 py-2 text-warning">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Batas jajan lebih besar{" "}
          <span className="money font-semibold">{formatIDR(link.excess)}</span>{" "}
          dari jatah pos {link.bucketNames.join(", ")} di alokasi (
          <span className="money whitespace-nowrap">
            {formatIDR(link.available)}
          </span>{" "}
          {noun} ini).{" "}
          {allocationLink}
        </span>
      </p>
    );
  }
  if (link.kind === "no-income") {
    return (
      <p className="text-xs">
        Pemasukan {noun} ini belum diisi di alokasi, jadi batas jajan belum bisa
        dibandingkan dengan jatah pos. {allocationLink}
      </p>
    );
  }
  return (
    <p className="text-xs">
      Masih dalam jatah pos {link.bucketNames.join(", ")} di alokasi (
      <span className="money whitespace-nowrap">
        {formatIDR(link.available)}
      </span>{" "}
      {noun} ini).
    </p>
  );
}

export function SnackCard({
  overview,
  today,
  categories,
  payday,
  allocationLink = null,
  guest,
}: {
  overview: Overview;
  today: string;
  categories: SnackCategoryOption[];
  payday: PaydayPlan;
  // hasil perbandingan batas jajan dengan jatah pos di alokasi
  allocationLink?: SnackAllocationLink | null;
  // aksi versi mode tanpa akun; tanpa ini dipakai aksi server
  guest?: SnackGuestActions;
}) {
  const base = guest ? "/guest" : "";
  if (!overview) {
    return (
      <Card className="sm:col-span-2 lg:col-span-4">
        <CardHeader>
          <CardTitle className="text-base">Jatah Jajan Hari Ini</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            compact
            icon={Cookie}
            title="Belum ada jatah jajan"
            description="Isi batas jajan per bulan dan pilih kategori yang dihitung. Kamu akan tahu berapa yang aman dipakai tiap hari."
            action={
              <SnackSettingsButton
                categories={categories}
                plan={null}
                label="Atur Jatah Jajan"
                variant="default"
                noun={periodNoun(payday)}
                guest={guest}
              />
            }
          />
        </CardContent>
      </Card>
    );
  }

  const { plan, spentMonth, spentToday } = overview;
  const noun = overview.periodNoun;
  const a = computeDailyAllowance({
    limit: plan.limit,
    spentMonth,
    spentToday,
    today,
    periodEnd: overview.periodEnd,
  });
  const status = STATUS_STYLE[a.status];
  const ratio = plan.limit > 0 ? spentMonth / plan.limit : 0;
  // bar berhenti di 100%, tetapi tulisannya tetap jujur kalau batas terlewat
  const realPct = Math.round(ratio * 100);
  const barPct = Math.min(100, realPct);

  // angka utama dan labelnya mengikuti status
  let headlineLabel = "Sisa jatah hari ini";
  let headlineValue = a.leftToday;
  if (a.status === "lewat") {
    headlineLabel = "Lewat dari jatah hari ini";
    headlineValue = Math.abs(a.leftToday);
  } else if (a.status === "habis") {
    if (a.monthRemaining < 0) {
      headlineLabel = `Lewat dari batas ${noun} ini`;
      headlineValue = Math.abs(a.monthRemaining);
    } else {
      headlineLabel = `Sisa batas ${noun} ini`;
      headlineValue = Math.max(0, a.monthRemaining);
    }
  }

  const counted = categories.filter((c) => plan.categoryIds.includes(c.id));
  const shownNames = counted.slice(0, 3).map((c) => c.name);
  const hidden = counted.length - shownNames.length;

  return (
    <Card className="sm:col-span-2 lg:col-span-4">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">Jatah Jajan Hari Ini</CardTitle>
        <SnackSettingsButton
          categories={categories}
          plan={plan}
          label="Atur"
          noun={noun}
          guest={guest}
        />
      </CardHeader>
      <CardContent>
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-center md:gap-10">
          {/* titik fokus: berapa yang masih aman dipakai hari ini */}
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{headlineLabel}</p>
            <p className="money text-3xl font-bold tracking-tight md:text-4xl">
              {formatIDR(headlineValue)}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold",
                  status.chip
                )}
              >
                <status.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {status.label}
              </span>
              {a.status !== "habis" && (
                <span className="text-sm text-muted-foreground">
                  Jatah hari ini{" "}
                  <span className="money">{formatIDR(a.allowanceToday)}</span>,
                  terpakai{" "}
                  <span className="money">{formatIDR(a.spentToday)}</span>
                </span>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-sm text-muted-foreground">Jajan {noun} ini</p>
              <p className="text-sm">
                <span className="money font-semibold">
                  {formatIDR(spentMonth)}
                </span>{" "}
                <span className="text-muted-foreground">
                  dari{" "}
                  <span className="money">{formatIDR(plan.limit)}</span>
                </span>
              </p>
            </div>
            <div
              role="progressbar"
              aria-label={`Pemakaian batas jajan ${noun} ini`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={barPct}
              aria-valuetext={`${realPct} persen terpakai`}
              className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
            >
              <div
                className={cn("h-full rounded-full", monthBarColor(ratio))}
                style={{ width: `${barPct}%` }}
              />
            </div>
            <div className="space-y-1 text-sm text-muted-foreground">
              <p>
                {realPct}% terpakai, sisa {a.daysLeft} hari {noun} ini.
              </p>
              {noun === "periode" && (
                <p>
                  Periode {overview.periodLabel}.{" "}
                  <Link
                    href={`${base}/allocation`}
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    Ubah tanggal gajian
                  </Link>
                </p>
              )}
              {a.tomorrowAllowance !== null && a.status !== "habis" && (
                <p>
                  Kalau hari ini tidak jajan lagi, jatah besok sekitar{" "}
                  <span className="money font-medium text-foreground">
                    {formatIDR(a.tomorrowAllowance)}
                  </span>
                  .
                </p>
              )}
              {allocationLink && (
                <AllocationNote link={allocationLink} noun={noun} base={base} />
              )}
              {counted.length > 0 && (
                <p className="text-xs">
                  Dihitung dari {shownNames.join(", ")}
                  {hidden > 0 ? ` dan ${hidden} kategori lain` : ""}.
                </p>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
