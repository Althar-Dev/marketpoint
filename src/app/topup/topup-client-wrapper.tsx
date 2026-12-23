"use client";

import React, { useEffect, Suspense } from "react";
import { usePathname } from "next/navigation";
import { TopUpHeader } from "@/components/topup-header";
import { MarketFooter } from "@/components/market-footer";

export function TopUpClientWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  return (
    <div className="min-h-screen bg-background flex flex-col font-body text-foreground">
      <Suspense fallback={<div className="h-14 sm:h-16 w-full bg-white border-b border-slate-200/70" />}>
        <TopUpHeader />
      </Suspense>
      <div className="flex-1">
        {children}
      </div>
      <div className="hidden lg:block">
        <MarketFooter />
      </div>
    </div>
  );
}
