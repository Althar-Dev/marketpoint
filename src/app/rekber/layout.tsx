import type { Metadata } from "next";
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGES, DEFAULT_OG_IMAGE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: {
    absolute: "Sistem Rekber (Escrow) MarketPointID",
  },
  description:
    "Pelajari cara kerja sistem rekening bersama (rekber/escrow) otomatis MarketPointID yang melindungi dana pembeli dan menjamin pembayaran penjual secara transparan.",
  alternates: {
    canonical: `${SITE_URL}/rekber`,
  },
  openGraph: {
    title: "Sistem Rekber (Escrow) MarketPointID | Transaksi Digital 100% Aman",
    description:
      "Dana pembayaran ditahan sistem rekber MarketPointID hingga produk diterima dan dikonfirmasi pembeli.",
    url: `${SITE_URL}/rekber`,
    siteName: SITE_NAME,
    locale: "id_ID",
    type: "website",
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: "summary",
    title: "Sistem Rekber (Escrow) MarketPointID",
    description:
      "Transaksi produk digital lebih aman dengan sistem rekening bersama otomatis di MarketPointID.",
    images: [DEFAULT_OG_IMAGE_URL],
  },
};

export default function RekberLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
