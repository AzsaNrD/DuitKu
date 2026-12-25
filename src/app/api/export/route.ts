import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { getTransactionsPage } from "@/db/queries";
import { todayString } from "@/lib/format";
import { parseTransactionFilters } from "@/lib/transaction-filters";
import { buildTransactionsCsv } from "@/lib/transactions-csv";

// Export transaksi sebagai CSV, mengikuti filter yang sama
// dengan halaman Transaksi (type, wallet, category, from, to, q)
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const { rows } = await getTransactionsPage(session.user.id, {
    ...parseTransactionFilters((key) => params.get(key)),
    page: 1,
    pageSize: 100000,
  });

  return new NextResponse(buildTransactionsCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="duitku-transaksi-${todayString()}.csv"`,
    },
  });
}
