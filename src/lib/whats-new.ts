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
      title: "Tiap nyatat dirayain",
      desc: "Beres nyimpan transaksi atau nabung, ada koin 3D yang muter. Tekan layar kalau mau buru-buru.",
    },
    {
      title: "Impian tercapai makin seru",
      desc: "Begitu tabungannya penuh, siap-siap hujan koin.",
    },
    {
      title: "Bisa dimatiin",
      desc: "Kurang suka? Tekan ikon matahari atau bulan di atas, lalu matikan Animasi 3D.",
    },
  ],
} as const;
