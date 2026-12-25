// Isi popup "Yang baru" yang muncul sekali setelah ada pembaruan.
//
// Cara memakai tiap rilis yang layak diberi tahu: ganti `id` (apa saja yang
// berbeda dari sebelumnya, mudahnya tanggal rilis) dan tulis ulang `items`.
// Orang yang belum pernah menutup popup dengan id itu akan melihatnya sekali;
// yang sudah menutupnya tidak akan melihatnya lagi. Biarkan tetap ringkas:
// cukup 3 sampai 5 butir, satu kalimat tiap butir.
export const WHATS_NEW = {
  id: "2026-12-25-tagihan",
  title: "Ada yang baru nih!",
  items: [
    {
      title: "Tagihan mendatang di Dashboard",
      desc: "Kelihatan tagihan apa aja yang bakal datang dan sisa uangmu setelah semuanya dibayar.",
    },
    {
      title: "Catat lagi sekali tekan",
      desc: "Beli kopi yang sama lagi? Buka transaksinya, tekan Catat lagi, beres.",
    },
    {
      title: "Alokasi ikut menyesuaikan",
      desc: "Kalau nabung lebih dari rencana, jatah pos lain otomatis berkurang sesuai porsinya.",
    },
    {
      title: "Filter dompet lebih lengkap",
      desc: "Transfer yang masuk ke dompet itu sekarang ikut muncul.",
    },
    {
      title: "Ada menu Profil",
      desc: "Buat yang punya akun, ganti nama lewat foto di pojok kanan atas.",
    },
  ],
} as const;
