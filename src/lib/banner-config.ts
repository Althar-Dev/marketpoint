export type BannerCardSource =
  | "popular"
  | "flash_sale"
  | "sponsored"
  | "official"
  | "topup"
  | "none";

export type BannerFontFamily =
  | "default"
  | "jakarta"
  | "poppins"
  | "montserrat"
  | "inter"
  | "serif"
  | "mono";

export type BannerButtonRadius = "rounded-lg" | "rounded-xl" | "rounded-full";

export interface CustomBannerSlideConfig {
  id: string;
  enabled?: boolean;
  isCustom?: boolean;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  mascotUrl?: string;
  showMascot?: boolean;
  bgFrom?: string;
  bgVia?: string;
  bgTo?: string;
  bgImageUrl?: string;
  titleColor?: string;
  subtitleColor?: string;
  ctaBgColor?: string;
  ctaTextColor?: string;
  ctaRadius?: BannerButtonRadius;
  fontFamily?: BannerFontFamily;
  cardSource?: BannerCardSource;
  requiresFlashSale?: boolean;
  requiresSponsored?: boolean;
  sortOrder?: number;
}

export interface BannerVisibilityConfig {
  desktop?: Record<string, boolean>;
  mobile?: Record<string, boolean>;
  customSlides?: CustomBannerSlideConfig[];
}

export const BANNER_FONT_OPTIONS: Array<{
  value: BannerFontFamily;
  label: string;
  cssFamily: string;
}> = [
  { value: "default", label: "Default (Sistem)", cssFamily: "inherit" },
  {
    value: "jakarta",
    label: "Plus Jakarta Sans",
    cssFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    value: "poppins",
    label: "Poppins (Modern)",
    cssFamily: "'Poppins', system-ui, sans-serif",
  },
  {
    value: "montserrat",
    label: "Montserrat (Bold Promo)",
    cssFamily: "'Montserrat', system-ui, sans-serif",
  },
  {
    value: "inter",
    label: "Inter (Clean)",
    cssFamily: "'Inter', system-ui, sans-serif",
  },
  {
    value: "serif",
    label: "Georgia Serif (Elegan)",
    cssFamily: "Georgia, 'Times New Roman', serif",
  },
  {
    value: "mono",
    label: "Monospace (Tech / Dev)",
    cssFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  },
];

export function resolveBannerFontStack(font?: BannerFontFamily): string {
  const found = BANNER_FONT_OPTIONS.find((f) => f.value === font);
  return found ? found.cssFamily : "inherit";
}

export const BANNER_GRADIENT_PRESETS = [
  { name: "Emerald", from: "#046C3C", via: "#009E54", to: "#057A45", ctaText: "#047857" },
  { name: "Flash Merah", from: "#C8144E", via: "#FF385C", to: "#FF7A18", ctaText: "#D91656" },
  { name: "Amber Sponsor", from: "#B45309", via: "#D97706", to: "#F59E0B", ctaText: "#B45309" },
  { name: "Ungu Official", from: "#3B0FA8", via: "#4F1DC7", to: "#5B21B6", ctaText: "#4F1DC7" },
  { name: "Biru Top Up", from: "#1E40AF", via: "#2563EB", to: "#0284C7", ctaText: "#1D4ED8" },
  { name: "Midnight Dark", from: "#0F172A", via: "#1E293B", to: "#334155", ctaText: "#0F172A" },
  { name: "Teal Ocean", from: "#0F766E", via: "#0D9488", to: "#06B6D4", ctaText: "#0F766E" },
  { name: "Sunset Pink", from: "#9D174D", via: "#DB2777", to: "#F43F5E", ctaText: "#BE185D" },
] as const;

export const BUILTIN_MASCOT_OPTIONS = [
  { label: "Laptop Thumbs Up", url: "/assets/mascot/laptop-thumbs-up.png" },
  { label: "Laptop Typing", url: "/assets/mascot/laptop-typing.png" },
  { label: "Power Up Hype", url: "/assets/mascot/power-up-hype.png" },
  { label: "Pointing You", url: "/assets/mascot/pointing-you.png" },
  { label: "Cool Shades Sparkle", url: "/assets/mascot/cool-shades-folded-sparkle.png" },
  { label: "Cool Shades Folded", url: "/assets/mascot/cool-shades-folded.png" },
  { label: "Cool Shades Adjust", url: "/assets/mascot/cool-shades-adjust.png" },
  { label: "Cool Shades Lean", url: "/assets/mascot/cool-shades-lean.png" },
  { label: "Confident Folded", url: "/assets/mascot/confident-folded.png" },
  { label: "Jumping Joy", url: "/assets/mascot/jumping-joy.png" },
  { label: "Jumping Fist Pump", url: "/assets/mascot/jumping-fist-pump.png" },
  { label: "Jumping Victory", url: "/assets/mascot/jumping-victory.png" },
  { label: "Excited Cheer", url: "/assets/mascot/excited-cheer.png" },
  { label: "Thumbs Up Happy", url: "/assets/mascot/thumbs-up-happy.png" },
  { label: "Welcome Present", url: "/assets/mascot/welcome-present.png" },
  { label: "Sitting Chill", url: "/assets/mascot/sitting-chill.png" },
  { label: "Sitting Hugging Bag", url: "/assets/mascot/sitting-hugging-bag.png" },
  { label: "Thinking Green", url: "/assets/mascot/thinking-green.png" },
  { label: "Thinking Yellow", url: "/assets/mascot/thinking-yellow.png" },
] as const;

export const DEFAULT_BANNER_SLIDES: CustomBannerSlideConfig[] = [
  {
    id: "slide-emerald",
    enabled: true,
    isCustom: false,
    title: "Produk digital terbaik, mulai {cheapestPrice}",
    subtitle: "Bandingkan harga dari banyak penjual terverifikasi & kirim otomatis.",
    ctaLabel: "Lihat semua promo",
    ctaHref: "/deals",
    mascotUrl: "/assets/mascot/laptop-thumbs-up.png",
    showMascot: true,
    bgFrom: "#046C3C",
    bgVia: "#009E54",
    bgTo: "#057A45",
    titleColor: "#FFFFFF",
    subtitleColor: "rgba(255,255,255,0.88)",
    ctaBgColor: "#FFFFFF",
    ctaTextColor: "#047857",
    ctaRadius: "rounded-xl",
    fontFamily: "default",
    cardSource: "popular",
    sortOrder: 0,
  },
  {
    id: "slide-flash",
    enabled: true,
    isCustom: false,
    title: "Flash Sale Kilat, Hemat Hingga 90%",
    subtitle: "Kuota promo terbatas tiap hari — langsung dikirim otomatis 24/7.",
    ctaLabel: "Buru Flash Sale",
    ctaHref: "/deals",
    mascotUrl: "/assets/mascot/power-up-hype.png",
    showMascot: true,
    bgFrom: "#C8144E",
    bgVia: "#FF385C",
    bgTo: "#FF7A18",
    titleColor: "#FFFFFF",
    subtitleColor: "rgba(255,255,255,0.88)",
    ctaBgColor: "#FFFFFF",
    ctaTextColor: "#D91656",
    ctaRadius: "rounded-xl",
    fontFamily: "default",
    cardSource: "flash_sale",
    requiresFlashSale: true,
    sortOrder: 1,
  },
  {
    id: "slide-sponsored",
    enabled: true,
    isCustom: false,
    title: "Produk Pilihan & Bersponsor",
    subtitle: "Rekomendasi produk digital unggulan dari penjual pilihan di MarketPointID.",
    ctaLabel: "Jelajahi Produk",
    ctaHref: "/search",
    mascotUrl: "/assets/mascot/pointing-you.png",
    showMascot: true,
    bgFrom: "#B45309",
    bgVia: "#D97706",
    bgTo: "#F59E0B",
    titleColor: "#FFFFFF",
    subtitleColor: "rgba(255,255,255,0.9)",
    ctaBgColor: "#FFFFFF",
    ctaTextColor: "#B45309",
    ctaRadius: "rounded-xl",
    fontFamily: "default",
    cardSource: "sponsored",
    requiresSponsored: true,
    sortOrder: 2,
  },
  {
    id: "slide-official",
    enabled: true,
    isCustom: false,
    title: "Official Store & Garansi Escrow Aman",
    subtitle: "Transaksi produk digital original dilindungi sistem Escrow MarketPointID.",
    ctaLabel: "Jelajahi Official",
    ctaHref: "/official",
    mascotUrl: "/assets/mascot/cool-shades-folded-sparkle.png",
    showMascot: true,
    bgFrom: "#3B0FA8",
    bgVia: "#4F1DC7",
    bgTo: "#5B21B6",
    titleColor: "#FFFFFF",
    subtitleColor: "rgba(255,255,255,0.88)",
    ctaBgColor: "#FFFFFF",
    ctaTextColor: "#4F1DC7",
    ctaRadius: "rounded-xl",
    fontFamily: "default",
    cardSource: "official",
    sortOrder: 3,
  },
  {
    id: "slide-topup",
    enabled: true,
    isCustom: false,
    title: "Top Up Game, Pulsa & E-Wallet 1 Detik",
    subtitle: "Harga hemat langsung dari server otomatis tanpa biaya tersembunyi.",
    ctaLabel: "Top Up Sekarang",
    ctaHref: "/topup",
    mascotUrl: "/assets/mascot/jumping-joy.png",
    showMascot: true,
    bgFrom: "#1E40AF",
    bgVia: "#2563EB",
    bgTo: "#0284C7",
    titleColor: "#FFFFFF",
    subtitleColor: "rgba(255,255,255,0.88)",
    ctaBgColor: "#FFFFFF",
    ctaTextColor: "#1D4ED8",
    ctaRadius: "rounded-xl",
    fontFamily: "default",
    cardSource: "topup",
    sortOrder: 4,
  },
];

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
