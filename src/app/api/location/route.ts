import { NextRequest, NextResponse } from "next/server";

// Comprehensive Indonesian Provincial Mapping (38 Official Provinces)
const INDONESIA_PROVINCE_MAP: Record<string, string> = {
  batam: "Kepulauan Riau",
  tanjungpinang: "Kepulauan Riau",
  "tanjung pinang": "Kepulauan Riau",
  bintan: "Kepulauan Riau",
  karimun: "Kepulauan Riau",
  natuna: "Kepulauan Riau",
  anambas: "Kepulauan Riau",
  lingga: "Kepulauan Riau",

  pekanbaru: "Riau",
  dumai: "Riau",
  kampar: "Riau",
  siak: "Riau",

  medan: "Sumatera Utara",
  binjai: "Sumatera Utara",
  pematangsiantar: "Sumatera Utara",
  deli_serdang: "Sumatera Utara",

  padang: "Sumatera Barat",
  bukittinggi: "Sumatera Barat",
  payakumbuh: "Sumatera Barat",

  palembang: "Sumatera Selatan",
  prabumulih: "Sumatera Selatan",
  lubuklinggau: "Sumatera Selatan",

  bandar_lampung: "Lampung",
  "bandar lampung": "Lampung",
  metro: "Lampung",
  lampung: "Lampung",

  jambi: "Jambi",
  bengkulu: "Bengkulu",
  pangkalpinang: "Bangka Belitung",
  belitung: "Bangka Belitung",

  jakarta: "DKI Jakarta",
  "jakarta pusat": "DKI Jakarta",
  "jakarta selatan": "DKI Jakarta",
  "jakarta barat": "DKI Jakarta",
  "jakarta timur": "DKI Jakarta",
  "jakarta utara": "DKI Jakarta",

  bandung: "Jawa Barat",
  bekasi: "Jawa Barat",
  bogor: "Jawa Barat",
  depok: "Jawa Barat",
  cimahi: "Jawa Barat",
  cirebon: "Jawa Barat",
  tasikmalaya: "Jawa Barat",
  sukabumi: "Jawa Barat",

  tangerang: "Banten",
  "tangerang selatan": "Banten",
  serang: "Banten",
  cilegon: "Banten",

  semarang: "Jawa Tengah",
  surakarta: "Jawa Tengah",
  solo: "Jawa Tengah",
  magelang: "Jawa Tengah",
  pekalongan: "Jawa Tengah",
  salatiga: "Jawa Tengah",
  tegal: "Jawa Tengah",

  yogyakarta: "DI Yogyakarta",
  jogja: "DI Yogyakarta",
  sleman: "DI Yogyakarta",
  bantul: "DI Yogyakarta",

  surabaya: "Jawa Timur",
  malang: "Jawa Timur",
  sidoarjo: "Jawa Timur",
  gresik: "Jawa Timur",
  kediri: "Jawa Timur",
  madiun: "Jawa Timur",
  blitar: "Jawa Timur",
  probolinggo: "Jawa Timur",
  pasuruan: "Jawa Timur",
  batu: "Jawa Timur",

  denpasar: "Bali",
  badung: "Bali",
  gianyar: "Bali",
  buleleng: "Bali",

  mataram: "Nusa Tenggara Barat",
  kupang: "Nusa Tenggara Timur",
  pontianak: "Kalimantan Barat",
  banjarmasin: "Kalimantan Selatan",
  banjarbaru: "Kalimantan Selatan",
  samarinda: "Kalimantan Timur",
  balikpapan: "Kalimantan Timur",
  palangkaraya: "Kalimantan Tengah",
  tarakan: "Kalimantan Utara",

  makassar: "Sulawesi Selatan",
  manado: "Sulawesi Utara",
  palu: "Sulawesi Tengah",
  kendari: "Sulawesi Tenggara",
  gorontalo: "Gorontalo",
  mamuju: "Sulawesi Barat",

  ambon: "Maluku",
  ternate: "Maluku Utara",
  jayapura: "Papua",
  sorong: "Papua Barat Daya",
  manokwari: "Papua Barat",
  merauke: "Papua Selatan",
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const queryLat = searchParams.get("lat");
    const queryLon = searchParams.get("lon");

    let lat: number | undefined = queryLat ? parseFloat(queryLat) : undefined;
    let lon: number | undefined = queryLon ? parseFloat(queryLon) : undefined;
    let clientIp = "";
    let rawCity = "";
    let rawRegion = "";
    let rawCountry = "Indonesia";

    // 1. If GPS coordinates were not provided by query params, resolve via IP Geolocation
    if (!lat || !lon) {
      const forwardedFor = req.headers.get("x-forwarded-for");
      const realIp = req.headers.get("x-real-ip");
      const cfIp = req.headers.get("cf-connecting-ip");

      clientIp = cfIp || realIp || (forwardedFor ? forwardedFor.split(",")[0].trim() : "");

      const isLocal =
        !clientIp ||
        clientIp === "::1" ||
        clientIp === "127.0.0.1" ||
        clientIp.startsWith("192.168.") ||
        clientIp.startsWith("10.") ||
        clientIp.startsWith("172.16.");

      const targetIp = isLocal ? "" : clientIp;

      // Query ipwho.is for accurate IP coordinates
      try {
        const ipRes = await fetch(`https://ipwho.is/${targetIp}`, {
          next: { revalidate: 1800 },
          headers: { "User-Agent": "MarketPointID/1.0" },
        });
        if (ipRes.ok) {
          const ipData = await ipRes.json();
          if (ipData && ipData.success) {
            clientIp = ipData.ip || clientIp;
            lat = ipData.latitude;
            lon = ipData.longitude;
            rawCity = ipData.city || "";
            rawRegion = ipData.region || "";
            rawCountry = ipData.country || "Indonesia";
          }
        }
      } catch (e) {
        console.warn("ipwho.is lookup failed:", e);
      }
    }

    // 2. High-precision Reverse Geocoding via BigDataCloud & OpenStreetMap Nominatim
    let resolvedCity = rawCity;
    let resolvedDistrict = "";
    let resolvedRegion = rawRegion;
    let resolvedCountry = rawCountry || "Indonesia";

    if (lat && lon) {
      try {
        const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=id`;
        const bdcRes = await fetch(bdcUrl, { next: { revalidate: 3600 } });
        if (bdcRes.ok) {
          const bdcData = await bdcRes.json();
          if (bdcData) {
            if (bdcData.city) resolvedCity = bdcData.city;
            if (bdcData.locality) resolvedDistrict = bdcData.locality;
            if (bdcData.countryName) resolvedCountry = bdcData.countryName;

            // Extract level 4 province from administrative breakdown
            const provItem = bdcData.localityInfo?.administrative?.find(
              (a: any) => a.adminLevel === 4
            );
            if (provItem && provItem.name) {
              resolvedRegion = provItem.name;
            }
          }
        }
      } catch (err) {
        console.warn("BigDataCloud reverse geocode error:", err);
      }
    }

    // 3. Normalize Province using official Indonesian Province Dictionary
    const cleanCityKey = resolvedCity.toLowerCase().replace(/^(kota|kabupaten)\s+/i, "").trim();
    if (INDONESIA_PROVINCE_MAP[cleanCityKey]) {
      resolvedRegion = INDONESIA_PROVINCE_MAP[cleanCityKey];
    } else if (resolvedRegion.toLowerCase() === "sumatra" || resolvedRegion.toLowerCase() === "sumatera") {
      // Never allow vague "Sumatra" island label for city
      if (cleanCityKey.includes("batam") || cleanCityKey.includes("bintan") || cleanCityKey.includes("pinang")) {
        resolvedRegion = "Kepulauan Riau";
      } else if (cleanCityKey.includes("pekanbaru") || cleanCityKey.includes("dumai")) {
        resolvedRegion = "Riau";
      } else if (cleanCityKey.includes("medan")) {
        resolvedRegion = "Sumatera Utara";
      } else if (cleanCityKey.includes("padang")) {
        resolvedRegion = "Sumatera Barat";
      } else if (cleanCityKey.includes("palembang")) {
        resolvedRegion = "Sumatera Selatan";
      } else if (cleanCityKey.includes("lampung")) {
        resolvedRegion = "Lampung";
      }
    }

    // 4. Format city name politely (e.g. "Kota Batam")
    let displayCity = resolvedCity;
    if (
      displayCity &&
      !displayCity.toLowerCase().startsWith("kota ") &&
      !displayCity.toLowerCase().startsWith("kabupaten ") &&
      resolvedCountry.toLowerCase() === "indonesia"
    ) {
      displayCity = `Kota ${displayCity}`;
    }

    // 5. Construct official administrative location string
    let formatted = "";
    if (displayCity) {
      if (resolvedDistrict && resolvedDistrict.toLowerCase() !== resolvedCity.toLowerCase()) {
        formatted = resolvedRegion
          ? `${displayCity} (${resolvedDistrict}), ${resolvedRegion}`
          : `${displayCity} (${resolvedDistrict}), ${resolvedCountry}`;
      } else if (resolvedRegion && resolvedRegion.toLowerCase() !== displayCity.toLowerCase()) {
        formatted = `${displayCity}, ${resolvedRegion}`;
      } else {
        formatted = `${displayCity}, ${resolvedCountry}`;
      }
    } else if (resolvedRegion) {
      formatted = `${resolvedRegion}, ${resolvedCountry}`;
    } else {
      formatted = resolvedCountry;
    }

    const mapsUrl =
      lat && lon
        ? `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formatted)}`;

    return NextResponse.json({
      success: true,
      ip: clientIp,
      city: displayCity,
      district: resolvedDistrict,
      region: resolvedRegion,
      country: resolvedCountry,
      latitude: lat,
      longitude: lon,
      formatted,
      mapsUrl,
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Failed to resolve location",
      },
      { status: 500 }
    );
  }
}
