import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowRight,
  ChartPie,
  Download,
  Lock,
  Percent,
  Scale,
  Tags,
  Wallet,
} from "lucide-react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Button } from "@/components/ui/button";
import { LandingNav } from "@/components/landing-nav";
import { LandingFaq } from "@/components/landing-faq";
import { TiltCard } from "@/components/tilt-card";
import { Reveal } from "@/components/reveal";

export const metadata: Metadata = {
  title: "DuitKu | Catat Keuangan, Gratis & Bisa Dicoba Tanpa Akun",
};

const FEATURES = [
  {
    icon: Wallet,
    title: "Multi-Dompet, Saldo Otomatis",
    description:
      "Cash, rekening bank, e-wallet, semua kelihatan di satu tempat. Saldo dihitung otomatis dari transaksi, bukan diketik manual.",
    color: "var(--chart-1)",
  },
  {
    icon: Tags,
    title: "Kategori Custom",
    description:
      "12 kategori bawaan siap pakai, atau bikin sendiri lengkap dengan ikon dan warna favoritmu.",
    color: "var(--chart-5)",
  },
  {
    icon: Percent,
    title: "Alokasi Gaji & Batas Kategori",
    description:
      "Bagi pemasukan pakai 50/30/20 atau racikanmu sendiri, lalu lihat rencana vs realisasinya. Bisa pasang batas per kategori yang berubah hijau, kuning, lalu merah.",
    color: "var(--chart-2)",
  },
  {
    icon: ChartPie,
    title: "Laporan & Grafik Bulanan",
    description:
      "Bandingkan pengeluaran antar bulan, lihat komposisi per kategori, dan pantau saving rate-mu.",
    color: "var(--chart-4)",
  },
  {
    icon: Scale,
    title: "Sesuaikan Saldo Sekali Klik",
    description:
      'Saldo di aplikasi beda dengan dompet asli? Masukkan saldo sebenarnya, selisihnya otomatis tercatat rapi sebagai "penyesuaian", bukan menimpa riwayat lama.',
    color: "var(--chart-3)",
  },
] as const;

const STEPS = [
  {
    title: "Pilih jalan pintasmu",
    description:
      'Klik "Coba Tanpa Akun" buat langsung mulai, atau daftar kalau mau datamu tersimpan permanen dan bisa diakses dari perangkat lain.',
  },
  {
    title: "Tambahkan dompetmu",
    description:
      "Cash di dompet, rekening BCA, saldo GoPay, masukkan satu per satu beserta saldo awalnya.",
  },
  {
    title: "Catat tiap transaksi",
    description:
      "Uang masuk, keluar, atau transfer antar dompet, cukup beberapa detik lewat tombol Catat.",
  },
  {
    title: "Pantau & sesuaikan",
    description:
      "Dashboard dan laporan ter-update otomatis. Kalau saldo meleset dari dompet asli, tinggal sesuaikan.",
  },
];

export default async function LandingPage() {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <div className="flex min-h-screen flex-col">
      <LandingNav />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-2 md:items-center md:gap-8 md:px-6 md:py-24">
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 space-y-6">
              <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
                Duitmu ke mana aja, akhirnya kelihatan jelas.
              </h1>
              <p className="text-lg text-muted-foreground text-pretty">
                DuitKu bantu kamu catat pemasukan, pengeluaran, dan semua
                dompet dalam satu tempat, gratis, dan bisa langsung dicoba
                tanpa daftar dulu.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button size="lg" nativeButton={false} render={<Link href="/register" />}>
                  Daftar Gratis, Langsung Pakai <ArrowRight />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/guest/dashboard" />}
                >
                  Coba Tanpa Akun Dulu
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                Tanpa kartu kredit. Mode tanpa akun punya semua fitur dan
                menyimpan data langsung di browser-mu, bukan di server kami.
              </p>
            </div>

            {/* Mockup dashboard: ilustrasi tampilan, bukan data asli.
                Lapisannya diberi kedalaman (translateZ) supaya saat
                dimiringkan kursor, kartu saldo dan chip gaji terasa
                melayang di depan panel. */}
            <TiltCard
              max={10}
              className="relative motion-safe:animate-swing-in [animation-delay:150ms]"
            >
              <div className="relative rounded-3xl bg-card p-4 shadow-bento-hover ring-1 ring-border [transform-style:preserve-3d] sm:p-5">
                <div className="relative overflow-hidden rounded-2xl bg-brand-gradient p-4 text-white shadow-lg [transform:translateZ(40px)]">
                  <div className="pointer-events-none absolute -right-5 -top-5 h-24 w-24 rounded-full bg-white/10" />
                  <div className="pointer-events-none absolute -bottom-8 -left-3 h-20 w-20 rounded-full bg-white/10" />
                  <p className="flex items-center gap-1.5 text-xs text-white/80">
                    <Wallet className="h-3.5 w-3.5" /> Total Saldo
                  </p>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight">
                    Rp 4.250.000
                  </p>
                  <p className="mt-1 text-xs text-white/70">dari 3 dompet</p>
                </div>
                <div className="mt-4 space-y-2.5 [transform:translateZ(16px)]">
                  {[
                    { name: "Cash", color: "var(--chart-2)", amount: "Rp 350.000" },
                    { name: "BCA", color: "#3b82f6", amount: "Rp 2.900.000" },
                    { name: "GoPay", color: "var(--chart-4)", amount: "Rp 1.000.000" },
                  ].map((w) => (
                    <div key={w.name} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: w.color }}
                        />
                        <span className="font-medium">{w.name}</span>
                      </div>
                      <span className="font-semibold">{w.amount}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="absolute -bottom-5 -left-4 hidden rotate-[-4deg] rounded-2xl bg-card px-3.5 py-2.5 shadow-bento-hover ring-1 ring-border [transform:translateZ(70px)] sm:block">
                <div className="flex items-center gap-2 text-sm">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-income/10">
                    <ArrowDownLeft className="h-3.5 w-3.5 text-income" />
                  </span>
                  <div>
                    <p className="font-medium">Gaji Bulanan</p>
                    <p className="text-xs text-income">+Rp 5.000.000</p>
                  </div>
                </div>
              </div>
            </TiltCard>
          </div>
        </section>

        {/* Fitur */}
        <section id="fitur" className="border-t bg-muted/30 py-20">
          <div className="mx-auto max-w-6xl px-4 md:px-6">
            <Reveal className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Semua yang kamu butuh, tanpa yang tidak perlu
              </h2>
              <p className="mt-3 text-muted-foreground">
                Fitur intinya cuma ini, dan semuanya beneran dipakai, bukan
                sekadar pemanis.
              </p>
            </Reveal>

            <div className="mt-12 grid gap-4 lg:grid-cols-3">
              {/* Kartu besar: pembeda utama DuitKu, sengaja disorot lebih
                  besar dari fitur lain (lihat R-14/R-31) */}
              <Reveal className="lg:col-span-2 lg:row-span-2">
              <div className="relative h-full overflow-hidden rounded-3xl bg-card p-6 shadow-bento ring-1 ring-border lg:p-8">
                <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary/10" />
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Lock className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-xl font-semibold">
                  Coba Dulu, Tanpa Akun
                </h3>
                <p className="mt-2 max-w-md text-muted-foreground">
                  Nggak semua orang mau daftar cuma buat coba-coba. Klik
                  &quot;Coba Tanpa Akun&quot; dan semua fiturnya langsung bisa
                  dipakai, dari dompet, transaksi, alokasi gaji, impian,
                  sampai laporan: datanya tersimpan di browser HP atau
                  laptopmu sendiri, bukan di server kami.
                </p>
                <p className="mt-3 max-w-md text-muted-foreground">
                  Kalau nanti berubah pikiran, data itu bisa dipindahkan ke
                  akun beneran cuma dengan satu klik, supaya aman di server
                  dan bisa dibuka dari perangkat lain, atau di-export dulu
                  sebagai file JSON/CSV.
                </p>
                <div className="mt-5 flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1">
                    <Download className="h-3 w-3" /> Export JSON & CSV
                  </span>
                </div>
              </div>
              </Reveal>

              {FEATURES.map((feature, i) => (
                <Reveal key={feature.title} delay={(i % 3) * 80}>
                <div
                  className="h-full rounded-3xl bg-card p-6 shadow-bento ring-1 ring-border transition-all hover:shadow-bento-hover motion-safe:hover:scale-[1.02]"
                >
                  <span
                    className="flex h-11 w-11 items-center justify-center rounded-2xl"
                    style={{
                      color: feature.color,
                      backgroundColor: `color-mix(in oklab, ${feature.color} 14%, transparent)`,
                    }}
                  >
                    <feature.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-semibold">{feature.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {feature.description}
                  </p>
                </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Cara Kerja */}
        <section id="cara-kerja" className="py-20">
          <div className="mx-auto max-w-5xl px-4 md:px-6">
            <Reveal className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Empat langkah, mulai hari ini
              </h2>
              <p className="mt-3 text-muted-foreground">
                Nggak ada setup ribet. Beneran cuma ini urutannya.
              </p>
            </Reveal>

            <ol className="mt-12 grid gap-4 sm:grid-cols-2">
              {STEPS.map((step, i) => (
                <Reveal
                  as="li"
                  key={step.title}
                  delay={(i % 2) * 100}
                  className="relative flex gap-4 rounded-3xl bg-card p-6 shadow-bento ring-1 ring-border"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-sm font-bold text-white">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {step.description}
                    </p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t bg-muted/30 py-20">
          <div className="mx-auto max-w-6xl px-4 md:px-6">
            <Reveal className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Pertanyaan yang sering muncul
              </h2>
            </Reveal>
            <Reveal className="mt-12">
              <LandingFaq />
            </Reveal>
          </div>
        </section>

        {/* CTA penutup */}
        <section className="py-20">
          <div className="mx-auto max-w-4xl px-4 md:px-6">
            <Reveal className="relative overflow-hidden rounded-3xl bg-brand-gradient px-6 py-14 text-center text-white sm:px-14">
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute -bottom-14 -left-10 h-36 w-36 rounded-full bg-white/10" />
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Mulai catat keuanganmu sekarang
              </h2>
              <p className="mx-auto mt-3 max-w-md text-white/85">
                Nggak perlu mikir lama. Coba dulu tanpa akun, atau langsung
                daftar kalau sudah yakin.
              </p>
              <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                <Button
                  size="lg"
                  variant="secondary"
                  nativeButton={false}
                  render={<Link href="/register" />}
                >
                  Daftar Gratis
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                  nativeButton={false}
                  render={<Link href="/guest/dashboard" />}
                >
                  Coba Tanpa Akun
                </Button>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="border-t py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 text-center md:flex-row md:justify-between md:text-left">
          <Link href="/" className="flex items-center gap-2 text-sm font-bold">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-gradient text-white">
              <Wallet className="h-3.5 w-3.5" />
            </span>
            DuitKu
          </Link>
          <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <a href="#fitur" className="hover:text-foreground">Fitur</a>
            <a href="#cara-kerja" className="hover:text-foreground">Cara Kerja</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
            <Link href="/login" className="hover:text-foreground">Masuk</Link>
            <Link href="/guest/dashboard" className="hover:text-foreground">Coba Tanpa Akun</Link>
          </nav>
          <p className="text-xs text-muted-foreground">
            Catatan keuangan pribadi, gratis.
          </p>
        </div>
      </footer>
    </div>
  );
}
