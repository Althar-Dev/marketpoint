"use client";

import React from "react";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { MerchantSidebar } from "@/components/merchant-sidebar";
import { MerchantHeader } from "@/components/merchant-header";
import { useUser } from "@/firebase";
import { useRouter, usePathname } from "next/navigation";
import { MerchantProvider, useMerchantShop } from "@/context/merchant-context";
import { Loader2 } from "lucide-react";

function MerchantAccessShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { shopId, shop, availableShops, loading } = useMerchantShop();

  const isSetupPage = pathname === "/my-shop/setup";
  const isChatPage = pathname === "/my-shop/chat" || pathname?.startsWith("/my-shop/chat/");
  const hasShopAccess = Boolean(shopId || shop || availableShops.length > 0);

  React.useEffect(() => {
    if (isSetupPage || loading) return;
    if (!hasShopAccess) {
      router.replace("/my-shop/setup");
    }
  }, [isSetupPage, loading, hasShopAccess, router]);

  // Render setup page cleanly without MerchantSidebar and MerchantHeader
  if (isSetupPage) {
    return (
      <div data-merchant-shell="true" className="min-h-screen w-full bg-white dark:bg-[#0A0A0A]">
        {children}
      </div>
    );
  }

  // Block rendering any /my-shop/* sub-page while checking access or redirecting to setup
  if (loading || !hasShopAccess) {
    return (
      <div className="min-h-screen w-full bg-white dark:bg-[#0A0A0A] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <Loader2 className="w-7 h-7 text-[#00AA5B] animate-spin" />
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {loading ? "Memeriksa akses toko..." : "Anda belum memiliki akses toko. Mengalihkan ke pendaftaran toko..."}
        </p>
      </div>
    );
  }

  // Render Seller Chat in dedicated fullscreen workspace (no double sidebar / double header)
  if (isChatPage) {
    return (
      <div className="h-[100dvh] w-full overflow-hidden bg-white dark:bg-[#0A0A0A]">
        {children}
      </div>
    );
  }

  return (
    <SidebarProvider defaultOpen={true}>
      <div data-merchant-shell="true" className="flex min-h-screen w-full bg-white dark:bg-[#0A0A0A]">
        <MerchantSidebar />
        <SidebarInset className="flex flex-col min-w-0 flex-1 bg-white dark:bg-[#0A0A0A]">
          <MerchantHeader />
          <div className="flex-1 overflow-y-auto no-scrollbar bg-white dark:bg-[#0A0A0A]">
            {children}
          </div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}

export default function MerchantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useUser();
  const router = useRouter();

  React.useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  if (loading) {
    return <div className="min-h-screen bg-white dark:bg-[#0A0A0A]" />;
  }

  if (!user) return null;

  return (
    <MerchantProvider>
      <MerchantAccessShell>{children}</MerchantAccessShell>
    </MerchantProvider>
  );
}
