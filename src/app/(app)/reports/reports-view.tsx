import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Hourglass,
  Landmark,
  Lightbulb,
  PiggyBank,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { formatDate, formatIDR } from "@/lib/format";
import { addDays } from "@/lib/snack";
import type { ReportViewData } from "@/lib/report";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";
import { InsightList } from "@/components/insight-list";
import { MonthNav } from "@/components/month-nav";
import { ExpensePieChart } from "@/components/expense-pie-chart";
import { TrendChart } from "@/components/trend-chart";
import { CategoryBars } from "./category-bars";

function ChangeBadge({
  current,
  previous,
  noun,
  day,
}: {
  current: number;
  previous: number;
  noun: string;
  // hari ke-N kalau pembandingnya periode lalu sampai hari yang sama
  day: number | null;
}) {
  if (previous === 0) return null;
  const pct = ((current - previous) / previous) * 100;
  const up = pct > 0;
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium ${up ? "text-expense" : "text-income"}`}
    >
      {up ? (
        <TrendingUp className="h-3 w-3" />
      ) : (
        <TrendingDown className="h-3 w-3" />
      )}
      {Math.abs(pct).toFixed(0)}% vs {noun} lalu
      {day !== null ? ` (sampai hari ke-${day})` : ""}
    </span>
  );
}

// Badan halaman Laporan. Tanpa "use client" dan tanpa akses data: dipakai
// halaman akun (server component) dan halaman tamu (client component) dengan
// data siap pakai dari buildReportView, jadi tampilannya pasti sama.
export function ReportsView({
  view,
  dashboardHref,
}: {
  view: ReportViewData;
  // tujuan tautan "Atur jatah jajan" (beda antara mode akun dan mode tamu)
  dashboardHref: string;
}) {
  const {
    month,
    label,
    noun,
    Noun,
    custom,
    today,
    isCurrentPeriod,
    summary,
    prevSummary,
    expenseCompare,
    savedToSavings,
    runway,
    insights,
    hasSnackPlan,
    trend,
    expenseByCategory,
    incomeByCategory,
  } = view;

  const net = summary.income - summary.expense;
  const savingRate =
    summary.income > 0 ? (net / summary.income) * 100 : null;
  // Di awal periode gaji sering belum dicatat. Selisihnya belum bermakna, jadi
  // tidak diberi warna merah dan peringatan.
  const incomeNotYet = isCurrentPeriod && summary.income === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {custom ? "Laporan per Periode" : "Laporan Bulanan"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Evaluasi keuangan {label}
          </p>
        </div>
        <MonthNav month={month} label={custom ? label : undefined} />
      </div>

      {/* Ringkasan */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <ArrowDownLeft className="h-4 w-4 text-income" /> Pemasukan
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="money text-2xl font-bold text-income">
              {formatIDR(summary.income)}
            </p>
            <p className="money text-xs text-muted-foreground">
              {Noun} lalu: {formatIDR(prevSummary.income)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <ArrowUpRight className="h-4 w-4 text-expense" /> Pengeluaran
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="money text-2xl font-bold text-expense">
              {formatIDR(summary.expense)}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <p className="money text-xs text-muted-foreground">
                {Noun} lalu: {formatIDR(prevSummary.expense)}
              </p>
              <ChangeBadge
                current={summary.expense}
                previous={expenseCompare.previous}
                noun={noun}
                day={expenseCompare.day}
              />
            </div>
            {summary.repaid > 0 && (
              <p className="text-xs text-muted-foreground">
                Sudah dikurangi pengembalian Talangan{" "}
                <span className="money">{formatIDR(summary.repaid)}</span>.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <PiggyBank className="h-4 w-4" /> Tabungan Bersih
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p
              className={`money text-2xl font-bold ${incomeNotYet ? "" : net >= 0 ? "text-income" : "text-expense"}`}
            >
              {net >= 0 ? "+" : ""}
              {formatIDR(net)}
            </p>
            {incomeNotYet && (
              <p className="text-xs text-muted-foreground">
                Belum ada pemasukan tercatat di {noun} ini, jadi selisih ini
                belum bermakna. Catat gajimu kalau sudah cair.
              </p>
            )}
            {savingRate !== null && (
              <p className="text-xs text-muted-foreground">
                {savingRate.toFixed(0)}% dari pemasukan
                {savingRate >= 20
                  ? " (bagus, pertahankan! 🎉)"
                  : savingRate >= 0
                    ? " (coba tingkatkan ke 20%)"
                    : isCurrentPeriod
                      ? ` (sejauh ini pengeluaran melebihi pemasukan ${noun} ini)`
                      : " (pengeluaran melebihi pemasukan ⚠️)"}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Uang yang benar-benar ditabung dan ketahanan uang */}
      {(savedToSavings !== null || runway !== null) && (
        <div
          className={`grid gap-4 ${savedToSavings !== null && runway !== null ? "sm:grid-cols-2" : ""}`}
        >
          {savedToSavings !== null && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Landmark className="h-4 w-4" /> Ditabung ke dompet tabungan
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                <p
                  className={`money text-2xl font-bold ${savedToSavings.net > 0 ? "text-income" : savedToSavings.net < 0 ? "text-expense" : ""}`}
                >
                  {savedToSavings.net > 0 ? "+" : ""}
                  {formatIDR(savedToSavings.net)}
                </p>
                {(savedToSavings.deposited > 0 ||
                  savedToSavings.withdrawn > 0) && (
                  <p className="text-xs text-muted-foreground">
                    Masuk{" "}
                    <span className="money text-income">
                      {formatIDR(savedToSavings.deposited)}
                    </span>
                    {" · "}Ditarik{" "}
                    <span className="money text-expense">
                      {formatIDR(savedToSavings.withdrawn)}
                    </span>
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {savedToSavings.net > 0
                    ? summary.income > 0
                      ? `${Math.round((savedToSavings.net / summary.income) * 100)}% dari pemasukan.`
                      : "Dipindah ke dompet tabungan."
                    : savedToSavings.net < 0
                      ? "Lebih banyak ditarik dari dompet tabungan daripada ditambah."
                      : savedToSavings.deposited > 0
                        ? "Yang masuk dan yang ditarik jumlahnya sama."
                        : `Belum ada uang dipindah ke dompet tabungan di ${noun} ini.`}{" "}
                  Angka besar di atas sudah dikurangi penarikan. Beda dengan
                  Tabungan Bersih: ini uang yang benar-benar dipindah.
                </p>
              </CardContent>
            </Card>
          )}
          {runway !== null && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Hourglass className="h-4 w-4" /> Cukup sampai kapan
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="text-2xl font-bold">
                  {runway.days > 365
                    ? "Lebih dari setahun"
                    : `${runway.days} hari`}
                </p>
                {runway.days <= 365 && (
                  <p className="text-xs text-muted-foreground">
                    Sekitar sampai {formatDate(addDays(today, runway.days))}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Total saldo semua dompet{" "}
                  <span className="money">{formatIDR(runway.totalBalance)}</span>{" "}
                  dibagi rata-rata pengeluaran{" "}
                  <span className="money">
                    {formatIDR(Math.round(runway.dailyExpense.perDay))}
                  </span>{" "}
                  per hari ({runway.dailyExpense.days} hari terakhir), tanpa
                  pemasukan baru.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Insight kebiasaan: dihitung dari transaksi yang tercatat */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Kebiasaan belanjamu</CardTitle>
          <p className="text-sm text-muted-foreground">
            Dihitung dari transaksi yang kamu catat di {label}.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {insights.length === 0 ? (
            <EmptyState
              compact
              icon={Lightbulb}
              title="Belum cukup data untuk insight"
              description="Insight muncul setelah ada pengeluaran tercatat. Pola per hari butuh catatan beberapa minggu."
            />
          ) : (
            <InsightList insights={insights} />
          )}
          {!hasSnackPlan && (
            <p className="text-sm text-muted-foreground">
              Mau proyeksi dan frekuensi jajan juga?{" "}
              <Link
                href={dashboardHref}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Atur jatah jajan di dashboard
              </Link>
              .
            </p>
          )}
        </CardContent>
      </Card>

      {/* Tren 6 bulan terakhir */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Tren 6 {Noun} Terakhir
          </CardTitle>
        </CardHeader>
        <CardContent>
          <TrendChart data={trend} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Komposisi Pengeluaran
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 items-center">
            <div className="w-full">
              <ExpensePieChart
                data={expenseByCategory.map((c) => ({
                  name: c.name,
                  color: c.color,
                  total: c.total,
                }))}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Rincian per Kategori</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <CategoryBars
              title="Pengeluaran"
              items={expenseByCategory}
              total={expenseByCategory.reduce((sum, c) => sum + c.total, 0)}
            />
            <CategoryBars
              title="Pemasukan"
              items={incomeByCategory}
              total={summary.income}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
