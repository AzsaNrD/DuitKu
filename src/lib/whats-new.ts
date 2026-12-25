// Isi popup "Yang baru" yang muncul sekali setelah ada pembaruan.
//
// Cara memakai tiap rilis yang layak diberi tahu: ganti `id` (apa saja yang
// berbeda dari sebelumnya, mudahnya tanggal rilis) dan tulis ulang `items`.
// Orang yang belum pernah menutup popup dengan id itu akan melihatnya sekali;
// yang sudah menutupnya tidak akan melihatnya lagi. Biarkan tetap ringkas:
// cukup 3 sampai 5 butir, satu kalimat tiap butir.
export const WHATS_NEW = {
  id: "2026-12-25",
  title: "Ada yang baru nih!",
  items: [
    {
      title: "Catat dari mana aja",
      desc: "Tombol + sekarang ada di semua halaman, jadi nggak perlu balik ke Dashboard dulu.",
    },
    {
      title: "Nyatet jadi lebih kilat",
      desc: "Kategori tinggal tekan ikonnya, dompet terakhirmu langsung kepilih, dan ada tombol Kemarin.",
    },
    {
      title: "Daftar transaksi lebih lega",
      desc: "Tekan transaksinya buat lihat rincian, edit, atau hapus. Nyari juga bisa pakai nama kategori dan dompet.",
    },
    {
      title: "Dashboard lebih ringkas",
      desc: "Scroll-nya jauh lebih pendek, dan kategori di grafik bisa ditekan buat lihat transaksinya.",
    },
    {
      title: "Proyeksi laporan makin masuk akal",
      desc: "Belanja besar yang cuma sekali nggak lagi dianggap bakal kejadian terus.",
    },
  ],
} as const;
