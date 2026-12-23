import { NextResponse } from "next/server";
import { query, initDatabaseSchema } from "@/lib/database/db";

/**
 * GET /api/shops/stats?shopId=<id>&slug=<slug>
 * Returns real-time aggregated shop performance metrics from PostgreSQL transactions.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const shopId = searchParams.get("shopId")?.trim() || "";
    const slug = searchParams.get("slug")?.trim() || "";

    const identifiers = Array.from(new Set([shopId, slug].filter(Boolean)));
    if (identifiers.length === 0) {
      return NextResponse.json(
        { success: false, error: "Parameter shopId atau slug diperlukan." },
        { status: 400 }
      );
    }

    await initDatabaseSchema();

    const statsRes = await query(
      `
      SELECT
        COUNT(*) FILTER (
          WHERE UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED')
        )::int AS "completedAll",
        COUNT(*) FILTER (
          WHERE UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED', 'CANCELLED', 'FAILED', 'REFUNDED')
        )::int AS "finalizedAll",
        COUNT(*) FILTER (
          WHERE UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED')
            AND created_at >= NOW() - INTERVAL '30 days'
        )::int AS "completed30d",
        AVG(
          EXTRACT(EPOCH FROM (COALESCE(delivered_at, updated_at, created_at) - created_at)) / 60.0
        ) FILTER (
          WHERE UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED')
            AND created_at >= NOW() - INTERVAL '30 days'
            AND COALESCE(delivered_at, updated_at, created_at) >= created_at
        )::float AS "avgDeliveryMinutes30d"
      FROM transactions
      WHERE shop_id = ANY($1::varchar[])
        AND UPPER(COALESCE(payment_category, '')) <> 'MANUAL_TRANSFER'
      `,
      [identifiers]
    );

    const row = statsRes.rows[0] || {};
    const completedAll = Number(row.completedAll || 0);
    const finalizedAll = Number(row.finalizedAll || 0);
    const completed30d = Number(row.completed30d || 0);
    const rawAvgMinutes =
      row.avgDeliveryMinutes30d !== null && row.avgDeliveryMinutes30d !== undefined
        ? Number(row.avgDeliveryMinutes30d)
        : null;

    const successRate =
      finalizedAll > 0
        ? Number(((completedAll / finalizedAll) * 100).toFixed(1))
        : null;

    return NextResponse.json({
      success: true,
      stats: {
        completedAll,
        finalizedAll,
        completed30d,
        successRate,
        avgDeliveryMinutes30d:
          rawAvgMinutes !== null && Number.isFinite(rawAvgMinutes)
            ? Number(rawAvgMinutes.toFixed(1))
            : null,
      },
    });
  } catch (error: any) {
    console.error("[API SHOPS STATS ERROR]", error);
    return NextResponse.json(
      {
        success: true,
        stats: {
          completedAll: 0,
          finalizedAll: 0,
          completed30d: 0,
          successRate: null,
          avgDeliveryMinutes30d: null,
        },
      },
      { status: 200 }
    );
  }
}
