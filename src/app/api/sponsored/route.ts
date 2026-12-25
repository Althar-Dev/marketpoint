import { NextResponse } from "next/server";
import {
  getSponsoredPackages,
  getSponsoredPackageById,
  upsertSponsoredPackage,
  deleteSponsoredPackage,
  getSponsoredCampaigns,
  getSponsoredCampaignById,
  createOrExtendSponsoredCampaign,
  updateSponsoredCampaignStatus,
  deleteSponsoredCampaign,
} from "@/lib/database/sponsored-db";
import { deductUserBalance, addUserBalance } from "@/lib/database/balance";
import { getProductById } from "@/lib/database/product";
import {
  extractBearerToken,
  verifyFirebaseIdToken,
  verifyAdminRequest,
  verifyShopAuthorization,
} from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode");
    const shopId = searchParams.get("shopId");

    // Admin overview: all packages + all campaigns + summary stats
    if (mode === "admin") {
      const adminAuth = await verifyAdminRequest(req);
      if (!adminAuth.authorized) {
        return NextResponse.json(
          { success: false, error: adminAuth.error || "Akses admin diperlukan." },
          { status: 403 }
        );
      }

      const [packages, campaigns] = await Promise.all([
        getSponsoredPackages(true),
        getSponsoredCampaigns({ limit: 200 }),
      ]);

      const activeCount = campaigns.filter((c) => c.effectiveStatus === "ACTIVE").length;
      const totalRevenue = campaigns.reduce((sum, c) => sum + Number(c.pricePaid || 0), 0);
      const totalImpressions = campaigns.reduce((sum, c) => sum + Number(c.impressions || 0), 0);
      const totalClicks = campaigns.reduce((sum, c) => sum + Number(c.clicks || 0), 0);

      return NextResponse.json({
        success: true,
        packages,
        campaigns,
        stats: {
          activeCount,
          totalCampaigns: campaigns.length,
          totalRevenue,
          totalImpressions,
          totalClicks,
        },
      });
    }

    // Seller shop overview: active packages + this shop's campaigns
    if (shopId) {
      const token = extractBearerToken(req);
      if (!token) {
        return NextResponse.json(
          { success: false, error: "Autentikasi diperlukan." },
          { status: 401 }
        );
      }
      const auth = await verifyFirebaseIdToken(token);
      if (!auth.valid || !auth.uid) {
        return NextResponse.json(
          { success: false, error: auth.error || "Token tidak valid." },
          { status: 401 }
        );
      }
      if (!auth.isAdmin) {
        const access = await verifyShopAuthorization(auth.uid, shopId, "products", token);
        if (!access.authorized) {
          return NextResponse.json(
            { success: false, error: "Anda tidak memiliki akses ke toko ini." },
            { status: 403 }
          );
        }
      }

      const [packages, campaigns] = await Promise.all([
        getSponsoredPackages(false),
        getSponsoredCampaigns({ shopId, limit: 100 }),
      ]);

      return NextResponse.json({
        success: true,
        packages,
        campaigns,
      });
    }

    // Public: active packages only
    const packages = await getSponsoredPackages(false);
    return NextResponse.json({ success: true, packages });
  } catch (error: any) {
    console.error("[API SPONSORED GET ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Gagal memuat data iklan bersponsor." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "purchase");

    // 1. Admin: Create or update duration package
    if (action === "upsert_package") {
      const adminAuth = await verifyAdminRequest(req);
      if (!adminAuth.authorized) {
        return NextResponse.json(
          { success: false, error: adminAuth.error || "Akses admin diperlukan." },
          { status: 403 }
        );
      }
      if (!body.name || !body.durationDays) {
        return NextResponse.json(
          { success: false, error: "Nama paket dan durasi hari wajib diisi." },
          { status: 400 }
        );
      }
      const pkg = await upsertSponsoredPackage({
        id: body.id,
        name: String(body.name),
        description: String(body.description || ""),
        durationDays: Number(body.durationDays),
        price: Number(body.price || 0),
        badgeText: body.badgeText || null,
        sortOrder: Number(body.sortOrder || 0),
        isActive: body.isActive !== false,
      });
      return NextResponse.json({ success: true, package: pkg });
    }

    // 2. Admin: Grant manual / free sponsored slot to any product
    if (action === "manual_sponsor") {
      const adminAuth = await verifyAdminRequest(req);
      if (!adminAuth.authorized || !adminAuth.uid) {
        return NextResponse.json(
          { success: false, error: adminAuth.error || "Akses admin diperlukan." },
          { status: 403 }
        );
      }
      const productId = String(body.productId || "").trim();
      const durationDays = Math.max(1, Number(body.durationDays || 7));
      if (!productId) {
        return NextResponse.json(
          { success: false, error: "Produk wajib dipilih." },
          { status: 400 }
        );
      }
      const product = await getProductById(productId);
      if (!product) {
        return NextResponse.json(
          { success: false, error: "Produk tidak ditemukan." },
          { status: 404 }
        );
      }

      const result = await createOrExtendSponsoredCampaign({
        productId: String(product.id),
        variantName: body.variantName ? String(body.variantName).trim() : null,
        shopId: String(product.shopId || ""),
        userId: adminAuth.uid,
        packageId: null,
        packageName: body.packageName?.trim() || `Sponsor Manual (${durationDays} Hari)`,
        durationDays,
        pricePaid: 0,
        isManual: true,
        notes: body.notes || "Diaktifkan manual oleh Admin",
      });

      return NextResponse.json({
        success: true,
        ...result,
        message: result.extended
          ? `Durasi sponsor produk berhasil diperpanjang +${durationDays} hari.`
          : `Produk berhasil disponsori selama ${durationDays} hari.`,
      });
    }

    // 3. Seller: Purchase or extend duration package using PostgreSQL wallet balance
    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json(
        { success: false, error: "Autentikasi diperlukan." },
        { status: 401 }
      );
    }
    const auth = await verifyFirebaseIdToken(token);
    if (!auth.valid || !auth.uid) {
      return NextResponse.json(
        { success: false, error: auth.error || "Token autentikasi tidak valid." },
        { status: 401 }
      );
    }

    const productId = String(body.productId || "").trim();
    const variantName = body.variantName ? String(body.variantName).trim() : null;
    const shopId = String(body.shopId || "").trim();
    const packageId = String(body.packageId || "").trim();

    if (!productId || !shopId || !packageId) {
      return NextResponse.json(
        { success: false, error: "Produk, toko, dan paket durasi wajib dipilih." },
        { status: 400 }
      );
    }

    if (!auth.isAdmin) {
      const access = await verifyShopAuthorization(auth.uid, shopId, "products", token);
      if (!access.authorized) {
        return NextResponse.json(
          { success: false, error: "Anda tidak memiliki izin mengelola promosi toko ini." },
          { status: 403 }
        );
      }
    }

    const [pkg, product] = await Promise.all([
      getSponsoredPackageById(packageId),
      getProductById(productId),
    ]);

    if (!pkg || !pkg.isActive) {
      return NextResponse.json(
        { success: false, error: "Paket durasi tidak ditemukan atau sedang nonaktif." },
        { status: 404 }
      );
    }
    if (!product) {
      return NextResponse.json(
        { success: false, error: "Produk tidak ditemukan." },
        { status: 404 }
      );
    }
    if (String(product.shopId || "") !== shopId && !auth.isAdmin) {
      return NextResponse.json(
        { success: false, error: "Produk tidak termasuk dalam toko ini." },
        { status: 403 }
      );
    }

    // Atomically deduct user wallet balance
    let remainingBalance: number | undefined = undefined;
    if (pkg.price > 0) {
      const deduction = await deductUserBalance(auth.uid, pkg.price);
      if (!deduction.success) {
        return NextResponse.json(
          {
            success: false,
            error: deduction.message || "Saldo Anda tidak mencukupi untuk membeli paket ini.",
            balance: deduction.balance,
          },
          { status: 400 }
        );
      }
      remainingBalance = deduction.balance;
    }

    try {
      const result = await createOrExtendSponsoredCampaign({
        productId: String(product.id),
        variantName,
        shopId,
        userId: auth.uid,
        packageId: pkg.id,
        packageName: pkg.name,
        durationDays: pkg.durationDays,
        pricePaid: pkg.price,
        isManual: false,
      });

      import("@/lib/database/notification-db")
        .then(({ createUserNotification }) =>
          createUserNotification({
            userId: auth.uid!,
            category: "TRANSACTION",
            type: "PAYMENT",
            title: result.extended ? "Iklan Bersponsor Diperpanjang!" : "Iklan Bersponsor Aktif!",
            message: `Paket ${pkg.name} (${pkg.durationDays} hari) untuk "${product.title}"${variantName ? ` (${variantName})` : ""} kini aktif.`,
            href: "/my-shop/ads",
          })
        )
        .catch(() => {});

      return NextResponse.json({
        success: true,
        ...result,
        balance: remainingBalance,
        message: result.extended
          ? `Promosi diperpanjang +${pkg.durationDays} hari! Produk Anda tetap tampil di posisi Bersponsor.`
          : `Selamat! Produk Anda kini aktif Bersponsor selama ${pkg.durationDays} hari.`,
      });
    } catch (campaignErr: any) {
      // Rollback balance if DB insert fails
      if (pkg.price > 0) {
        await addUserBalance(auth.uid, pkg.price).catch(() => {});
      }
      throw campaignErr;
    }
  } catch (error: any) {
    console.error("[API SPONSORED POST ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Gagal memproses promosi bersponsor." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const campaignId = String(body.campaignId || "").trim();
    const status = String(body.status || "").toUpperCase() as "ACTIVE" | "PAUSED" | "EXPIRED";

    if (!campaignId || !["ACTIVE", "PAUSED", "EXPIRED"].includes(status)) {
      return NextResponse.json(
        { success: false, error: "ID kampanye dan status valid (ACTIVE/PAUSED/EXPIRED) diperlukan." },
        { status: 400 }
      );
    }

    const token = extractBearerToken(req);
    if (!token) {
      return NextResponse.json({ success: false, error: "Autentikasi diperlukan." }, { status: 401 });
    }
    const auth = await verifyFirebaseIdToken(token);
    if (!auth.valid || !auth.uid) {
      return NextResponse.json({ success: false, error: "Token tidak valid." }, { status: 401 });
    }

    const existing = await getSponsoredCampaignById(campaignId);
    if (!existing) {
      return NextResponse.json({ success: false, error: "Kampanye tidak ditemukan." }, { status: 404 });
    }

    if (!auth.isAdmin) {
      const access = await verifyShopAuthorization(auth.uid, existing.shopId, "products", token);
      if (!access.authorized) {
        return NextResponse.json(
          { success: false, error: "Anda tidak memiliki izin mengubah status kampanye ini." },
          { status: 403 }
        );
      }
    }

    const updated = await updateSponsoredCampaignStatus(campaignId, status);
    return NextResponse.json({ success: true, campaign: updated });
  } catch (error: any) {
    console.error("[API SPONSORED PATCH ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Gagal mengubah status kampanye." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const adminAuth = await verifyAdminRequest(req);
    if (!adminAuth.authorized) {
      return NextResponse.json(
        { success: false, error: adminAuth.error || "Akses admin diperlukan." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") || "campaign";
    const id = searchParams.get("id") || "";

    if (!id) {
      return NextResponse.json({ success: false, error: "Parameter id diperlukan." }, { status: 400 });
    }

    if (type === "package") {
      const deleted = await deleteSponsoredPackage(id);
      return NextResponse.json({ success: true, deleted });
    }

    const deleted = await deleteSponsoredCampaign(id);
    return NextResponse.json({ success: true, deleted });
  } catch (error: any) {
    console.error("[API SPONSORED DELETE ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Gagal menghapus data." },
      { status: 500 }
    );
  }
}
