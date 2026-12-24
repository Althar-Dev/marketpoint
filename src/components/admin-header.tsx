"use client";

import * as React from "react";
import {
  ChevronDown,
  PanelLeft,
  User as UserIcon,
  LogOut,
  Settings,
  ShieldCheck,
  Sun,
  Moon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUser, useAuth, useFirestore, useDoc, useMemoFirebase } from "@/firebase";
import { doc } from "firebase/firestore";
import { useSidebar } from "@/components/ui/sidebar";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { getStoredTheme, applyThemeToDocument } from "@/lib/theme";

export function AdminHeader() {
  const { user } = useUser();
  const auth = useAuth();
  const db = useFirestore();
  const { toggleSidebar } = useSidebar();
  const pathname = usePathname();
  const [isDark, setIsDark] = React.useState(false);

  React.useEffect(() => {
    const syncTheme = () => {
      const hasDark = document.documentElement.classList.contains("dark");
      setIsDark(hasDark);
    };
    syncTheme();
    const stored = getStoredTheme();
    if (stored === "dark") setIsDark(true);
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const handleToggleTheme = () => {
    const next = isDark ? "light" : "dark";
    applyThemeToDocument(next);
    setIsDark(next === "dark");
  };

  const userDocRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(db, "users", user.uid);
  }, [db, user]);
  const { data: userData } = useDoc(userDocRef);

  const rawPhoto = userData?.photoURL || user?.photoURL;
  const photoURL = rawPhoto === "/assets/avatar/duck.png" ? "/assets/avatar/duck.png" : (rawPhoto || undefined);

  const handleLogout = async () => {
    try {
      await auth.signOut();
    } catch (error) {
      console.error("Error signing out", error);
    }
  };

  const getPageInfo = (path: string) => {
    switch (path) {
      case "/admin": return "Dashboard";
      case "/admin/users": return "Manajemen Pengguna";
      case "/admin/shops": return "Manajemen Toko";
      case "/admin/analytics": return "Analitik Platform";
      case "/admin/transactions": return "Riwayat Transaksi Global";
      case "/admin/withdrawals": return "Penarikan Dana Merchant";
      case "/admin/topup": return "Verifikasi Top Up";
      case "/admin/products": return "Katalog Produk Global";
      case "/admin/disputes": return "Pusat Resolusi Dispute";
      case "/admin/support": return "Live Chat Support";
      case "/admin/subscription":
      case "/admin/subscribtion": return "Paket & Komisi";
      case "/admin/commissions": return "Komisi Platform";
      case "/admin/xendit":
      case "/admin/xendit/config": return "Konfigurasi Xendit";
      case "/admin/xendit/channels": return "Payment Channels Xendit";
      case "/admin/digiflazz":
      case "/admin/digiflazz/catalog": return "Katalog DigiFlazz";
      case "/admin/digiflazz/markup": return "Markup DigiFlazz";
      case "/admin/digiflazz/config": return "Konfigurasi DigiFlazz";
      case "/admin/digiflazz/visuals": return "Galeri DigiFlazz";
      case "/admin/gallery/badge": return "Galeri Badge";
      case "/admin/gallery/banner": return "Galeri Banner";
      case "/admin/gallery/icon": return "Galeri Icon";
      case "/admin/gallery/background": return "Galeri Background";
      case "/admin/wa-bot": return "Bot WhatsApp";
      case "/admin/settings": return "Pengaturan Sistem";
      case "/admin/storage": return "Storage & Infrastruktur";
      default: return "Admin Panel";
    }
  };

  return (
    <header className="h-14 md:h-16 border-b border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#0A0A0A] sticky top-0 z-40 px-3 md:px-6 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-2 md:gap-3.5 flex-1 min-w-0">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleSidebar}
          className="h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-white/[0.06] shrink-0 cursor-pointer"
        >
          <PanelLeft className="h-4 w-4" />
        </Button>

        <div className="flex flex-col min-w-0">
          <h1 className="text-sm md:text-base font-headline font-bold tracking-tight text-foreground truncate leading-tight">
            {getPageInfo(pathname)}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 md:gap-2.5 shrink-0">
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20">
          <ShieldCheck className="w-3 h-3 text-[#00AA5B]" />
          <span className="text-[10px] font-bold text-[#00AA5B]">Sistem Aktif</span>
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={handleToggleTheme}
          title={isDark ? "Ubah ke Light Mode" : "Ubah ke Dark Mode"}
          className="h-9 w-9 rounded-xl border border-border/70 dark:border-white/[0.08] bg-neutral-50 dark:bg-[#141414] text-muted-foreground hover:text-foreground cursor-pointer"
        >
          {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 outline-none group hover:bg-neutral-100 dark:hover:bg-white/[0.06] p-1 rounded-xl transition-all cursor-pointer">
              <Avatar className="h-8 w-8 rounded-lg border border-border/70 dark:border-white/[0.08]">
                <AvatarImage src={photoURL} referrerPolicy="no-referrer" />
                <AvatarFallback className="bg-[#00AA5B] text-white text-[10px] font-bold rounded-lg">
                  {user?.displayName?.substring(0, 2).toUpperCase() || "AD"}
                </AvatarFallback>
              </Avatar>
              <div className="hidden lg:flex flex-col items-start leading-none pr-1">
                <span className="text-xs font-semibold text-foreground truncate max-w-[110px]">
                  {user?.displayName || "Administrator"}
                </span>
                <span className="text-[10px] text-muted-foreground mt-0.5">Super User</span>
              </div>
              <ChevronDown className="w-3 h-3 text-muted-foreground/60 group-hover:text-foreground transition-colors" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 mt-1.5 rounded-xl border-border/70 dark:border-white/[0.08] bg-white dark:bg-[#141414] p-1.5">
            <DropdownMenuLabel className="px-2 py-1.5">
              <div className="flex flex-col space-y-0.5">
                <p className="text-xs font-bold text-foreground truncate">{user?.displayName || "Administrator"}</p>
                <p className="text-[10px] text-muted-foreground truncate">{user?.email}</p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="rounded-lg py-2 cursor-pointer">
              <Link href="/profile" className="flex items-center gap-2 text-xs font-medium">
                <UserIcon className="w-3.5 h-3.5 opacity-60" />
                Profil Personal
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="rounded-lg py-2 cursor-pointer">
              <Link href="/admin/settings" className="flex items-center gap-2 text-xs font-medium">
                <Settings className="w-3.5 h-3.5 opacity-60" />
                Pengaturan
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleLogout}
              className="rounded-lg py-2 cursor-pointer text-rose-600 dark:text-rose-400 focus:text-rose-600 dark:focus:text-rose-400"
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                <LogOut className="w-3.5 h-3.5" />
                Keluar Panel
              </div>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
