"use client";

import React, { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface LazyViewportSectionProps {
  children: React.ReactNode;
  /** Called once when the section comes within `rootMargin` of the viewport */
  onVisible?: () => void;
  /** IntersectionObserver rootMargin (default: "150px 0px") */
  rootMargin?: string;
  /** Number of skeleton cards shown before the section enters viewport */
  skeletonCount?: number;
  /** Optional custom fallback while waiting to enter viewport */
  fallback?: React.ReactNode;
  className?: string;
}

/**
 * Defers rendering (and optional API fetching via `onVisible`) of below-the-fold product sections
 * until the user actually scrolls near them.
 */
export function LazyViewportSection({
  children,
  onVisible,
  rootMargin = "0px",
  skeletonCount = 6,
  fallback,
  className,
}: LazyViewportSectionProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const callbackCalledRef = useRef(false);

  useEffect(() => {
    if (isVisible) return;
    const el = containerRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      setIsVisible(true);
      if (!callbackCalledRef.current) {
        callbackCalledRef.current = true;
        onVisible?.();
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsVisible(true);
          if (!callbackCalledRef.current) {
            callbackCalledRef.current = true;
            onVisible?.();
          }
          observer.disconnect();
        }
      },
      { rootMargin }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [isVisible, rootMargin, onVisible]);

  return (
    <div ref={containerRef} className={className}>
      {isVisible ? (
        children
      ) : fallback ? (
        fallback
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3 md:gap-4">
          {Array.from({ length: skeletonCount }).map((_, idx) => (
            <div
              key={idx}
              className={cn(
                "rounded-xl border border-slate-200/70 dark:border-neutral-800 bg-white dark:bg-[#141414] overflow-hidden",
                idx >= 4 && "hidden sm:block"
              )}
            >
              <Skeleton className="aspect-square w-full rounded-none" />
              <div className="p-2.5 space-y-2">
                <Skeleton className="h-3 w-4/5 rounded" />
                <Skeleton className="h-3.5 w-1/2 rounded" />
                <Skeleton className="h-2.5 w-2/3 rounded" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
