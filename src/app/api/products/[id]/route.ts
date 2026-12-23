import { NextResponse } from "next/server";
import { getProductById } from "@/lib/database/product";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID Produk diperlukan" },
        { status: 400 }
      );
    }

    const product = await getProductById(id);
    if (!product) {
      return NextResponse.json(
        { success: false, error: "Produk tidak ditemukan" },
        { status: 404 }
      );
    }

    const sanitizeProduct = (p: any) => {
      if (!p) return p;
      const safe = { ...p, files: [], licenseKeys: [] };
      if (safe.attributes && typeof safe.attributes === "object") {
        const safeAttrs = { ...safe.attributes };
        if (Array.isArray(safeAttrs.variants)) {
          safeAttrs.variants = safeAttrs.variants.map((v: any) => {
            if (!v || typeof v !== "object") return v;
            const { fileUrl, downloadUrl, filePath, key, licenseKeys, licenseKeysText, ...cleanVariant } = v;
            return cleanVariant;
          });
        }
        safe.attributes = safeAttrs;
      }
      return safe;
    };

    return NextResponse.json({ success: true, product: sanitizeProduct(product) });
  } catch (error: any) {
    console.error("Error fetching product by id param:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}
