export interface BannerVisibilityConfig {
  desktop?: Record<string, boolean>;
  mobile?: Record<string, boolean>;
}

export const DESKTOP_BANNER_ITEMS = [
  {
    id: "slide-emerald",
    label: "Produk Digital Terbaik",
    description: "Banner utama tema hijau emerald dengan 3 produk populer.",
    mascot: "/assets/mascot/laptop-thumbs-up.png",
  },
  {
    id: "slide-flash",
    label: "Flash Sale Kilat",
    description: "Hanya muncul otomatis jika sedang ada produk Flash Sale aktif.",
    mascot: "/assets/mascot/power-up-hype.png",
    requiresFlashSale: true,
  },
  {
    id: "slide-sponsored",
    label: "Produk Pilihan & Bersponsor",
    description: "Hanya muncul otomatis jika sedang ada produk Bersponsor aktif.",
    mascot: "/assets/mascot/pointing-you.png",
  },
  {
    id: "slide-official",
    label: "Official Store & Escrow",
    description: "Banner ungu khusus menampilkan produk dari toko Official Store.",
    mascot: "/assets/mascot/cool-shades-folded-sparkle.png",
  },
  {
    id: "slide-topup",
    label: "Top Up Game, Pulsa & E-Wallet",
    description: "Banner biru menampilkan shortcut layanan Top Up 1 detik.",
    mascot: "/assets/mascot/jumping-joy.png",
  },
] as const;

export const MOBILE_BANNER_ITEMS = [
  {
    id: "banner-main",
    label: "Banner Utama (Main Promo)",
    imageUrl: "/assets/banner/banner.png",
  },
  {
    id: "banner-1",
    label: "Banner Promo 1",
    imageUrl: "/assets/banner/banner1.png",
  },
  {
    id: "banner-2",
    label: "Banner Promo 2",
    imageUrl: "/assets/banner/banner2.png",
  },
  {
    id: "banner-3",
    label: "Banner Promo 3",
    imageUrl: "/assets/banner/banner3.png",
  },
] as const;
