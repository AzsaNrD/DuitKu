import { auth } from "@/auth";
import { recordTransaction } from "@/lib/record-transaction";
import { outboxRequestSchema, type OutboxResult } from "@/lib/zod-schemas";

// Menerima antrean catatan yang dibuat saat offline (src/lib/outbox.ts).
// Sengaja route biasa, bukan server action: id server action berubah tiap
// deploy, sedangkan antrean bisa dikirim dari halaman versi lama.
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) {
    return Response.json({ error: "Ditolak" }, { status: 403 });
  }

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return Response.json({ error: "Belum masuk" }, { status: 401 });
  }

  const body = outboxRequestSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!body.success) {
    return Response.json({ error: "Data tidak valid" }, { status: 400 });
  }
  // Akun di browser bisa sudah berganti sejak catatannya dibuat. Catatan satu
  // akun tidak boleh masuk ke akun lain.
  if (body.data.userId !== userId) {
    return Response.json({ error: "Akun berbeda" }, { status: 409 });
  }

  const results: OutboxResult[] = [];
  for (const { id, input } of body.data.items) {
    try {
      const result = await recordTransaction(userId, id, input);
      results.push(
        "error" in result
          ? { id, status: "rejected", error: result.error }
          : { id, status: "saved" }
      );
    } catch (error) {
      console.error("Gagal menyimpan catatan offline", error);
      results.push({ id, status: "retry" });
    }
  }
  return Response.json({ results });
}
