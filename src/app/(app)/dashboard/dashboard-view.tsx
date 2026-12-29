import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Percent,
  Plus,
  Sparkles,
  Wallet as WalletIcon,
} from "lucide-react";
import { formatIDR } from "@/lib/format";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { TiltCard } from "@/components/tilt-card";
import { CardSnow } from "@/components/snow";
import { Mascot } from "@/components/mascot";
import { HeroWalletBreakdown } from "@/components/hero-wallet-breakdown";
import { AnimatedMoney } from "@/components/animated-money";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { ExpensePieChart } from "@/components/expense-pie-chart";
import { SnackCard } from "@/components/snack-card";
import {
  AllocationBucketRow,
  AllocationSplitBar,
  spendingBarColor,
} from "@/components/allocation-progress";
import { TransactionList } from "@/components/transaction-list";
import type { SnackGuestActions } from "@/components/snack-settings";
import type { DashboardViewData } from "@/lib/dashboard";
import { OnboardingCard } from "./onboarding-card";
import { UpcomingBillsCard } from "./upcoming-bills-card";

// Tampilan Dashboard yang dipakai halaman akun (dirender di server) dan
// halaman tamu (dirender di klien). Sengaja tanpa "use client" dan tanpa
// akses data: semua yang ditampilkan datang lewat `view`, hasil
// buildDashboardView (src/lib/dashboard.ts).
export function DashboardView({
  view,
  base = "",
  snackActions,
  footer,
}: {
  view: DashboardViewData;
  // awalan alamat tautan: akun "", tamu "/guest"
  base?: "" | "/guest";
  // aksi jatah jajan mode tanpa akun; tanpa ini dipakai aksi server
  snackActions?: SnackGuestActions;
  // tambahan di akhir halaman (mis. cadangan data khusus tamu)
  footer?: React.ReactNode;
}) {
  const {
    wallets,
    summary,
    allocation,
    snack,
    payday,
    periodWord,
    periodText,
    goals,
    recent,
    onboarding,
  } = view;
  const isNew = !onboarding.wallet || !onboarding.transaction;

  return (
    <div className="space-y-6 md:space-y-8">
      {/* ruang kanan untuk maskot, yang baru muncul setelah halaman siap */}
      <div className="relative space-y-1 pr-20 md:pr-28">
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
          {view.greeting}
          {view.firstName ? `, ${view.firstName}` : ""} 👋
        </h1>
        <p className="text-sm text-muted-foreground md:text-base">
          Ini ringkasan keuanganmu {periodWord} {periodText}
        </p>
        <Mascot className="absolute -bottom-3 right-0 h-20 w-20 md:-bottom-4 md:h-24 md:w-24" />
      </div>

      {isNew ? (
        <OnboardingCard progress={onboarding} base={base} />
      ) : (
      /* Grid bento: 1 kolom di HP, 2 di tablet, 4 di desktop */
      <div className="bento-stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        {/* Hero: total saldo */}
        <TiltCard
          glare
          glareClassName="rounded-2xl"
          className="sm:col-span-2 motion-safe:animate-swing-in"
        >
          <Card className="relative isolate h-full overflow-hidden border-0 bg-brand-gradient text-white">
            <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/10" />
            <div className="pointer-events-none absolute -bottom-10 -left-4 h-24 w-24 rounded-full bg-white/10" />
            <CardSnow />
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-white/85">
                <WalletIcon className="h-4 w-4" /> Total Saldo
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-6">
              <div>
                <p className="money text-4xl font-bold tracking-tight md:text-5xl">
                  <AnimatedMoney value={view.totalBalance} />
                </p>
                <p className="mt-1.5 text-sm text-white/75">
                  dari {wallets.length} dompet
                </p>
              </div>
              <div className="mt-auto">
                <HeroWalletBreakdown wallets={wallets} href={`${base}/wallets`} />
              </div>
            </CardContent>
          </Card>
        </TiltCard>

        <CashflowCard summary={summary} periodWord={periodWord} />

        {/* Keputusan harian: berapa yang masih aman untuk jajan hari ini */}
        <SnackCard
          overview={snack}
          today={view.today}
          categories={view.snackCategories}
          payday={payday}
          allocationLink={view.snackAllocationLink}
          guest={snackActions}
        />

        {view.upcoming && (
          <UpcomingBillsCard
            upcoming={view.upcoming}
            today={view.today}
            base={base}
            className="sm:col-span-2 lg:col-span-4"
          />
        )}

        {/* Alokasi pendapatan periode berjalan */}
        <Card className="sm:col-span-2 lg:col-span-4">
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div className="space-y-0.5">
              <CardTitle className="text-base">
                Alokasi {periodWord === "bulan" ? "Bulan Ini" : "Periode Ini"}
              </CardTitle>
              {view.isCustomPeriod && (
                <p className="text-xs text-muted-foreground">{periodText}</p>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={<Link href={`${base}/allocation`} />}
            >
              {allocation.hasPlan ? "Detail" : "Atur"}
            </Button>
          </CardHeader>
          <CardContent>
            {allocation.hasPlan ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm text-muted-foreground">
                    Dari pemasukan{" "}
                    <span className="money font-semibold text-foreground">
                      {formatIDR(allocation.income.used)}
                    </span>
                  </p>
                  {allocation.income.used === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Belum ada pemasukan tercatat {periodWord} ini
                    </p>
                  )}
                </div>
                <AllocationSplitBar buckets={allocation.buckets} />
                <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
                  {allocation.buckets.map((bucket) => (
                    <AllocationBucketRow key={bucket.id} bucket={bucket} compact />
                  ))}
                </div>
                {view.overLimit.length > 0 && (
                  <p className="rounded-lg bg-expense/10 px-3 py-2 text-sm text-expense">
                    Melewati batas {periodWord} ini:{" "}
                    {view.overLimit
                      .map((c) => `${c.name} (lebih ${formatIDR(c.over)})`)
                      .join(", ")}
                  </p>
                )}
              </div>
            ) : (
              <EmptyState
                compact
                icon={Percent}
                title="Belum ada rencana alokasi"
                description="Bagi pemasukan ke kebutuhan, keinginan, dan tabungan, lalu pantau realisasinya tiap bulan."
                action={
                  <Button size="sm" nativeButton={false} render={<Link href={`${base}/allocation`} />}>
                    Atur Alokasi Gaji
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>

        {/* Transaksi terbaru: berpasangan dengan grafik kategori */}
        <Card className="sm:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Transaksi Terbaru</CardTitle>
            <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`${base}/transactions`} />}>
              Lihat Semua
            </Button>
          </CardHeader>
          <CardContent className="p-0 pb-2">
            <TransactionList rows={recent} />
          </CardContent>
        </Card>

        {/* Pie chart pengeluaran */}
        <Card className="sm:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">
              Pengeluaran per Kategori
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 items-center">
            <div className="w-full">
              <ExpensePieChart
                data={view.expenseByCategory}
                range={view.range}
                base={base}
                repaid={summary.repaid}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="sm:col-span-2 lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Impian</CardTitle>
            <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={`${base}/goals`} />}>
              Kelola
            </Button>
          </CardHeader>
          <CardContent className="flex-1">
            {goals.length === 0 ? (
              <EmptyState
                compact
                icon={Sparkles}
                title="Belum ada impian"
                description="Pengen beli sesuatu? Bikin targetnya dan nabung sedikit demi sedikit."
                action={
                  <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`${base}/goals`} />}>
                    Buat Impian
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {goals.slice(0, 4).map((goal) => {
                  const { target, saved } = goal;
                  const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
                  const done = saved >= target;
                  return (
                    <div key={goal.id} className="rounded-xl bg-muted/50 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0 break-words font-medium">
                          {goal.name}
                        </span>
                        <span
                          className={cn(
                            "money shrink-0 text-lg font-bold",
                            done && "text-income"
                          )}
                        >
                          {Math.round(pct)}%
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`Progres impian ${goal.name}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(pct)}
                        className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-muted"
                      >
                        <div
                          className="bar-grow h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: done ? "var(--income)" : goal.color,
                          }}
                        />
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        <span className="money font-medium text-foreground">
                          {formatIDR(saved)}
                        </span>{" "}
                        dari <span className="money">{formatIDR(target)}</span>
                        {done
                          ? ", tercapai 🎉"
                          : `, sisa ${formatIDR(target - saved)}`}
                      </p>
                    </div>
                  );
                })}
                {goals.length < 4 && (
                  <Link
                    href={`${base}/goals`}
                    className="flex items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-3 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" /> Tambah impian
                  </Link>
                )}
              </div>
            )}
          </CardContent>
        </Card>

      </div>
      )}

      {footer}
    </div>
  );
}

function CashflowCard({
  summary,
  periodWord,
}: {
  summary: DashboardViewData["summary"];
  periodWord: string;
}) {
  const { income, expense, net, spentPct } = summary;
  const flows = [
    { label: "Pemasukan", value: income, Icon: ArrowDownLeft, tone: "text-income", chip: "bg-income/10" },
    { label: "Pengeluaran", value: expense, Icon: ArrowUpRight, tone: "text-expense", chip: "bg-expense/10" },
  ];

  return (
    <Card className="sm:col-span-2">
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">
          Selisih {periodWord} ini
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-5">
        <div className="space-y-3">
          {/* selisih minus sebelum gaji tercatat belum berarti boros */}
          <p
            className={cn(
              "money text-3xl font-bold tracking-tight",
              income > 0 && (net >= 0 ? "text-income" : "text-expense")
            )}
          >
            {net >= 0 ? "+" : ""}
            <AnimatedMoney value={net} />
          </p>
          {spentPct === null ? (
            <p className="text-sm text-muted-foreground">
              Belum ada pemasukan tercatat {periodWord} ini.
            </p>
          ) : (
            <div className="space-y-1.5">
              <div
                role="progressbar"
                aria-label="Bagian pemasukan yang sudah terpakai"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, spentPct)}
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className={cn("bar-grow h-full rounded-full", spendingBarColor(spentPct))}
                  style={{ width: `${Math.min(100, spentPct)}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {spentPct}% dari pemasukan sudah terpakai
              </p>
            </div>
          )}
        </div>

        <dl className="mt-auto grid grid-cols-2 gap-3 lg:grid-cols-1">
          {flows.map(({ label, value, Icon, tone, chip }) => (
            <div
              key={label}
              className="flex min-w-0 flex-col gap-2 rounded-xl bg-muted/50 p-3 lg:flex-row lg:items-center lg:justify-between lg:p-4"
            >
              <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span
                  className={cn(
                    "stat-chip flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                    chip
                  )}
                >
                  <Icon className={cn("h-4 w-4", tone)} aria-hidden="true" />
                </span>
                {label}
              </dt>
              <dd className={cn("money text-lg font-bold tracking-tight", tone)}>
                <AnimatedMoney value={value} />
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
