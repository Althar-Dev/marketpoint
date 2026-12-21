import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";

const r2Client = new S3Client({
  region: "auto",
  endpoint: process.env.R2_ENDPOINT || "",
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
  },
});

/**
 * Extract R2 object key from a stored asset URL, returning null for external/placeholder URLs.
 */
export function extractR2KeyFromUrl(assetUrl: string): string | null {
  if (!assetUrl || typeof assetUrl !== "string") return null;
  if (
    assetUrl.includes("picsum.photos") ||
    assetUrl.includes("placeholder") ||
    !assetUrl.startsWith("http")
  ) {
    return null;
  }

  try {
    const url = new URL(assetUrl);
    const publicBase = process.env.R2_PUBLIC_URL ? new URL(process.env.R2_PUBLIC_URL).hostname : "";
    const allowedHost =
      (publicBase && url.hostname === publicBase) ||
      url.hostname.includes("r2.dev") ||
      url.hostname.includes("r2.cloudflarestorage.com") ||
      url.hostname.includes("cdn.marketpoint.id");

    if (!allowedHost) return null;

    const key = url.pathname.startsWith("/") ? url.pathname.substring(1) : url.pathname;
    return key || null;
  } catch {
    return null;
  }
}

/**
 * Delete a single object from Cloudflare R2 by its public URL.
 * Non-R2 URLs and missing bucket config are skipped safely.
 */
export async function deleteR2ObjectByUrl(assetUrl: string): Promise<boolean> {
  try {
    if (!process.env.R2_BUCKET_NAME || !process.env.R2_ENDPOINT) return false;
    const key = extractR2KeyFromUrl(assetUrl);
    if (!key) return false;

    await r2Client.send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
      })
    );
    return true;
  } catch (err) {
    console.warn(`[R2 CLEANUP WARN] Failed to delete ${assetUrl}:`, err);
    return false;
  }
}

/**
 * Delete a unique batch of R2 URLs concurrently.
 */
export async function deleteR2ObjectsByUrls(urls: Array<string | null | undefined>): Promise<number> {
  const uniqueUrls = Array.from(
    new Set(urls.filter((u): u is string => typeof u === "string" && u.trim().length > 0))
  );
  if (uniqueUrls.length === 0) return 0;

  const results = await Promise.allSettled(uniqueUrls.map((u) => deleteR2ObjectByUrl(u)));
  return results.filter((r) => r.status === "fulfilled" && r.value).length;
}
