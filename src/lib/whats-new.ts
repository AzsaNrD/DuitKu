// Isi popup "Yang baru" yang muncul sekali setelah ada pembaruan.
//
// Cara memakai tiap rilis yang layak diberi tahu: ganti `id` (apa saja yang
// berbeda dari sebelumnya, mudahnya tanggal rilis) dan tulis ulang `items`.
// Orang yang belum pernah menutup popup dengan id itu akan melihatnya sekali;
// yang sudah menutupnya tidak akan melihatnya lagi. Biarkan tetap ringkas:
// cukup 3 sampai 5 butir, satu kalimat tiap butir.
export const WHATS_NEW = {
  id: "2026-12-23",
  title: "Ada yang baru nih!",
  items: [
    {
      title: "Tanpa akun juga bisa lengkap",
      desc: "Alokasi, Impian, Berulang, Talangan, sampai Laporan sekarang bisa dipakai tanpa daftar dulu.",
    },
    {
      title: "Kepencet hapus? Santai",
      desc: "Langsung tekan Urungkan di notifikasi yang muncul, transaksinya balik lagi.",
    },
    {
      title: "Laporan jadi lebih masuk akal",
      desc: "Dibandingkannya sama periode lalu di hari yang sama, dan proyeksinya nggak lebay lagi gara-gara tagihan bulanan.",
    },
    {
      title: "Duit talangan balik bukan pemasukan",
      desc: "Uang yang dibayar balik teman nggak ikut dihitung sebagai pemasukan lagi.",
    },
    {
      title: "Menu Lainnya di HP",
      desc: "Berulang, Kategori, Impian, dan Talangan sekarang ngumpul di tab Lainnya.",
    },
  ],
} as const;
