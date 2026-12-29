// Isi popup "Yang baru" yang muncul sekali setelah ada pembaruan.
//
// Cara memakai tiap rilis yang layak diberi tahu: ganti `id` (apa saja yang
// berbeda dari sebelumnya, mudahnya tanggal rilis) dan tulis ulang `items`.
// Orang yang belum pernah menutup popup dengan id itu akan melihatnya sekali;
// yang sudah menutupnya tidak akan melihatnya lagi. Biarkan tetap ringkas:
// cukup 3 sampai 5 butir, satu kalimat tiap butir.
export const WHATS_NEW = {
  id: "2026-12-29-perayaan",
  title: "Ada yang baru nih!",
  items: [
    {
      title: "Animasi baru setelah mencatat",
      desc: "Setelah transaksi atau tabungan tersimpan, muncul animasi koin 3D. Tekan layar untuk lanjut.",
    },
    {
      title: "Animasi khusus saat impian tercapai",
      desc: "Kalau tabungan impianmu sudah penuh, ada hujan koin dan konfeti.",
    },
    {
      title: "Hitungan minggu beruntun",
      desc: "Di Dashboard kelihatan sudah berapa minggu kamu rutin mencatat. Lagi hemat dan tidak jajan beberapa hari? Hitungannya tetap lanjut.",
    },
    {
      title: "Animasinya bisa dimatikan",
      desc: "Tekan ikon matahari atau bulan di atas, lalu matikan Animasi 3D.",
    },
  ],
} as const;
