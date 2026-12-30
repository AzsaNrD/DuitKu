// Isi popup "Yang baru" yang muncul sekali setelah ada pembaruan.
//
// Cara memakai tiap rilis yang layak diberi tahu: ganti `id` (apa saja yang
// berbeda dari sebelumnya, mudahnya tanggal rilis) dan tulis ulang `items`.
// Orang yang belum pernah menutup popup dengan id itu akan melihatnya sekali;
// yang sudah menutupnya tidak akan melihatnya lagi. Biarkan tetap ringkas:
// cukup 3 sampai 5 butir, satu kalimat tiap butir.
export const WHATS_NEW = {
  id: "2026-12-30-offline",
  title: "Ada yang baru nih!",
  items: [
    {
      title: "Bisa dibuka tanpa internet",
      desc: "Lagi nggak ada sinyal? DuitKu tetap kebuka dan menampilkan data terakhirmu, asal pernah dibuka di perangkat ini.",
    },
    {
      title: "Bisa mencatat saat offline",
      desc: "Catatannya disimpan dulu di perangkat, lalu dikirim sendiri begitu kamu buka DuitKu dan sudah tersambung.",
    },
    {
      title: "Ubah dan hapus tetap perlu internet",
      desc: "Ini untuk yang pakai akun, supaya data di semua perangkatmu tetap sama. Mode tanpa akun bisa semuanya.",
    },
  ],
} as const;
