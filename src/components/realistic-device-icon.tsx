"use client";

import React, { useId } from "react";
import { cn } from "@/lib/utils";

interface RealisticDeviceIconProps {
  deviceType?: "desktop" | "laptop" | "mobile" | "tablet" | string;
  brand?: string;
  model?: string;
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  isCurrent?: boolean;
}

/**
 * Realistic Smartphone (Mobile / HP)
 * High-contrast, solid body, vibrant screen, camera punch hole, home bar
 */
function SmartphoneGraphic({ brand, model }: { brand?: string; model?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const screenId = `phoneScreen_${uid}`;
  const isApple =
    brand?.toLowerCase().includes("apple") ||
    model?.toLowerCase().includes("iphone");

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full select-none overflow-visible"
    >
      <defs>
        <linearGradient id={screenId} x1="15" y1="6" x2="33" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00AA5B" />
          <stop offset="50%" stopColor="#059669" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>

      {/* Ground Shadow */}
      <ellipse cx="24" cy="44.5" rx="10" ry="1.5" fill="#0F172A" fillOpacity="0.25" />

      {/* Side Hardware Volume & Power Buttons */}
      <rect x="12.8" y="13" width="1.4" height="4.5" rx="0.7" fill="#475569" />
      <rect x="12.8" y="19" width="1.4" height="4.5" rx="0.7" fill="#475569" />
      <rect x="33.8" y="15" width="1.4" height="6" rx="0.7" fill="#475569" />

      {/* Phone Outer Chassis (Solid Dark Slate Body) */}
      <rect
        x="13.5"
        y="5"
        width="21"
        height="38.5"
        rx="5.5"
        fill="#1E293B"
        stroke="#475569"
        strokeWidth="1"
      />

      {/* Inner Screen Bezel */}
      <rect
        x="14.5"
        y="6"
        width="19"
        height="36.5"
        rx="4.5"
        fill="#0F172A"
      />

      {/* Solid Screen Fallback (Tokopedia Emerald) */}
      <rect
        x="15.2"
        y="6.8"
        width="17.6"
        height="34.8"
        rx="3.8"
        fill="#00AA5B"
      />

      {/* Screen Display Gradient Overlay */}
      <rect
        x="15.2"
        y="6.8"
        width="17.6"
        height="34.8"
        rx="3.8"
        fill={`url(#${screenId})`}
      />

      {/* Screen Glare Highlight Line */}
      <path
        d="M15.5 7 L26 7 L18 41 L15.5 41 Z"
        fill="#FFFFFF"
        fillOpacity="0.2"
      />

      {/* Screen Mini App Widgets */}
      <rect x="17.5" y="15" width="13" height="8" rx="1.8" fill="#FFFFFF" fillOpacity="0.25" />
      <circle cx="21" cy="19" r="1.5" fill="#FFFFFF" fillOpacity="0.5" />
      <rect x="24" y="17.5" width="4.5" height="1.2" rx="0.6" fill="#FFFFFF" fillOpacity="0.45" />
      <rect x="24" y="19.5" width="3" height="1" rx="0.5" fill="#FFFFFF" fillOpacity="0.35" />

      {/* Mini App Icons Grid */}
      <circle cx="19" cy="28" r="1.5" fill="#FFFFFF" fillOpacity="0.4" />
      <circle cx="24" cy="28" r="1.5" fill="#FFFFFF" fillOpacity="0.4" />
      <circle cx="29" cy="28" r="1.5" fill="#FFFFFF" fillOpacity="0.4" />

      {/* Camera: Dynamic Island or Punch Hole */}
      {isApple ? (
        <rect x="20.5" y="8" width="7" height="1.8" rx="0.9" fill="#020617" />
      ) : (
        <circle cx="24" cy="9" r="1.2" fill="#020617" stroke="#334155" strokeWidth="0.4" />
      )}

      {/* Ear Speaker */}
      <line x1="22" y1="5.8" x2="26" y2="5.8" stroke="#64748B" strokeWidth="0.7" strokeLinecap="round" />

      {/* Home Indicator Bar */}
      <rect x="20" y="39.8" width="8" height="1" rx="0.5" fill="#FFFFFF" fillOpacity="0.9" />
    </svg>
  );
}

/**
 * Realistic Laptop (Ultrabook / Notebook / MacBook)
 * Distinct open laptop with keyboard base, trackpad, and screen
 */
function LaptopGraphic({ brand, model }: { brand?: string; model?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const screenId = `laptopScreen_${uid}`;

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full select-none overflow-visible"
    >
      <defs>
        <linearGradient id={screenId} x1="9" y1="8" x2="39" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="50%" stopColor="#00AA5B" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
      </defs>

      {/* Ground Shadow */}
      <ellipse cx="24" cy="40.5" rx="19" ry="2" fill="#0F172A" fillOpacity="0.25" />

      {/* Laptop Screen Outer Lid */}
      <rect
        x="7.5"
        y="6.5"
        width="33"
        height="25.5"
        rx="3"
        fill="#1E293B"
        stroke="#475569"
        strokeWidth="1"
      />

      {/* Inner Screen Bezel */}
      <rect
        x="8.8"
        y="7.8"
        width="30.4"
        height="22.8"
        rx="2"
        fill="#0F172A"
      />

      {/* Solid Screen Fallback */}
      <rect
        x="9.8"
        y="8.8"
        width="28.4"
        height="20.6"
        rx="1.5"
        fill="#0284C7"
      />

      {/* Screen Display Active Area */}
      <rect
        x="9.8"
        y="8.8"
        width="28.4"
        height="20.6"
        rx="1.5"
        fill={`url(#${screenId})`}
      />

      {/* Screen Glare Streak */}
      <path
        d="M10 9 L23 9 L15 29 L10 29 Z"
        fill="#FFFFFF"
        fillOpacity="0.18"
      />

      {/* Screen App Windows */}
      <rect x="12" y="11.5" width="13" height="7.5" rx="1" fill="#FFFFFF" fillOpacity="0.25" />
      <rect x="27" y="11.5" width="9" height="7.5" rx="1" fill="#FFFFFF" fillOpacity="0.28" />
      <circle cx="14" cy="13.5" r="0.8" fill="#EF4444" fillOpacity="0.85" />
      <circle cx="16" cy="13.5" r="0.8" fill="#F59E0B" fillOpacity="0.85" />
      <circle cx="18" cy="13.5" r="0.8" fill="#10B981" fillOpacity="0.85" />

      {/* Webcam Sensor */}
      <circle cx="24" cy="7.7" r="0.7" fill="#38BDF8" />

      {/* Center Hinge */}
      <rect x="17.5" y="31.2" width="13" height="2" rx="0.7" fill="#0F172A" stroke="#334155" strokeWidth="0.5" />

      {/* Laptop Base Deck (Silver Aluminum) */}
      <path
        d="M3.5 33 L44.5 33 L41.8 39 L6.2 39 Z"
        fill="#CBD5E1"
        stroke="#94A3B8"
        strokeWidth="0.8"
      />

      {/* Keyboard Area Recess */}
      <rect x="11" y="34" width="26" height="2" rx="0.5" fill="#475569" fillOpacity="0.7" />

      {/* Trackpad */}
      <rect
        x="20"
        y="36.5"
        width="8"
        height="2"
        rx="0.5"
        fill="#F8FAFC"
        stroke="#94A3B8"
        strokeWidth="0.5"
      />
    </svg>
  );
}

/**
 * Realistic Desktop PC (Monitor + Tower Case)
 * Unmistakably a Desktop PC: Shows widescreen monitor with stand AND CPU Tower!
 */
function DesktopGraphic({ brand, model }: { brand?: string; model?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const screenId = `desktopScreen_${uid}`;

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full select-none overflow-visible"
    >
      <defs>
        <linearGradient id={screenId} x1="4" y1="8" x2="30" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00AA5B" />
          <stop offset="60%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>

      {/* Floor Shadows */}
      <ellipse cx="18" cy="42" rx="14" ry="1.8" fill="#0F172A" fillOpacity="0.25" />
      <ellipse cx="39" cy="42" rx="5.5" ry="1.5" fill="#0F172A" fillOpacity="0.25" />

      {/* ================= MONITOR ================= */}
      {/* Monitor Outer Chassis */}
      <rect
        x="3.5"
        y="6.5"
        width="29"
        height="22"
        rx="2.5"
        fill="#1E293B"
        stroke="#475569"
        strokeWidth="1"
      />

      {/* Inner Screen Bezel */}
      <rect
        x="4.5"
        y="7.5"
        width="27"
        height="18"
        rx="1.5"
        fill="#0F172A"
      />

      {/* Solid Monitor Fallback */}
      <rect
        x="5.5"
        y="8.5"
        width="25"
        height="16.5"
        rx="1.2"
        fill="#00AA5B"
      />

      {/* Monitor Display Gradient */}
      <rect
        x="5.5"
        y="8.5"
        width="25"
        height="16.5"
        rx="1.2"
        fill={`url(#${screenId})`}
      />

      {/* Screen Glare */}
      <path
        d="M5.5 8.5 L17 8.5 L10 25 L5.5 25 Z"
        fill="#FFFFFF"
        fillOpacity="0.18"
      />

      {/* Monitor App Tiles */}
      <rect x="8" y="11" width="10" height="6.5" rx="0.8" fill="#FFFFFF" fillOpacity="0.25" />
      <rect x="20" y="11" width="8.5" height="6.5" rx="0.8" fill="#FFFFFF" fillOpacity="0.25" />

      {/* Monitor Webcam */}
      <circle cx="18" cy="7.4" r="0.6" fill="#38BDF8" />

      {/* Monitor Chin / Bottom Bar */}
      <rect x="3.5" y="25.5" width="29" height="3" rx="0.5" fill="#0F172A" />
      <circle cx="18" cy="27" r="0.5" fill="#00AA5B" />

      {/* Stand Neck */}
      <path d="M16" y="28.5" />
      <polygon points="16,28.5 20,28.5 19.3,38.5 16.7,38.5" fill="#94A3B8" stroke="#64748B" strokeWidth="0.5" />

      {/* Stand Base */}
      <rect x="11.5" y="38.5" width="13" height="2" rx="0.8" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="0.5" />

      {/* ================= CPU TOWER ================= */}
      {/* Tower Body */}
      <rect
        x="34"
        y="11.5"
        width="11"
        height="28.5"
        rx="2"
        fill="#1E293B"
        stroke="#475569"
        strokeWidth="1"
      />

      {/* Tower Power Button & Status LED */}
      <circle cx="39.5" cy="15" r="1.1" fill="#00AA5B" />
      <circle cx="39.5" cy="15" r="0.4" fill="#FFFFFF" />

      {/* USB Ports on Tower */}
      <rect x="37" y="18" width="1.5" height="2.2" rx="0.4" fill="#0F172A" />
      <rect x="40.5" y="18" width="1.5" height="2.2" rx="0.4" fill="#0F172A" />

      {/* Cooling Grille Mesh Lines */}
      <line x1="36" y1="24" x2="43" y2="24" stroke="#334155" strokeWidth="0.8" strokeLinecap="round" />
      <line x1="36" y1="27" x2="43" y2="27" stroke="#334155" strokeWidth="0.8" strokeLinecap="round" />
      <line x1="36" y1="30" x2="43" y2="30" stroke="#334155" strokeWidth="0.8" strokeLinecap="round" />
      <line x1="36" y1="33" x2="43" y2="33" stroke="#334155" strokeWidth="0.8" strokeLinecap="round" />
      <line x1="36" y1="36" x2="43" y2="36" stroke="#00AA5B" strokeWidth="0.8" strokeLinecap="round" strokeOpacity="0.85" />
    </svg>
  );
}

/**
 * Realistic Tablet / iPad
 */
function TabletGraphic({ brand, model }: { brand?: string; model?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const screenId = `tabletScreen_${uid}`;

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full select-none overflow-visible"
    >
      <defs>
        <linearGradient id={screenId} x1="10" y1="6" x2="38" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00AA5B" />
          <stop offset="50%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>

      {/* Shadow */}
      <ellipse cx="24" cy="43.5" rx="13" ry="1.5" fill="#0F172A" fillOpacity="0.25" />

      {/* Tablet Body */}
      <rect
        x="9.5"
        y="5"
        width="29"
        height="38.5"
        rx="4.5"
        fill="#1E293B"
        stroke="#475569"
        strokeWidth="1"
      />

      {/* Inner Screen Bezel */}
      <rect
        x="10.5"
        y="6"
        width="27"
        height="36.5"
        rx="3.5"
        fill="#0F172A"
      />

      {/* Solid Screen Fallback */}
      <rect
        x="11.8"
        y="6.8"
        width="24.4"
        height="34.4"
        rx="2.8"
        fill="#00AA5B"
      />

      {/* Tablet Screen Gradient */}
      <rect
        x="11.8"
        y="6.8"
        width="24.4"
        height="34.4"
        rx="2.8"
        fill={`url(#${screenId})`}
      />

      {/* Screen Glare */}
      <path
        d="M12 7 L25 7 L17 41 L12 41 Z"
        fill="#FFFFFF"
        fillOpacity="0.18"
      />

      {/* Camera Dot */}
      <circle cx="24" cy="6" r="0.7" fill="#38BDF8" />

      {/* Home Indicator */}
      <rect x="20.5" y="39.8" width="7" height="0.8" rx="0.4" fill="#FFFFFF" fillOpacity="0.85" />
    </svg>
  );
}

/**
 * RealisticDeviceIcon: Main visual component for devices
 * Provides high-fidelity realistic hardware graphics for Laptop, Phone, Desktop PC, and Tablet
 */
export function RealisticDeviceIcon({
  deviceType = "desktop",
  brand = "",
  model = "",
  className = "",
  size = "md",
  isCurrent = false,
}: RealisticDeviceIconProps) {
  const normType = (deviceType || "").toLowerCase();
  const normModel = (model || "").toLowerCase();
  const normBrand = (brand || "").toLowerCase();

  const isMobile =
    normType === "mobile" ||
    normType === "phone" ||
    normType === "smartphone" ||
    normModel.includes("infinix") ||
    normModel.includes("samsung") ||
    normModel.includes("xiaomi") ||
    normModel.includes("redmi") ||
    normModel.includes("poco") ||
    normModel.includes("oppo") ||
    normModel.includes("vivo") ||
    normModel.includes("realme") ||
    normModel.includes("tecno") ||
    normModel.includes("iphone") ||
    normBrand.includes("infinix") ||
    normBrand.includes("samsung") ||
    normBrand.includes("xiaomi") ||
    normBrand.includes("oppo") ||
    normBrand.includes("vivo") ||
    normBrand.includes("realme") ||
    normBrand.includes("tecno");

  const isTablet =
    !isMobile &&
    (normType === "tablet" ||
      normType === "ipad" ||
      normModel.includes("ipad") ||
      normModel.includes("tab"));

  const isLaptop =
    !isMobile &&
    !isTablet &&
    (normType === "laptop" ||
      normModel.includes("laptop") ||
      normModel.includes("macbook") ||
      normModel.includes("notebook") ||
      normModel.includes("thinkpad") ||
      normModel.includes("zenbook") ||
      normModel.includes("vivobook") ||
      normModel.includes("rog") ||
      normModel.includes("tuf"));

  const sizeClasses = {
    sm: "w-8 h-8 p-1",
    md: "w-10 h-10 p-1",
    lg: "w-11 h-11 p-1",
    xl: "w-12 h-12 p-1.5",
  };

  return (
    <div
      className={cn(
        "relative rounded-xl flex items-center justify-center shrink-0 transition-all select-none",
        isCurrent
          ? "bg-emerald-50 border border-emerald-300 shadow-2xs"
          : "bg-slate-100/90 border border-slate-200 shadow-2xs",
        sizeClasses[size] || "w-10 h-10 p-1",
        className
      )}
      title={`${model || brand || deviceType}`}
    >
      {isMobile ? (
        <SmartphoneGraphic brand={brand} model={model} />
      ) : isTablet ? (
        <TabletGraphic brand={brand} model={model} />
      ) : isLaptop ? (
        <LaptopGraphic brand={brand} model={model} />
      ) : (
        <DesktopGraphic brand={brand} model={model} />
      )}
    </div>
  );
}
