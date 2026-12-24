"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Store,
  ShoppingBag,
  ShieldAlert,
  Settings,
  BarChart3,
  ArrowLeft,
  ChevronRight,
  Database,
  History,
  ShieldCheck,
  Percent,
  Coins,
  MessageSquare,
  CreditCard,
  Zap,
  Layers,
  Settings2,
  Award,
  Image as ImageIcon,
  Sparkles,
  Palette,
  TrendingUp,
  Mail,
  Crown,
  Wallet,
  HardDrive,
  Headset,
  Megaphone
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  useSidebar
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { useUser } from "@/firebase";

export function AdminSidebar() {
  const pathname = usePathname();
  const { user } = useUser();
  const { state } = useSidebar();

  const adminGroups = [
    {
      label: "Platform Overview",
      items: [
        { label: "Dashboard", icon: LayoutDashboard, href: "/admin" },
        { label: "Analitik Platform", icon: BarChart3, href: "/admin/analytics" },
      ]
    },
    {
      label: "Management",
      items: [
        { label: "Manajemen User", icon: Users, href: "/admin/users" },
        { label: "Daftar Toko", icon: Store, href: "/admin/shops" },
        { label: "Katalog Produk", icon: Database, href: "/admin/products" },
        { label: "Iklan Bersponsor", icon: Megaphone, href: "/admin/ads" },
        { label: "Resolusi Dispute", icon: ShieldAlert, href: "/admin/disputes" },
        { label: "Live Chat Support", icon: Headset, href: "/admin/support" },
      ]
    },
    {
      label: "Finance & Integrations",
      items: [
        { label: "Verifikasi Top Up", icon: Wallet, href: "/admin/topup" },
        { label: "Penarikan Dana", icon: CreditCard, href: "/admin/withdrawals" },
        { label: "Semua Transaksi", icon: ShoppingBag, href: "/admin/transactions" },
        { label: "Paket & Komisi", icon: Crown, href: "/admin/subscription" },
      ]
    },
    {
      label: "Xendit",
      items: [
        { label: "Config", icon: Settings2, href: "/admin/xendit/config" },
        { label: "Payment Channels", icon: CreditCard, href: "/admin/xendit/channels" },
      ]
    },
    {
      label: "DigiFlazz",
      items: [
        { label: "Catalog", icon: Layers, href: "/admin/digiflazz/catalog" },
        { label: "Markup", icon: TrendingUp, href: "/admin/digiflazz/markup" },
        { label: "Config", icon: Settings2, href: "/admin/digiflazz/config" },
        { label: "Gallery", icon: Palette, href: "/admin/digiflazz/visuals" },
      ]
    },
    {
      label: "Gallery",
      items: [
        { label: "Badge", icon: Award, href: "/admin/gallery/badge" },
        { label: "Banner", icon: ImageIcon, href: "/admin/gallery/banner" },
        { label: "Icon", icon: Sparkles, href: "/admin/gallery/icon" },
        { label: "Background", icon: Palette, href: "/admin/gallery/background" },
      ]
    },
    {
      label: "System",
      items: [
        { label: "Email Business", icon: Mail, href: "/email" },
        { label: "Bot WhatsApp", icon: MessageSquare, href: "/admin/wa-bot" },
        { label: "Pengaturan", icon: Settings, href: "/admin/settings" },
      ]
    }
  ];

  return (
    <Sidebar collapsible="icon" className="border-r border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#0A0A0A]">
      <SidebarHeader className="p-3.5 border-b border-border/60 dark:border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#00AA5B] text-white shrink-0 shadow-xs">
            <ShieldCheck className="h-4 w-4" />
          </div>
          {state !== "collapsed" && (
            <div className="flex flex-col overflow-hidden">
              <span className="text-[10px] font-bold text-[#00AA5B] uppercase tracking-wider leading-none">
                Admin Control
              </span>
              <span className="text-sm font-headline font-bold tracking-tight text-foreground truncate mt-0.5">
                MarketPointID
              </span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-0 py-1.5">
        {adminGroups.map((group) => (
          <SidebarGroup key={group.label} className="py-1.5">
            <SidebarGroupLabel className="px-3 text-[10px] font-bold text-muted-foreground/60 uppercase tracking-widest">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const isActive = pathname === item.href || (item.href !== "/admin" && pathname.startsWith(item.href));

                  return (
                    <SidebarMenuItem key={item.label}>
                      <SidebarMenuButton asChild isActive={isActive} tooltip={item.label}>
                        <Link
                          href={item.href}
                          className={cn(
                            "flex items-center gap-2.5 px-3 py-2 rounded-xl transition-colors",
                            isActive
                              ? "text-[#00AA5B] bg-[#00AA5B]/10 font-semibold"
                              : "text-muted-foreground hover:text-foreground hover:bg-neutral-100/80 dark:hover:bg-white/[0.05]"
                          )}
                        >
                          <item.icon className={cn("h-4 w-4 shrink-0", isActive && "text-[#00AA5B]")} />
                          <span className="text-xs font-medium">{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="p-3 border-t border-border/60 dark:border-white/[0.06]">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Ke Halaman Pasar">
              <Link
                href="/"
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-neutral-100/80 dark:hover:bg-white/[0.05] transition-colors"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span className="text-xs font-medium">Halaman Utama</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>

        {state !== "collapsed" ? (
          <Link
            href="/admin/storage"
            className={cn(
              "mt-2.5 p-2.5 rounded-xl border flex items-center gap-2.5 transition-colors",
              pathname.startsWith("/admin/storage")
                ? "bg-[#00AA5B]/10 border-[#00AA5B]/30 text-[#00AA5B]"
                : "bg-neutral-50 dark:bg-[#141414] border-border/70 dark:border-white/[0.08] hover:border-[#00AA5B]/40"
            )}
          >
            <div className="h-8 w-8 rounded-lg bg-[#00AA5B]/15 border border-[#00AA5B]/25 flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4 text-[#00AA5B]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground truncate leading-tight">
                Storage
              </p>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                VPS · PostgreSQL · R2
              </p>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60 shrink-0" />
          </Link>
        ) : (
          <SidebarMenu className="mt-1">
            <SidebarMenuItem>
              <SidebarMenuButton asChild isActive={pathname.startsWith("/admin/storage")} tooltip="Storage">
                <Link
                  href="/admin/storage"
                  className={cn(
                    "flex items-center justify-center p-2 rounded-xl transition-colors",
                    pathname.startsWith("/admin/storage")
                      ? "text-[#00AA5B] bg-[#00AA5B]/10"
                      : "text-muted-foreground hover:text-foreground hover:bg-neutral-100/80 dark:hover:bg-white/[0.05]"
                  )}
                >
                  <HardDrive className="h-4 w-4 shrink-0" />
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
