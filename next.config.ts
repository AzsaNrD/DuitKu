import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite memuat WASM sendiri — jangan di-bundle oleh Next
  serverExternalPackages: ["@electric-sql/pglite"],
  // Memindahkan data mode tanpa akun ke akun mengirim semuanya dalam satu
  // permintaan. Batas bawaan 1MB cukup untuk ribuan transaksi saja; 4MB
  // masih di bawah batas 4,5MB badan permintaan fungsi Vercel.
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
