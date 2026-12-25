import { NextRequest, NextResponse } from "next/server";
import { query, initDatabaseSchema } from "@/lib/database/db";
import { verifyAdminRequest, extractBearerToken } from "@/lib/server-auth";
import { firebaseConfig } from "@/firebase/config";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MONTH_LABELS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const CATEGORY_COLORS = ["#00AA5B", "#3B82F6", "#8B5CF6", "#F59E0B", "#EC4899", "#64748B"];

function parseFsString(f: any): string {
  return f?.stringValue || "";
}

function parseFsBool(f: any): boolean {
  return f?.booleanValue === true;
}

function parseFsTimestamp(f: any): string | null {
  if (!f) return null;
  if (f.timestampValue) return f.timestampValue;
  if (f.stringValue) return f.stringValue;
  return null;
}

function calcGrowthPct(current: number, previous: number): { label: string; trend: "up" | "down" | "flat" } {
  if (previous <= 0 && current <= 0) return { label: "0%", trend: "flat" };
  if (previous <= 0 && current > 0) return { label: "+100%", trend: "up" };
  const pct = ((current - previous) / previous) * 100;
  const rounded = Math.round(pct * 10) / 10;
  if (rounded > 0) return { label: `+${rounded}%`, trend: "up" };
  if (rounded < 0) return { label: `${rounded}%`, trend: "down" };
  return { label: "0%", trend: "flat" };
}

export async function GET(req: NextRequest) {
  const startedAt = Date.now();

  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.error || "Akses ditolak. Memerlukan otoritas Administrator." },
        { status: 403 }
      );
    }

    await initDatabaseSchema();

    const { searchParams } = new URL(req.url);
    const periodParam = searchParams.get("period") || "6months";
    const period: "30days" | "6months" | "year" =
      periodParam === "30days" || periodParam === "year" ? periodParam : "6months";

    const projectId = firebaseConfig.projectId || "marketpointid";
    const token = extractBearerToken(req);

    // 1. Fetch Firestore users & shops counts + metadata in parallel with PostgreSQL queries
    const fetchFsCollection = async (colName: string, fieldPaths?: string[]) => {
      const docs: any[] = [];
      let pageToken: string | null = null;
      let pages = 0;
      try {
        do {
          const url = new URL(
            `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${colName}`
          );
          url.searchParams.set("pageSize", "300");
          if (fieldPaths) {
            for (const fp of fieldPaths) {
              url.searchParams.append("mask.fieldPaths", fp);
            }
          }
          if (pageToken) url.searchParams.set("pageToken", pageToken);

          const res = await fetch(url.toString(), {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            cache: "no-store",
          });
          if (!res.ok) break;
          const data = await res.json();
          if (Array.isArray(data.documents)) {
            docs.push(...data.documents);
          }
          pageToken = data.nextPageToken || null;
          pages++;
        } while (pageToken && pages < 10);
      } catch (e) {
        console.warn(`[ADMIN ANALYTICS FS ${colName} WARN]`, e);
      }
      return docs;
    };

    const dbStart = Date.now();

    const [
      fsUsers,
      fsShops,
      txOverallRes,
      txPeriodCompRes,
      txSeriesRes,
      categoryRes,
      topProductsRes,
      shopTxRes,
      shopReviewRes,
      disputeRes,
      withdrawalRes,
      retentionRes,
    ] = await Promise.all([
      fetchFsCollection("users", ["createdAt", "role"]),
      fetchFsCollection("shops", [
        "name",
        "shopName",
        "slug",
        "logoUrl",
        "logo",
        "photoURL",
        "status",
        "isVerified",
        "verified",
        "isOfficial",
        "official",
        "isOfficialStore",
        "createdAt",
      ]),
      // Overall transaction aggregates
      query(`
        SELECT
          COALESCE(SUM(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') THEN total_amount ELSE 0 END), 0)::numeric AS total_gmv,
          COUNT(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') THEN 1 END)::int AS success_orders,
          COUNT(CASE WHEN UPPER(status) = 'PENDING' THEN 1 END)::int AS pending_orders,
          COUNT(CASE WHEN UPPER(status) IN ('FAILED', 'CANCELLED', 'EXPIRED') THEN 1 END)::int AS failed_orders,
          COUNT(*)::int AS total_transactions
        FROM transactions
      `).catch(() => ({ rows: [{}] })),
      // Current 30d vs previous 30d comparison for growth %
      query(`
        SELECT
          COALESCE(SUM(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') AND created_at >= NOW() - INTERVAL '30 days' THEN total_amount ELSE 0 END), 0)::numeric AS curr_gmv,
          COALESCE(SUM(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') AND created_at < NOW() - INTERVAL '30 days' AND created_at >= NOW() - INTERVAL '60 days' THEN total_amount ELSE 0 END), 0)::numeric AS prev_gmv,
          COUNT(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') AND created_at >= NOW() - INTERVAL '30 days' THEN 1 END)::int AS curr_orders,
          COUNT(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') AND created_at < NOW() - INTERVAL '30 days' AND created_at >= NOW() - INTERVAL '60 days' THEN 1 END)::int AS prev_orders
        FROM transactions
      `).catch(() => ({ rows: [{}] })),
      // Revenue series
      period === "30days"
        ? query(`
            SELECT
              TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS bucket,
              COALESCE(SUM(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') THEN total_amount ELSE 0 END), 0)::numeric AS revenue,
              COUNT(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') THEN 1 END)::int AS orders
            FROM transactions
            WHERE created_at >= NOW() - INTERVAL '30 days'
            GROUP BY 1
            ORDER BY 1 ASC
          `).catch(() => ({ rows: [] }))
        : query(`
            SELECT
              TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS bucket,
              COALESCE(SUM(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') THEN total_amount ELSE 0 END), 0)::numeric AS revenue,
              COUNT(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') THEN 1 END)::int AS orders
            FROM transactions
            WHERE created_at >= DATE_TRUNC('month', NOW()) - INTERVAL '${period === "year" ? "11 months" : "5 months"}'
            GROUP BY 1
            ORDER BY 1 ASC
          `).catch(() => ({ rows: [] })),
      // Category breakdown from successful transactions
      query(`
        SELECT
          CASE
            WHEN c.name IS NOT NULL AND c.name != '' THEN c.name
            WHEN t.product_title ILIKE 'Top Up Saldo%' OR t.payment_category IN ('MANUAL', 'MANUAL_TRANSFER') THEN 'Top Up Saldo'
            WHEN t.product_title ILIKE '%Langganan%' OR t.product_title ILIKE '%Subscription%' THEN 'Langganan Toko'
            WHEN t.payment_category = 'RESELLER' THEN 'Produk PPOB / H2H'
            ELSE 'Produk Digital'
          END AS category_name,
          COUNT(t.id)::int AS tx_count,
          COALESCE(SUM(t.total_amount), 0)::numeric AS total_volume
        FROM transactions t
        LEFT JOIN products p ON t.product_id = p.id
        LEFT JOIN categories c ON p.category_id = c.id
        WHERE UPPER(t.status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED')
        GROUP BY 1
        ORDER BY tx_count DESC, total_volume DESC
        LIMIT 6
      `).catch(() => ({ rows: [] })),
      // Top products from PostgreSQL with real sold counts from paid transactions
      query(`
        SELECT
          p.id,
          p.title,
          p.slug,
          p.price,
          p.discount_price AS "discountPrice",
          GREATEST(
            COALESCE(p.sales_count, 0),
            COALESCE(tx_sold.sold_count, 0)
          )::int AS "salesCount",
          p.views_count AS "viewsCount",
          COALESCE(rev.rating_avg, p.rating_avg, 0)::float AS "ratingAvg",
          GREATEST(COALESCE(p.rating_count, 0), COALESCE(rev.rating_count, 0))::int AS "ratingCount",
          COALESCE(c.name, 'Produk Digital') AS category,
          (
            SELECT pi.image_url
            FROM product_images pi
            WHERE pi.product_id = p.id
            ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
            LIMIT 1
          ) AS image
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN (
          SELECT
            product_id,
            COALESCE(SUM(COALESCE(quantity, 1)), 0)::int AS sold_count
          FROM transactions
          WHERE product_id IS NOT NULL
            AND UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED')
            AND UPPER(COALESCE(payment_category, '')) <> 'MANUAL_TRANSFER'
          GROUP BY product_id
        ) tx_sold ON tx_sold.product_id = p.id
        LEFT JOIN (
          SELECT
            product_id,
            ROUND(AVG(rating), 1)::float AS rating_avg,
            COUNT(id)::int AS rating_count
          FROM reviews
          WHERE product_id IS NOT NULL
          GROUP BY product_id
        ) rev ON rev.product_id = p.id
        WHERE p.status != 'ARCHIVED'
        ORDER BY "salesCount" DESC, "ratingCount" DESC, p.views_count DESC, p.created_at DESC
        LIMIT 5
      `).catch(() => ({ rows: [] })),
      // Shop transaction totals
      query(`
        SELECT
          shop_id AS "shopId",
          COUNT(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') THEN 1 END)::int AS "totalOrders",
          COALESCE(SUM(CASE WHEN UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED') THEN COALESCE(net_amount, total_amount) ELSE 0 END), 0)::numeric AS "totalRevenue"
        FROM transactions
        WHERE shop_id IS NOT NULL
        GROUP BY shop_id
      `).catch(() => ({ rows: [] })),
      // Shop review averages
      query(`
        SELECT
          shop_id AS "shopId",
          ROUND(AVG(rating), 1)::float AS "ratingAvg",
          COUNT(id)::int AS "totalReviews"
        FROM reviews
        WHERE shop_id IS NOT NULL
        GROUP BY shop_id
      `).catch(() => ({ rows: [] })),
      // Dispute counts
      query(`
        SELECT
          COUNT(CASE WHEN status IN ('OPEN', 'SELLER_RESPONDED', 'ADMIN_REVIEW') THEN 1 END)::int AS active_disputes,
          COUNT(CASE WHEN status = 'RESOLVED' THEN 1 END)::int AS resolved_disputes,
          COUNT(*)::int AS total_disputes
        FROM disputes
      `).catch(() => ({ rows: [{ active_disputes: 0, resolved_disputes: 0, total_disputes: 0 }] })),
      // Pending withdrawals (from shop_withdrawals)
      query(`
        SELECT COUNT(*)::int AS pending_withdrawals
        FROM shop_withdrawals
        WHERE UPPER(status) = 'PENDING'
      `).catch(() => ({ rows: [{ pending_withdrawals: 0 }] })),
      // Repeat buyer retention
      query(`
        SELECT
          COUNT(*)::int AS total_buyers,
          COUNT(CASE WHEN order_cnt >= 2 THEN 1 END)::int AS repeat_buyers
        FROM (
          SELECT user_id, COUNT(*)::int AS order_cnt
          FROM transactions
          WHERE UPPER(status) IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCESS', 'DELIVERED')
            AND user_id IS NOT NULL
            AND user_id != ''
          GROUP BY user_id
        ) sub
      `).catch(() => ({ rows: [{ total_buyers: 0, repeat_buyers: 0 }] })),
    ]);

    const dbLatencyMs = Date.now() - dbStart;

    // 2. Process Users stats from Firestore
    const now = Date.now();
    const d30 = now - 30 * 24 * 60 * 60 * 1000;
    const d60 = now - 60 * 24 * 60 * 60 * 1000;

    let usersCurr30 = 0;
    let usersPrev30 = 0;
    for (const doc of fsUsers) {
      const createdRaw = parseFsTimestamp(doc.fields?.createdAt) || doc.createTime;
      const ts = createdRaw ? new Date(createdRaw).getTime() : 0;
      if (ts >= d30) usersCurr30++;
      else if (ts >= d60) usersPrev30++;
    }
    const usersGrowth = calcGrowthPct(usersCurr30, usersPrev30);

    // 3. Process Shops stats from Firestore + PG aggregations
    const shopTxMap = new Map<string, { totalOrders: number; totalRevenue: number }>();
    for (const r of shopTxRes.rows || []) {
      shopTxMap.set(r.shopId, {
        totalOrders: Number(r.totalOrders || 0),
        totalRevenue: Number(r.totalRevenue || 0),
      });
    }
    const shopRevMap = new Map<string, { ratingAvg: number; totalReviews: number }>();
    for (const r of shopReviewRes.rows || []) {
      shopRevMap.set(r.shopId, {
        ratingAvg: Number(r.ratingAvg || 0),
        totalReviews: Number(r.totalReviews || 0),
      });
    }

    let activeShopsCount = 0;
    let shopsCurr30 = 0;
    let shopsPrev30 = 0;
    const mergedShops: any[] = [];

    for (const doc of fsShops) {
      const docId = doc.name.split("/").pop();
      const f = doc.fields || {};
      const status = (parseFsString(f.status) || "ACTIVE").toUpperCase();
      if (status === "ACTIVE") activeShopsCount++;

      const createdRaw = parseFsTimestamp(f.createdAt) || doc.createTime;
      const ts = createdRaw ? new Date(createdRaw).getTime() : 0;
      if (ts >= d30) shopsCurr30++;
      else if (ts >= d60) shopsPrev30++;

      const isOfficial =
        parseFsBool(f.isOfficial) || parseFsBool(f.official) || parseFsBool(f.isOfficialStore);
      const isVerified = parseFsBool(f.isVerified) || parseFsBool(f.verified) || isOfficial;

      const txInfo = shopTxMap.get(docId) || { totalOrders: 0, totalRevenue: 0 };
      const revInfo = shopRevMap.get(docId) || { ratingAvg: 0, totalReviews: 0 };

      mergedShops.push({
        id: docId,
        name: parseFsString(f.name) || parseFsString(f.shopName) || docId,
        slug: parseFsString(f.slug) || docId,
        logoUrl: parseFsString(f.logoUrl) || parseFsString(f.logo) || parseFsString(f.photoURL) || "",
        status,
        isVerified,
        isOfficial,
        totalOrders: txInfo.totalOrders,
        totalRevenue: txInfo.totalRevenue,
        rating: revInfo.totalReviews > 0 ? revInfo.ratingAvg : 0,
        totalReviews: revInfo.totalReviews,
      });
    }

    mergedShops.sort((a, b) => b.totalOrders - a.totalOrders || b.totalRevenue - a.totalRevenue);
    const topShops = mergedShops.slice(0, 5);
    const shopsGrowth = calcGrowthPct(shopsCurr30, shopsPrev30);

    // 4. Process Transactions KPIs
    const overall = txOverallRes.rows?.[0] || {};
    const comp = txPeriodCompRes.rows?.[0] || {};
    const totalGmv = Number(overall.total_gmv || 0);
    const successOrders = Number(overall.success_orders || 0);
    const pendingOrders = Number(overall.pending_orders || 0);
    const failedOrders = Number(overall.failed_orders || 0);
    const totalTransactions = Number(overall.total_transactions || 0);

    const gmvGrowth = calcGrowthPct(Number(comp.curr_gmv || 0), Number(comp.prev_gmv || 0));
    const ordersGrowth = calcGrowthPct(Number(comp.curr_orders || 0), Number(comp.prev_orders || 0));

    const successRatePct =
      totalTransactions > 0 ? Math.round((successOrders / totalTransactions) * 1000) / 10 : 0;
    const avgOrderValue = successOrders > 0 ? Math.round(totalGmv / successOrders) : 0;

    // 5. Retention
    const retRow = retentionRes.rows?.[0] || { total_buyers: 0, repeat_buyers: 0 };
    const totalBuyers = Number(retRow.total_buyers || 0);
    const repeatBuyers = Number(retRow.repeat_buyers || 0);
    const retentionPct =
      totalBuyers > 0 ? Math.round((repeatBuyers / totalBuyers) * 1000) / 10 : 0;

    // 6. Disputes & Withdrawals
    const disputeRow = disputeRes.rows?.[0] || {};
    const activeDisputes = Number(disputeRow.active_disputes || 0);
    const totalDisputes = Number(disputeRow.total_disputes || 0);
    const resolvedDisputes = Number(disputeRow.resolved_disputes || 0);
    const pendingWithdrawals = Number(withdrawalRes.rows?.[0]?.pending_withdrawals || 0);

    // 7. Build complete continuous revenueSeries (fill missing dates/months with 0)
    const seriesMap = new Map<string, { revenue: number; orders: number }>();
    for (const row of txSeriesRes.rows || []) {
      seriesMap.set(row.bucket, {
        revenue: Number(row.revenue || 0),
        orders: Number(row.orders || 0),
      });
    }

    const revenueSeries: { key: string; label: string; revenue: number; orders: number }[] = [];
    const today = new Date();

    if (period === "30days") {
      for (let i = 29; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        const key = `${yyyy}-${mm}-${dd}`;
        const hit = seriesMap.get(key);
        revenueSeries.push({
          key,
          label: `${d.getDate()} ${MONTH_LABELS_ID[d.getMonth()]}`,
          revenue: hit?.revenue || 0,
          orders: hit?.orders || 0,
        });
      }
    } else {
      const monthsCount = period === "year" ? 12 : 6;
      for (let i = monthsCount - 1; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const key = `${yyyy}-${mm}`;
        const hit = seriesMap.get(key);
        revenueSeries.push({
          key,
          label:
            period === "year"
              ? `${MONTH_LABELS_ID[d.getMonth()]} ${String(yyyy).slice(-2)}`
              : MONTH_LABELS_ID[d.getMonth()],
          revenue: hit?.revenue || 0,
          orders: hit?.orders || 0,
        });
      }
    }

    // 8. Category breakdown
    const rawCats = categoryRes.rows || [];
    const totalCatTx = rawCats.reduce((acc: number, r: any) => acc + Number(r.tx_count || 0), 0);
    const categories = rawCats.map((r: any, idx: number) => {
      const count = Number(r.tx_count || 0);
      const volume = Number(r.total_volume || 0);
      const percent = totalCatTx > 0 ? Math.round((count / totalCatTx) * 100) : 0;
      return {
        name: r.category_name || "Lainnya",
        count,
        volume,
        percent,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      };
    });

    // 9. Top products
    const topProducts = (topProductsRes.rows || []).map((p: any) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      category: p.category || "Produk Digital",
      price: Number(p.discountPrice ?? p.price ?? 0),
      salesCount: Number(p.salesCount || 0),
      viewsCount: Number(p.viewsCount || 0),
      ratingAvg: Number(p.ratingAvg || 0),
      ratingCount: Number(p.ratingCount || 0),
      image: p.image || "",
    }));

    return NextResponse.json({
      success: true,
      period,
      updatedAt: new Date().toISOString(),
      dbLatencyMs,
      totalLatencyMs: Date.now() - startedAt,
      kpis: {
        totalUsers: fsUsers.length,
        usersCurr30,
        usersGrowth,
        totalShops: fsShops.length,
        activeShops: activeShopsCount,
        shopsCurr30,
        shopsGrowth,
        totalGmv,
        gmvCurr30: Number(comp.curr_gmv || 0),
        gmvGrowth,
        successOrders,
        pendingOrders,
        failedOrders,
        totalTransactions,
        ordersGrowth,
        successRatePct,
        avgOrderValue,
        totalBuyers,
        repeatBuyers,
        retentionPct,
        activeDisputes,
        resolvedDisputes,
        totalDisputes,
        pendingWithdrawals,
      },
      revenueSeries,
      categories,
      topProducts,
      topShops,
    });
  } catch (err: any) {
    console.error("[ADMIN ANALYTICS API ERROR]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Gagal memuat analitik platform." },
      { status: 500 }
    );
  }
}
