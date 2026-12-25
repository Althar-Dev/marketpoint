/**
 * MarketPointID Real Device & Session Service
 * Manages active user sessions in Firestore users/{uid}/devices/{deviceId}
 */

import {
  Firestore,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  collection,
  getDocs,
  serverTimestamp,
} from "firebase/firestore";
import { User } from "firebase/auth";

export interface DeviceSession {
  id: string;
  name: string;
  browser: string;
  os: string;
  deviceType: "desktop" | "laptop" | "mobile" | "tablet";
  location: string;
  latitude?: number;
  longitude?: number;
  city?: string;
  region?: string;
  country?: string;
  mapsUrl?: string;
  ipAddress?: string;
  lastActiveAt: any;
  createdAt?: any;
  isCurrentDevice?: boolean;
  status?: "active" | "revoked";
  userAgent?: string;
  allIds?: string[];
  model?: string;
  brand?: string;
  customName?: string;
  gpu?: string;
}

export interface DeviceLocationData {
  location: string;
  latitude?: number;
  longitude?: number;
  city?: string;
  region?: string;
  country?: string;
  ipAddress?: string;
  mapsUrl?: string;
}

export function getDeviceMapsUrl(device: { location?: string; latitude?: number; longitude?: number; mapsUrl?: string }): string {
  if (device.mapsUrl) return device.mapsUrl;
  if (device.latitude && device.longitude) {
    return `https://www.google.com/maps/search/?api=1&query=${device.latitude},${device.longitude}`;
  }
  const loc = device.location && device.location !== "Indonesia" ? `${device.location}, Indonesia` : "Indonesia";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc)}`;
}

export function getDeviceEmbedMapsUrl(device: { location?: string; latitude?: number; longitude?: number }): string {
  if (device.latitude && device.longitude) {
    return `https://maps.google.com/maps?q=${device.latitude},${device.longitude}&hl=id&z=13&output=embed`;
  }
  const loc = device.location && device.location !== "Indonesia" ? `${device.location}, Indonesia` : "Indonesia";
  return `https://maps.google.com/maps?q=${encodeURIComponent(loc)}&hl=id&z=12&output=embed`;
}

export async function getBrowserGpsCoords(): Promise<{ lat: number; lon: number } | null> {
  if (typeof window === "undefined" || !("geolocation" in navigator)) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
      },
      () => resolve(null),
      { timeout: 2500, maximumAge: 60000, enableHighAccuracy: true }
    );
  });
}

export async function fetchClientLocation(): Promise<DeviceLocationData> {
  const defaultLoc: DeviceLocationData = {
    location: "Indonesia",
  };

  if (typeof window === "undefined") return defaultLoc;

  // 1. Check local cache first for instant responsiveness (ignore stale "Sumatra" cache)
  try {
    const cached = localStorage.getItem("marketpoint_device_loc_cache");
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.location && !parsed.location.includes("Sumatra")) {
        defaultLoc.location = parsed.location;
        defaultLoc.latitude = parsed.latitude;
        defaultLoc.longitude = parsed.longitude;
        defaultLoc.city = parsed.city;
        defaultLoc.region = parsed.region;
        defaultLoc.country = parsed.country;
        defaultLoc.ipAddress = parsed.ipAddress;
        defaultLoc.mapsUrl = parsed.mapsUrl;
      }
    }
  } catch {}

  // 2. Check if browser GPS is available for pinpoint meter-level accuracy
  let apiUrl = "/api/location";
  try {
    const gps = await getBrowserGpsCoords();
    if (gps) {
      apiUrl = `/api/location?lat=${gps.lat}&lon=${gps.lon}`;
    }
  } catch {}

  // 3. Fetch fresh real Geolocation from our Next.js API endpoint
  try {
    const res = await fetch(apiUrl);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success) {
        const result: DeviceLocationData = {
          location: data.formatted || "Indonesia",
          latitude: data.latitude,
          longitude: data.longitude,
          city: data.city,
          region: data.region,
          country: data.country,
          ipAddress: data.ip,
          mapsUrl: data.mapsUrl,
        };
        try {
          localStorage.setItem("marketpoint_device_loc_cache", JSON.stringify(result));
        } catch {}
        return result;
      }
    }
  } catch (err) {
    console.warn("Failed fetching /api/location:", err);
  }

  return defaultLoc;
}

const DEVICE_STORAGE_KEY = "marketpoint_device_id";

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "server-session";
  try {
    let id = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (!id) {
      const randomPart = Math.random().toString(36).substring(2, 10);
      id = `dev_${Date.now().toString(36)}_${randomPart}`;
      localStorage.setItem(DEVICE_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return `dev_fallback_${Date.now()}`;
  }
}

export function resolveDeviceMarketingName(rawModel?: string, os?: string): { brand: string; modelName: string } {
  if (!rawModel || rawModel.trim() === "" || rawModel.trim().toUpperCase() === "K") {
    if (os?.includes("Windows")) return { brand: "Microsoft", modelName: os };
    if (os?.includes("macOS") || os?.includes("Mac")) return { brand: "Apple", modelName: "Apple Mac" };
    if (os?.includes("iPhone")) return { brand: "Apple", modelName: "Apple iPhone" };
    if (os?.includes("iPad")) return { brand: "Apple", modelName: "Apple iPad" };
    if (os?.includes("Linux")) return { brand: "Linux", modelName: "Linux PC" };
    return { brand: "Ponsel", modelName: os || "Ponsel Android" };
  }

  const m = rawModel.trim();
  const upper = m.toUpperCase();

  // 1. INFINIX
  if (/^infinix/i.test(m) || /^X\d{3,4}[A-Z]?$/i.test(m)) {
    const codeMatch = upper.match(/X\d{3,4}[A-Z]?/);
    const code = codeMatch ? codeMatch[0] : "";
    const codeNoSuffix = code.replace(/[A-Z]$/, "");

    const infinixDict: Record<string, string> = {
      X6837: "Infinix HOT 40 Pro / NOTE 40",
      X6836: "Infinix NOTE 40 Pro",
      X6850: "Infinix NOTE 40 Pro 5G",
      X6851: "Infinix NOTE 40 Pro+ 5G",
      X6835: "Infinix HOT 40",
      X6833: "Infinix NOTE 30",
      X6833B: "Infinix NOTE 30",
      X6716: "Infinix NOTE 30 Pro",
      X6716B: "Infinix NOTE 30 Pro",
      X6711: "Infinix NOTE 30 5G",
      X6710: "Infinix NOTE 30 VIP",
      X6831: "Infinix HOT 30",
      X669: "Infinix HOT 30i",
      X669C: "Infinix HOT 30i",
      X669D: "Infinix HOT 30i",
      X6832: "Infinix HOT 30 Play",
      X6528: "Infinix SMART 8",
      X6528B: "Infinix SMART 8",
      X6525: "Infinix SMART 8 Pro",
      X6517: "Infinix SMART 7",
      X6516: "Infinix SMART 7 HD",
      X6823: "Infinix HOT 20",
      X6823C: "Infinix HOT 20",
      X6826: "Infinix HOT 20 5G",
      X6825: "Infinix HOT 20s",
      X6871: "Infinix GT 10 Pro",
      X6853: "Infinix GT 20 Pro",
      X6731: "Infinix ZERO 30 5G",
      X6739: "Infinix ZERO 40 5G",
      X6815: "Infinix ZERO 5G",
      X6816: "Infinix HOT 12 Play",
      X6816C: "Infinix HOT 12 Play",
      X6817: "Infinix HOT 12",
      X6812: "Infinix HOT 11s",
      X689: "Infinix HOT 10s",
      X688: "Infinix HOT 10",
      X670: "Infinix NOTE 12",
      X676: "Infinix NOTE 12 Pro",
      X663: "Infinix NOTE 11",
      X698: "Infinix NOTE 11 Pro",
    };

    if (code && infinixDict[code]) return { brand: "Infinix", modelName: infinixDict[code] };
    if (codeNoSuffix && infinixDict[codeNoSuffix]) return { brand: "Infinix", modelName: infinixDict[codeNoSuffix] };
    if (/^infinix/i.test(m)) return { brand: "Infinix", modelName: m };
    return { brand: "Infinix", modelName: `Infinix ${m}` };
  }

  // 2. TECNO
  if (/^tecno/i.test(m) || /^(KJ|LH|CK|LI|BG|KL)\d/i.test(upper)) {
    const tecnoDict: Record<string, string> = {
      KJ5: "Tecno Spark 20",
      KJ6: "Tecno Spark 20 Pro",
      KJ7: "Tecno Spark 20 Pro+",
      LH7: "Tecno Pova 6",
      LH8: "Tecno Pova 6 Pro 5G",
      CK6: "Tecno Camon 30",
      CK7: "Tecno Camon 30 Pro 5G",
      BG6: "Tecno Spark 10",
      BG7: "Tecno Spark 10 Pro",
    };
    const code3 = upper.slice(0, 3);
    if (tecnoDict[code3]) return { brand: "Tecno", modelName: tecnoDict[code3] };
    if (/^tecno/i.test(m)) return { brand: "Tecno", modelName: m };
    return { brand: "Tecno", modelName: `Tecno ${m}` };
  }

  // 3. SAMSUNG
  if (/^SM-[A-Z0-9]+/i.test(m) || /samsung/i.test(m)) {
    const code = upper.replace(/^SAMSUNG\s*/i, "");
    const samsungDict: Record<string, string> = {
      "SM-S928": "Samsung Galaxy S24 Ultra",
      "SM-S926": "Samsung Galaxy S24+",
      "SM-S921": "Samsung Galaxy S24",
      "SM-S918": "Samsung Galaxy S23 Ultra",
      "SM-S916": "Samsung Galaxy S23+",
      "SM-S911": "Samsung Galaxy S23",
      "SM-S908": "Samsung Galaxy S22 Ultra",
      "SM-S901": "Samsung Galaxy S22",
      "SM-A556": "Samsung Galaxy A55 5G",
      "SM-A546": "Samsung Galaxy A54 5G",
      "SM-A536": "Samsung Galaxy A53 5G",
      "SM-A356": "Samsung Galaxy A35 5G",
      "SM-A346": "Samsung Galaxy A34 5G",
      "SM-A256": "Samsung Galaxy A25 5G",
      "SM-A155": "Samsung Galaxy A15 4G",
      "SM-A156": "Samsung Galaxy A15 5G",
      "SM-A145": "Samsung Galaxy A14 4G",
      "SM-A146": "Samsung Galaxy A14 5G",
      "SM-A055": "Samsung Galaxy A05",
      "SM-A057": "Samsung Galaxy A05s",
      "SM-A045": "Samsung Galaxy A04",
      "SM-A047": "Samsung Galaxy A04s",
      "SM-A127": "Samsung Galaxy A12",
      "SM-A137": "Samsung Galaxy A13",
      "SM-F946": "Samsung Galaxy Z Fold 5",
      "SM-F731": "Samsung Galaxy Z Flip 5",
      "SM-F956": "Samsung Galaxy Z Fold 6",
      "SM-F741": "Samsung Galaxy Z Flip 6",
    };
    for (const [prefix, name] of Object.entries(samsungDict)) {
      if (code.startsWith(prefix)) return { brand: "Samsung", modelName: name };
    }
    if (/^SM-[A-Z]/i.test(code)) return { brand: "Samsung", modelName: `Samsung Galaxy (${code})` };
    if (/samsung/i.test(m)) return { brand: "Samsung", modelName: m };
    return { brand: "Samsung", modelName: `Samsung ${m}` };
  }

  // 4. XIAOMI / REDMI / POCO
  const xiaomiDict: Record<string, string> = {
    "23049PCD8G": "POCO F5",
    "2312DRA50G": "Redmi Note 13 Pro 5G",
    "23117RA68G": "Redmi Note 13 4G",
    "22101316G": "POCO X5 Pro 5G",
    "2201117PG": "POCO M4 Pro",
    "2201116SG": "Redmi Note 11 Pro",
    "M2101K6G": "Redmi Note 10 Pro",
    "24069PC21G": "POCO F6",
  };
  if (xiaomiDict[upper]) return { brand: "Xiaomi", modelName: xiaomiDict[upper] };
  if (/^redmi/i.test(m)) return { brand: "Xiaomi", modelName: `Xiaomi ${m}` };
  if (/^poco/i.test(m)) return { brand: "POCO", modelName: upper.startsWith("POCO") ? m : `POCO ${m}` };
  if (/^mi\s/i.test(m)) return { brand: "Xiaomi", modelName: `Xiaomi ${m}` };

  // 5. OPPO
  const oppoDict: Record<string, string> = {
    CPH2579: "OPPO Reno 11 5G",
    CPH2607: "OPPO Reno 12 5G",
    CPH2525: "OPPO Reno 10 5G",
    CPH2477: "OPPO A78 4G",
    CPH2565: "OPPO A79 5G",
    CPH2577: "OPPO A38",
    CPH2467: "OPPO A17",
    CPH2387: "OPPO A57",
    CPH2269: "OPPO A16",
    CPH2239: "OPPO A54",
    CPH2185: "OPPO A15",
  };
  if (/^cph\d+/i.test(m)) {
    const prefix = upper.match(/^CPH\d{4}/)?.[0] || "";
    if (prefix && oppoDict[prefix]) return { brand: "OPPO", modelName: oppoDict[prefix] };
    return { brand: "OPPO", modelName: `OPPO (${m})` };
  }
  if (/^oppo/i.test(m)) return { brand: "OPPO", modelName: m };

  // 6. REALME
  const realmeDict: Record<string, string> = {
    RMX3760: "Realme C53",
    RMX3710: "Realme C55",
    RMX3771: "Realme 11 Pro 5G",
    RMX3840: "Realme 12 Pro+ 5G",
    RMX3834: "Realme 12+ 5G",
    RMX3261: "Realme C21Y",
    RMX3263: "Realme C21Y",
    RMX3511: "Realme C35",
    RMX3612: "Realme 9 Pro+",
  };
  if (/^rmx\d+/i.test(m)) {
    const prefix = upper.match(/^RMX\d{4}/)?.[0] || "";
    if (prefix && realmeDict[prefix]) return { brand: "Realme", modelName: realmeDict[prefix] };
    return { brand: "Realme", modelName: `Realme (${m})` };
  }
  if (/^realme/i.test(m)) return { brand: "Realme", modelName: m };

  // 7. VIVO / iQOO
  const vivoDict: Record<string, string> = {
    V2318: "Vivo Y100",
    V2334: "Vivo Y28",
    V2250: "Vivo V27 5G",
    V2310: "Vivo V29 5G",
    V2344: "Vivo V30 5G",
    V2204: "Vivo Y16",
    V2205: "Vivo Y22",
    V2111: "Vivo Y21",
    V2043: "Vivo Y20",
  };
  if (/^v\d{4}/i.test(m)) {
    const prefix = upper.match(/^V\d{4}/)?.[0] || "";
    if (prefix && vivoDict[prefix]) return { brand: "Vivo", modelName: vivoDict[prefix] };
    return { brand: "Vivo", modelName: `Vivo (${m})` };
  }
  if (/^(vivo|iqoo)/i.test(m)) return { brand: "Vivo", modelName: m };

  // 8. GOOGLE PIXEL
  if (/pixel/i.test(m)) {
    const name = /google/i.test(m) ? m : `Google ${m}`;
    return { brand: "Google", modelName: name };
  }

  // 9. ASUS ROG / ZENFONE
  if (/asus|rog|zenfone/i.test(m)) {
    return { brand: "ASUS", modelName: m.startsWith("ASUS") ? m : `ASUS ${m}` };
  }

  return { brand: "Ponsel", modelName: m };
}

export function getWebGLRenderer(): string {
  if (typeof window === "undefined") return "";
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) return "";
    const debugInfo = (gl as any).getExtension("WEBGL_debug_renderer_info");
    if (!debugInfo) return "";
    const renderer = (gl as any).getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
    return typeof renderer === "string" ? renderer : "";
  } catch {
    return "";
  }
}

export async function checkIsBatteryPowered(): Promise<{ hasBattery: boolean; isDischarging: boolean }> {
  if (typeof window === "undefined" || !("getBattery" in navigator)) {
    return { hasBattery: false, isDischarging: false };
  }
  try {
    const battery: any = await (navigator as any).getBattery();
    if (!battery) return { hasBattery: false, isDischarging: false };

    // Desktop PCs without battery in Chromium report: charging=true, level=1, chargingTime=0, dischargingTime=Infinity
    const isDesktopStaticPlug =
      battery.charging === true &&
      battery.level === 1 &&
      battery.chargingTime === 0 &&
      battery.dischargingTime === Infinity;

    const isDischarging = battery.charging === false || battery.level < 1 || battery.dischargingTime < Infinity;

    return {
      hasBattery: !isDesktopStaticPlug,
      isDischarging,
    };
  } catch {
    return { hasBattery: false, isDischarging: false };
  }
}

export function parseClientDevice(
  overrideModel?: string,
  overrideDeviceType?: "desktop" | "laptop" | "mobile" | "tablet",
  detectedGpu?: string
) {
  if (typeof window === "undefined") {
    return {
      name: "PC Desktop Windows • Google Chrome",
      model: "PC Desktop Windows",
      brand: "Microsoft",
      browser: "Google Chrome",
      os: "Windows PC",
      deviceType: "desktop" as const,
      location: "Indonesia",
      gpu: "",
    };
  }

  const ua = navigator.userAgent;

  // 1. Detect Browser
  let browser = "Browser Web";
  if (ua.includes("Edg/")) browser = "Microsoft Edge";
  else if (ua.includes("Chrome/") && !ua.includes("Edg/")) browser = "Google Chrome";
  else if (ua.includes("Safari/") && !ua.includes("Chrome/")) browser = "Apple Safari";
  else if (ua.includes("Firefox/")) browser = "Mozilla Firefox";
  else if (ua.includes("OPR/") || ua.includes("Opera/")) browser = "Opera";
  else if (ua.includes("SamsungBrowser/")) browser = "Samsung Internet";

  // 2. Detect OS & Hardware Model
  let os = "Desktop";
  let deviceType: "desktop" | "laptop" | "mobile" | "tablet" = overrideDeviceType || "desktop";
  let rawModel = overrideModel || "";
  let brand = "PC";

  if (ua.includes("Windows NT 10.0") || ua.includes("Windows NT 11.0") || ua.includes("Windows")) {
    const isWin11 = ua.includes("Windows NT 11.0") || (overrideModel && overrideModel.includes("Windows 11"));
    const winVer = isWin11 ? "Windows 11" : "Windows 10";
    os = `${winVer} PC`;

    if (!overrideDeviceType) {
      // Heuristic fallback if async check not yet executed:
      // Touch screen on Windows strongly implies Laptop / 2-in-1
      if (navigator.maxTouchPoints > 0) {
        deviceType = "laptop";
      } else {
        deviceType = "desktop";
      }
    }

    brand = deviceType === "laptop" ? "Laptop" : "PC";
    const typeLabel = deviceType === "laptop" ? "Laptop" : "PC Desktop";
    rawModel = detectedGpu ? `${typeLabel} ${winVer} (${detectedGpu})` : `${typeLabel} ${winVer}`;
  } else if (ua.includes("Macintosh") || ua.includes("Mac OS X")) {
    os = "macOS";
    brand = "Apple";

    if (!overrideDeviceType) {
      // Check typical MacBook screen aspect ratio 16:10
      const w = window.screen.width;
      const h = window.screen.height;
      const ratio = Math.max(w, h) / Math.min(w, h);
      if (Math.abs(ratio - 1.6) < 0.05 || w <= 1728) {
        deviceType = "laptop";
      } else {
        deviceType = "desktop";
      }
    }

    rawModel = deviceType === "laptop" ? "Apple MacBook" : "Apple Mac Desktop";
  } else if (ua.includes("iPad")) {
    os = "iPadOS";
    deviceType = "tablet";
    brand = "Apple";
    rawModel = "Apple iPad";
  } else if (ua.includes("iPhone")) {
    os = "iOS";
    deviceType = "mobile";
    brand = "Apple";
    try {
      const w = window.screen.width * (window.devicePixelRatio || 1);
      const h = window.screen.height * (window.devicePixelRatio || 1);
      const minD = Math.min(w, h);
      const maxD = Math.max(w, h);
      if (minD === 1290 && maxD === 2796) rawModel = "Apple iPhone 15 Pro Max / 16 Plus";
      else if (minD === 1179 && maxD === 2556) rawModel = "Apple iPhone 15 / 15 Pro / 16";
      else if (minD === 1284 && maxD === 2778) rawModel = "Apple iPhone 13 Pro Max / 14 Plus";
      else if (minD === 1170 && maxD === 2532) rawModel = "Apple iPhone 12 / 13 / 14";
      else if (minD === 828 && maxD === 1792) rawModel = "Apple iPhone 11 / XR";
      else if (minD === 1242 && maxD === 2688) rawModel = "Apple iPhone 11 Pro Max / XS Max";
      else if (minD === 1125 && maxD === 2436) rawModel = "Apple iPhone X / XS / 11 Pro";
      else if (minD === 750 && maxD === 1334) rawModel = "Apple iPhone SE / 8";
      else rawModel = "Apple iPhone";
    } catch {
      rawModel = "Apple iPhone";
    }
  } else if (ua.includes("Android")) {
    deviceType = ua.includes("Mobile") ? "mobile" : "tablet";
    const androidMatch = ua.match(
      /Android\s+([0-9\.]+)?\s*;\s*(?:[a-zA-Z]{2}-[a-zA-Z]{2}\s*;\s*)?([^;)]+?)(?:\s+Build|[;)])/i
    );
    if (androidMatch) {
      os = androidMatch[1] ? `Android ${androidMatch[1]}` : "Android";
      if (!rawModel) {
        const found = androidMatch[2]?.trim().replace(/\/DS$/i, "").trim();
        if (found && found.toUpperCase() !== "K") {
          rawModel = found;
        }
      }
    } else {
      os = "Android";
    }
  } else if (ua.includes("Linux")) {
    os = "Linux";
    deviceType = overrideDeviceType || (navigator.maxTouchPoints > 0 ? "laptop" : "desktop");
    brand = deviceType === "laptop" ? "Laptop" : "PC";
    rawModel = deviceType === "laptop" ? "Laptop Linux" : "PC Desktop Linux";
  }

  // 3. Resolve Marketing Name & Brand
  const resolved = resolveDeviceMarketingName(rawModel, os);
  const finalModel = rawModel.startsWith("Laptop") || rawModel.startsWith("PC Desktop") || rawModel.startsWith("Apple")
    ? rawModel
    : resolved.modelName;
  const finalBrand = resolved.brand !== "Ponsel" ? resolved.brand : brand;
  const fullName = `${finalModel} • ${browser}`;

  // 4. Location heuristic: check local cache first for real location, then timezone fallback
  let location = "Indonesia";
  let cachedLat: number | undefined;
  let cachedLon: number | undefined;
  let cachedCity: string | undefined;
  let cachedRegion: string | undefined;
  let cachedCountry: string | undefined;
  let cachedIp: string | undefined;
  let cachedMapsUrl: string | undefined;

  try {
    const cached = localStorage.getItem("marketpoint_device_loc_cache");
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.location && !parsed.location.includes("Sumatra")) {
        location = parsed.location;
        cachedLat = parsed.latitude;
        cachedLon = parsed.longitude;
        cachedCity = parsed.city;
        cachedRegion = parsed.region;
        cachedCountry = parsed.country;
        cachedIp = parsed.ipAddress;
        cachedMapsUrl = parsed.mapsUrl;
      }
    }
  } catch {}

  if (location === "Indonesia") {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (tz.includes("Jakarta") || tz === "Asia/Jakarta") location = "Jakarta, Indonesia";
      else if (tz.includes("Makassar") || tz === "Asia/Makassar") location = "Makassar, Indonesia";
      else if (tz.includes("Jayapura") || tz === "Asia/Jayapura") location = "Jayapura, Indonesia";
      else if (tz.includes("Pontianak") || tz === "Asia/Pontianak") location = "Pontianak, Indonesia";
      else if (tz.includes("Bangkok") || tz === "Asia/Bangkok") location = "WIB (Jakarta), Indonesia";
      else if (tz) {
        const city = tz.split("/")[1]?.replace(/_/g, " ") || "";
        location = city ? `${city}, Indonesia` : "Indonesia";
      }
    } catch {
      location = "Indonesia";
    }
  }

  return {
    name: fullName,
    model: finalModel,
    brand: finalBrand,
    browser,
    os,
    deviceType,
    location,
    latitude: cachedLat,
    longitude: cachedLon,
    city: cachedCity,
    region: cachedRegion,
    country: cachedCountry,
    ipAddress: cachedIp,
    mapsUrl: cachedMapsUrl,
    gpu: detectedGpu || "",
  };
}

export async function parseClientDeviceAsync() {
  if (typeof window === "undefined") return parseClientDevice();

  let detectedModel = "";
  let platformVersion = "";
  let detectedType: "desktop" | "laptop" | "mobile" | "tablet" | undefined = undefined;
  let gpuLabel = "";

  // 1. Query Client Hints (High Entropy)
  if ((navigator as any).userAgentData?.getHighEntropyValues) {
    try {
      const hints = await (navigator as any).userAgentData.getHighEntropyValues([
        "model",
        "platform",
        "platformVersion",
      ]);
      if (hints?.model && typeof hints.model === "string" && hints.model.trim()) {
        detectedModel = hints.model.trim();
      }
      if (hints?.platformVersion && typeof hints.platformVersion === "string") {
        platformVersion = hints.platformVersion;
      }
    } catch {
      // Fallback
    }
  }

  const ua = navigator.userAgent;
  const isComputer =
    ua.includes("Windows") || ua.includes("Macintosh") || (ua.includes("Linux") && !ua.includes("Android"));

  // 2. Hardware Inspection for Laptops vs Desktops
  if (isComputer) {
    const gpuRaw = getWebGLRenderer();
    const batteryInfo = await checkIsBatteryPowered();

    // Friendly GPU label extraction
    if (gpuRaw) {
      const clean = gpuRaw.replace(/ANGLE\s*\(/i, "").replace(/\s*Direct3D.*$/i, "").trim();
      const match =
        clean.match(/(?:GeForce\s+)?(?:RTX|GTX)\s*\d+(?:\s*Ti)?(?:\s*Laptop)?/i) ||
        clean.match(/Intel\s*Iris\s*Xe/i) ||
        clean.match(/Radeon\s*(?:RX\s*\d+|[0-9]+M|Graphics)/i) ||
        clean.match(/Apple\s*M\d+(?:\s*(?:Pro|Max|Ultra))?/i);
      if (match) {
        gpuLabel = match[0].trim();
      }
    }

    // Determine Laptop vs Desktop
    let isLaptop = false;
    if (gpuRaw && /laptop|mobile|max-q|iris\s*xe/i.test(gpuRaw)) {
      isLaptop = true;
    } else if (batteryInfo.isDischarging || batteryInfo.hasBattery) {
      isLaptop = true;
    } else if (navigator.maxTouchPoints > 0) {
      isLaptop = true;
    } else if (ua.includes("Macintosh")) {
      // Mac battery or screen width
      const w = window.screen.width;
      if (batteryInfo.hasBattery || w <= 1728) {
        isLaptop = true;
      }
    }

    detectedType = isLaptop ? "laptop" : "desktop";

    // Detect Windows 11 vs 10 from platformVersion (13+ is Windows 11)
    if (ua.includes("Windows")) {
      const major = platformVersion ? parseInt(platformVersion.split(".")[0], 10) : 0;
      const isWin11 = major >= 13;
      const winVer = isWin11 ? "Windows 11" : "Windows 10";
      const typeLabel = isLaptop ? "Laptop" : "PC Desktop";
      detectedModel = gpuLabel ? `${typeLabel} ${winVer} (${gpuLabel})` : `${typeLabel} ${winVer}`;
    }
  }

  // 3. Fetch real accurate location
  const locData = await fetchClientLocation();
  const parsed = parseClientDevice(detectedModel || undefined, detectedType, gpuLabel || undefined);

  if (locData.location && locData.location !== "Indonesia") {
    parsed.location = locData.location;
  }

  return {
    ...parsed,
    latitude: locData.latitude ?? parsed.latitude,
    longitude: locData.longitude ?? parsed.longitude,
    city: locData.city ?? parsed.city,
    region: locData.region ?? parsed.region,
    country: locData.country ?? parsed.country,
    ipAddress: locData.ipAddress ?? parsed.ipAddress,
    mapsUrl: locData.mapsUrl ?? parsed.mapsUrl,
  };
}

export async function updateDeviceCustomName(
  db: Firestore,
  userId: string,
  deviceId: string,
  customName: string
) {
  try {
    const docRef = doc(db, "users", userId, "devices", deviceId);
    await updateDoc(docRef, {
      customName: customName.trim(),
      model: customName.trim(),
    });
    return true;
  } catch (err) {
    console.error("Error updating device custom name:", err);
    return false;
  }
}

export function getDeviceSignature(device: { browser?: string; os?: string; deviceType?: string; name?: string; model?: string }): string {
  const modelKey = (device.model || device.name || "").toLowerCase().trim();
  const browserKey = (device.browser || "").toLowerCase().trim();
  const osKey = (device.os || "").toLowerCase().trim();
  const typeKey = (device.deviceType || "").toLowerCase().trim();
  return `${modelKey}__${browserKey}__${osKey}__${typeKey}`;
}

/**
 * Filter out any session matching current device and group duplicate other devices into one
 */
export function groupAndDeduplicateOtherDevices(
  devicesList: DeviceSession[],
  currentDeviceId: string,
  currentDetails: { browser: string; os: string; deviceType: string }
): DeviceSession[] {
  if (!devicesList || devicesList.length === 0) return [];

  const currentSig = getDeviceSignature(currentDetails);

  // 1. Exclude the current device ID AND any session matching the current device signature
  const otherItems = devicesList.filter((d) => {
    if (d.status === "revoked") return false;
    if (d.id === currentDeviceId) return false;
    const dSig = getDeviceSignature(d);
    if (dSig === currentSig) return false; // same device as current device!
    return true;
  });

  // 2. Group other identical devices by signature
  const groupedMap = new Map<string, DeviceSession[]>();
  for (const d of otherItems) {
    const sig = getDeviceSignature(d);
    if (!groupedMap.has(sig)) {
      groupedMap.set(sig, []);
    }
    groupedMap.get(sig)!.push(d);
  }

  // 3. For each group, pick the one with latest lastActiveAt and gather all associated IDs
  const result: DeviceSession[] = [];
  groupedMap.forEach((group) => {
    group.sort((a, b) => {
      const timeA = a.lastActiveAt?.toDate ? a.lastActiveAt.toDate().getTime() : new Date(a.lastActiveAt || 0).getTime();
      const timeB = b.lastActiveAt?.toDate ? b.lastActiveAt.toDate().getTime() : new Date(b.lastActiveAt || 0).getTime();
      return timeB - timeA;
    });

    const newest = group[0];
    result.push({
      ...newest,
      allIds: group.map((item) => item.id),
    });
  });

  return result;
}

function getLooseDeviceKey(d: { deviceType?: string; os?: string; browser?: string }): string {
  const norm = (v?: string) =>
    String(v || "")
      .toLowerCase()
      .replace(/[0-9._-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const dt = norm(d.deviceType);
  const os = norm(d.os).split(" ")[0] || "";
  const br = norm(d.browser).split(" ")[0] || "";
  return `${dt}|${os}|${br}`;
}

export async function registerOrUpdateDevice(db: Firestore, user: User) {
  if (!user || typeof window === "undefined") return null;
  try {
    const details = await parseClientDeviceAsync();
    const currentSig = getDeviceSignature(details);
    const currentLooseKey = getLooseDeviceKey(details);
    let storedDeviceId = "";
    try {
      storedDeviceId = localStorage.getItem(DEVICE_STORAGE_KEY) || "";
    } catch {}

    const devicesCol = collection(db, "users", user.uid, "devices");

    // Check all existing devices for this user
    const snap = await getDocs(devicesCol);
    let existingMatchDoc: any = null;
    const duplicateDocsToDelete: string[] = [];

    snap.docs.forEach((d) => {
      const data = d.data() as DeviceSession;
      if (data.status === "revoked") return;
      const isSameId = Boolean(storedDeviceId && d.id === storedDeviceId);
      const isSameSig = getDeviceSignature(data) === currentSig;
      const isSameLoose =
        currentLooseKey !== "||" && getLooseDeviceKey(data) === currentLooseKey;

      if (isSameId || isSameSig || isSameLoose) {
        if (!existingMatchDoc || isSameId) {
          if (existingMatchDoc && existingMatchDoc.id !== d.id) {
            duplicateDocsToDelete.push(existingMatchDoc.id);
          }
          existingMatchDoc = d;
        } else {
          duplicateDocsToDelete.push(d.id);
        }
      }
    });

    let activeDeviceId = "";

    if (existingMatchDoc) {
      // PERANGKAT SUDAH ADA: Gunakan ID yang sama dan update waktunya saja (tidak kirim email spam)
      activeDeviceId = existingMatchDoc.id;
      try {
        localStorage.setItem(DEVICE_STORAGE_KEY, activeDeviceId);
        localStorage.setItem(`mp_known_dev_${user.uid}`, activeDeviceId);
      } catch {}

      await updateDoc(doc(db, "users", user.uid, "devices", activeDeviceId), {
        name: details.name,
        model: details.model,
        brand: details.brand,
        browser: details.browser,
        os: details.os,
        deviceType: details.deviceType,
        location: details.location,
        latitude: details.latitude || null,
        longitude: details.longitude || null,
        city: details.city || null,
        region: details.region || null,
        country: details.country || null,
        ipAddress: details.ipAddress || null,
        mapsUrl: details.mapsUrl || null,
        lastActiveAt: serverTimestamp(),
        status: "active",
      });

      // Bersihkan dokumen duplikat dari perangkat yang sama di background
      if (duplicateDocsToDelete.length > 0) {
        for (const dupId of duplicateDocsToDelete) {
          deleteDoc(doc(db, "users", user.uid, "devices", dupId)).catch(() => {});
        }
      }
    } else {
      // PERANGKAT BARU: Buat dokumen baru dan kirim notifikasi email (hanya jika belum pernah dikenal di browser ini)
      activeDeviceId = getOrCreateDeviceId();
      const deviceRef = doc(db, "users", user.uid, "devices", activeDeviceId);

      let alreadyKnownLocally = false;
      try {
        alreadyKnownLocally = Boolean(
          localStorage.getItem(`mp_known_dev_${user.uid}`) ||
          localStorage.getItem(`mp_new_dev_alert_${user.uid}_${activeDeviceId}`)
        );
      } catch {}

      await setDoc(deviceRef, {
        id: activeDeviceId,
        name: details.name,
        model: details.model,
        brand: details.brand,
        browser: details.browser,
        os: details.os,
        deviceType: details.deviceType,
        location: details.location,
        latitude: details.latitude || null,
        longitude: details.longitude || null,
        city: details.city || null,
        region: details.region || null,
        country: details.country || null,
        ipAddress: details.ipAddress || null,
        mapsUrl: details.mapsUrl || null,
        userAgent: navigator.userAgent,
        createdAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
        status: "active",
      });

      try {
        localStorage.setItem(`mp_known_dev_${user.uid}`, activeDeviceId);
      } catch {}

      // Send new device login alert email via no-reply@marketpoint.id ONLY for genuinely new devices
      if (!alreadyKnownLocally) {
        try {
          let recipientEmail = user.email;
          let recipientName = user.displayName || "Pengguna";

          // If email not found directly on Auth user (e.g. Facebook login), fetch from Firestore
          if (!recipientEmail) {
            const userDocSnap = await getDoc(doc(db, "users", user.uid));
            if (userDocSnap.exists()) {
              const uData = userDocSnap.data();
              recipientEmail = uData?.email;
              if (uData?.displayName) recipientName = uData.displayName;
            }
          }

          const alertKey = `mp_new_dev_alert_${user.uid}_${activeDeviceId}`;
          if (recipientEmail && typeof localStorage !== "undefined" && !localStorage.getItem(alertKey)) {
            localStorage.setItem(alertKey, "1");
            fetch("/api/auth/send-new-device-alert", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                email: recipientEmail,
                displayName: recipientName,
                deviceName: details.name,
                browser: details.browser,
                os: details.os,
                deviceType: details.deviceType,
                location: details.location,
              }),
            }).catch((fetchErr) => {
              console.warn("Failed to dispatch new device alert:", fetchErr);
            });
          }
        } catch (alertErr) {
          console.warn("Error triggering new device alert:", alertErr);
        }
      }
    }

    return activeDeviceId;
  } catch (error) {
    console.error("Error registering device session:", error);
    return null;
  }
}

export async function revokeDevice(db: Firestore, userId: string, deviceIdOrIds: string | string[]) {
  try {
    const ids = Array.isArray(deviceIdOrIds) ? deviceIdOrIds : [deviceIdOrIds];
    const promises = ids.map((id) => deleteDoc(doc(db, "users", userId, "devices", id)));
    await Promise.all(promises);
    return true;
  } catch (error) {
    console.error("Error revoking device:", error);
    return false;
  }
}

export async function revokeAllOtherDevices(
  db: Firestore,
  userId: string,
  currentDeviceId: string,
  currentDetails?: { browser: string; os: string; deviceType: string }
) {
  try {
    const currentSig = currentDetails ? getDeviceSignature(currentDetails) : "";
    const devicesCol = collection(db, "users", userId, "devices");
    const snap = await getDocs(devicesCol);
    const deletePromises: Promise<void>[] = [];
    snap.docs.forEach((d) => {
      const data = d.data() as DeviceSession;
      const isCurrent = d.id === currentDeviceId || (currentSig && getDeviceSignature(data) === currentSig);
      if (!isCurrent) {
        deletePromises.push(deleteDoc(d.ref));
      }
    });
    await Promise.all(deletePromises);
    return true;
  } catch (error) {
    console.error("Error revoking other devices:", error);
    return false;
  }
}

export function formatLastActive(val: any): string {
  if (!val) return "Aktif baru saja";
  let date: Date;
  if (val instanceof Date) {
    date = val;
  } else if (val?.toDate && typeof val.toDate === "function") {
    date = val.toDate();
  } else if (typeof val === "number" || typeof val === "string") {
    date = new Date(val);
  } else {
    return "Aktif baru saja";
  }

  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMin < 2) return "Sesi Aktif Sekarang";
  if (diffMin < 60) return `Aktif ${diffMin} menit yang lalu`;
  if (diffHours < 24) return `Aktif ${diffHours} jam yang lalu`;
  if (diffDays === 1) return "Aktif kemarin";
  if (diffDays < 7) return `Aktif ${diffDays} hari yang lalu`;

  return `Aktif ${date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  })}`;
}
