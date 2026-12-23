import { NextResponse } from "next/server";
import { query } from "@/lib/database/db";
import { verifyAdminRequest } from "@/lib/server-auth";
import {
  initCatalogDb,
  getDigiFlazzMarkupData,
  saveDigiFlazzMarkupData,
  DigiFlazzMarkupConfig,
  DEFAULT_MARKUP_CONFIG,
  calculateMarkupPrice,
} from "@/lib/database/catalog-db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const searchQuery = searchParams.get("search");
    const categoryParam = searchParams.get("category");
    const brandParam = searchParams.get("brand");

    await initCatalogDb();

    // If dedicated product query by search, category, or brand
    if (searchQuery !== null || categoryParam !== null || brandParam !== null) {
      let sql = `SELECT buyer_sku_code, product_name, category, brand, price, admin FROM digiflazz_catalog WHERE buyer_product_status = 1`;
      const params: any[] = [];

      if (categoryParam) {
        params.push(categoryParam);
        sql += ` AND category = $${params.length}`;
      }
      if (brandParam) {
        params.push(brandParam);
        sql += ` AND brand = $${params.length}`;
      }
      if (searchQuery) {
        params.push(`%${searchQuery.trim()}%`);
        const idx = params.length;
        sql += ` AND (product_name ILIKE $${idx} OR buyer_sku_code ILIKE $${idx} OR brand ILIKE $${idx})`;
      }

      sql += ` ORDER BY brand ASC, price ASC LIMIT 400`;

      const res = await query(sql, params).catch(() => ({ rows: [] }));
      return NextResponse.json({
        success: true,
        products: res.rows || [],
      });
    }

    const config = await getDigiFlazzMarkupData();

    // Fetch distinct categories and brands for easy selection in admin UI
    const [catRes, brandRes, initProdRes, sampleRes] = await Promise.all([
      query(
        `SELECT DISTINCT category FROM digiflazz_catalog WHERE category IS NOT NULL AND category != '' ORDER BY category ASC`
      ).catch(() => ({ rows: [] })),
      query(
        `SELECT brand, category, COUNT(*)::int as count FROM digiflazz_catalog WHERE brand IS NOT NULL AND brand != '' GROUP BY brand, category ORDER BY brand ASC`
      ).catch(() => ({ rows: [] })),
      query(
        `SELECT buyer_sku_code, product_name, category, brand, price, admin 
         FROM digiflazz_catalog 
         WHERE buyer_product_status = 1 
         ORDER BY price ASC 
         LIMIT 60`
      ).catch(() => ({ rows: [] })),
      query(
        `SELECT buyer_sku_code, product_name, category, brand, price, admin FROM digiflazz_catalog WHERE buyer_product_status = 1 AND seller_product_status = 1 ORDER BY RANDOM() LIMIT 8`
      ).catch(() => ({ rows: [] })),
    ]);

    const categories = (catRes.rows || []).map((r: any) => r.category);
    const brands = (brandRes.rows || []).map((r: any) => ({
      brand: r.brand,
      category: r.category || "",
      count: Number(r.count || 0),
    }));
    const initialProducts = initProdRes.rows || [];
    const samples = sampleRes.rows || [];

    // Calculate sample pricing with current config
    const sampleCalculations = samples.map((item) => {
      const base = item.price || item.admin || 0;
      const calc = calculateMarkupPrice(base, item.category, item.brand, config, item.buyer_sku_code);
      return {
        ...item,
        basePrice: base,
        markupAmount: calc.markupAmount,
        sellingPrice: calc.finalPrice,
        ruleApplied: calc.ruleApplied,
      };
    });

    return NextResponse.json({
      success: true,
      config: config || DEFAULT_MARKUP_CONFIG,
      categories,
      brands,
      products: initialProducts,
      sampleCalculations,
    });
  } catch (error: any) {
    console.error("GET Markup API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memuat konfigurasi markup" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyAdminRequest(req);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error || "Akses ditolak. Memerlukan otoritas Administrator." },
      { status: 403 }
    );
  }
  try {
    const body = await req.json();
    const config: DigiFlazzMarkupConfig = body.config;

    if (!config || !config.global) {
      return NextResponse.json(
        { success: false, error: "Konfigurasi markup tidak valid" },
        { status: 400 }
      );
    }

    await saveDigiFlazzMarkupData(config);

    return NextResponse.json({
      success: true,
      message: "Pengaturan markup DigiFlazz berhasil disimpan",
      config,
    });
  } catch (error: any) {
    console.error("POST Markup API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal menyimpan konfigurasi markup" },
      { status: 500 }
    );
  }
}
