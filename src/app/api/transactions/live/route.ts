import { NextResponse } from "next/server";
import { query } from "@/lib/database/db";

export const dynamic = "force-dynamic";

interface PublicLiveOrder {
  id: string;
  buyerMasked: string;
  productTitle: string;
  createdAt: string;
  href: string;
}

let cachedOrders: PublicLiveOrder[] | null = null;
let cachedAt = 0;
const CACHE_TTL_MS = 15 * 1000;

function maskBuyerName(rawName?: string | null, rawEmail?: string | null): string {
  const source = (rawName || "").trim() || (rawEmail ? rawEmail.split("@")[0].trim() : "");
  if (!source) return "Pe***";
  const firstWord = source.split(/\s+/)[0] || source;
  const clean = firstWord.replace(/[^a-zA-Z0-9]/g, "");
  if (clean.length <= 2) return `${clean.slice(0, 1) || "P"}***`;
  return `${clean.slice(0, 2)}***`;
}

export async function GET() {
  if (cachedOrders && Date.now() - cachedAt < CACHE_TTL_MS) {
    return NextResponse.json(
      { orders: cachedOrders },
      { headers: { "Cache-Control": "public, max-age=15, s-maxage=15" } }
    );
  }

  try {
    const res = await query(`
      SELECT
        t.id,
        t.product_id AS "productId",
        t.product_title AS "productTitle",
        t.buyer_name AS "buyerName",
        t.buyer_email AS "buyerEmail",
        t.created_at AS "createdAt"
      FROM transactions t
      WHERE UPPER(COALESCE(t.status, '')) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED')
        AND COALESCE(t.product_title, '') <> ''
        AND LOWER(COALESCE(t.product_title, '')) NOT LIKE '%top up saldo%'
        AND LOWER(COALESCE(t.product_title, '')) NOT LIKE '%isi saldo%'
      ORDER BY t.created_at DESC
      LIMIT 12
    `);

    const orders: PublicLiveOrder[] = (res.rows || []).map((row: any) => ({
      id: String(row.id),
      buyerMasked: maskBuyerName(row.buyerName, row.buyerEmail),
      productTitle: String(row.productTitle || "Produk Digital").trim(),
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : String(row.createdAt || new Date().toISOString()),
      href: row.productId ? `/products/${row.productId}` : "/deals",
    }));

    cachedOrders = orders;
    cachedAt = Date.now();

    return NextResponse.json(
      { orders },
      { headers: { "Cache-Control": "public, max-age=15, s-maxage=15" } }
    );
  } catch (err) {
    console.warn("GET /api/transactions/live error:", err);
    return NextResponse.json({ orders: cachedOrders || [] });
  }
}
