import { NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { verifyAdminRequest } from '@/lib/server-auth';

const r2 = new S3Client({
  region: 'auto',
  endpoint: process.env.R2_ENDPOINT || '',
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
  },
});

const ALLOWED_EXTENSIONS = new Set([
  'jpg', 'jpeg', 'png', 'webp', 'svg', 'gif', 'jfif', 'avif', 'heic', 'heif',
  'zip', 'pdf', 'mp4', 'txt'
]);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'video/mp4': 'mp4',
  'text/plain': 'txt',
};

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

export async function POST(req: Request) {
  try {
    // 0. Check if requester is a verified Admin (Admins get high bulk-upload quota for 100+ gallery assets)
    const hasAuthHeader = Boolean(req.headers.get('authorization'));
    const preAdminAuth = hasAuthHeader ? await verifyAdminRequest(req) : { authorized: false, error: undefined };
    const isVerifiedAdmin = Boolean(preAdminAuth.authorized);

    // 1. Rate Limiting (500/min for verified Admin bulk uploads, 25/min for regular users)
    const clientIp = getClientIp(req);
    const rl = checkRateLimit(`${clientIp}:upload:${isVerifiedAdmin ? 'admin' : 'user'}`, {
      intervalMs: 60_000,
      maxRequests: isVerifiedAdmin ? 500 : 25,
    });
    if (!rl.success) {
      return NextResponse.json(
        { error: 'Terlalu banyak permintaan unggah file. Silakan tunggu beberapa saat.' },
        { status: 429 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File;
    const type = (formData.get('type') as string) || '';
    const folderParam = (formData.get('folder') as string) || '';

    if (!file) {
      return NextResponse.json({ error: 'File tidak ditemukan dalam permintaan.' }, { status: 400 });
    }

    // 2. Validate File Size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `Ukuran file (${(file.size / (1024 * 1024)).toFixed(1)}MB) melebihi batas maksimum 25MB.` },
        { status: 400 }
      );
    }

    // 3. Validate File Extension (with MIME-type fallback for mobile gallery files without extensions)
    const hasDot = file.name && file.name.includes('.');
    const rawExtension = hasDot ? (file.name.split('.').pop() || '') : '';
    let extension = rawExtension.toLowerCase().trim();
    if (!ALLOWED_EXTENSIONS.has(extension) && file.type && MIME_TO_EXT[file.type.toLowerCase()]) {
      extension = MIME_TO_EXT[file.type.toLowerCase()];
    }

    if (!ALLOWED_EXTENSIONS.has(extension)) {
      return NextResponse.json(
        { error: `Format ekstensi file '.${extension || 'unknown'}' tidak diizinkan demi keamanan platform.` },
        { status: 400 }
      );
    }

    // Determine target folder based on folderParam or type (strict whitelist, no path traversal)
    const ALLOWED_FOLDERS = new Set([
      'products',
      'logo',
      'avatar',
      'banner',
      'disputes',
      'chat',
      'reviews',
      'topup',
      'withdrawals',
      'digiflazz',
      'gallery/badge',
      'gallery/banner',
      'gallery/icon',
      'gallery/background',
    ]);

    let folder = 'products';
    if (folderParam) {
      const sanitized = folderParam.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      if (sanitized.includes('..') || !ALLOWED_FOLDERS.has(sanitized)) {
        return NextResponse.json(
          { error: 'Folder tujuan unggahan tidak valid atau tidak diizinkan.' },
          { status: 400 }
        );
      }
      folder = sanitized;
    } else if (type.startsWith('gallery/')) {
      const sanitized = type.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      if (!ALLOWED_FOLDERS.has(sanitized)) {
        return NextResponse.json(
          { error: 'Folder galeri tidak valid.' },
          { status: 400 }
        );
      }
      folder = sanitized;
    } else if (type === 'badge') folder = 'gallery/badge';
    else if (type === 'icon') folder = 'gallery/icon';
    else if (type === 'background') folder = 'gallery/background';
    else if (type === 'banner' || type === 'shop-banner') folder = 'banner';
    else if (type === 'avatar') folder = 'avatar';
    else if (type === 'logo') folder = 'logo';
    else if (type === 'products' || type === 'product') folder = 'products';

    // 4. Protect gallery folder & SVG uploads (SVG can contain inline XSS scripts): Admin only
    if (folder.startsWith('gallery/') || extension === 'svg') {
      if (!isVerifiedAdmin) {
        const adminAuth = hasAuthHeader ? preAdminAuth : await verifyAdminRequest(req);
        if (!adminAuth.authorized) {
          return NextResponse.json(
            { error: adminAuth.error || 'Hanya administrator yang diizinkan mengunggah ke galeri sistem atau format SVG.' },
            { status: 403 }
          );
        }
      }
    }

    const uniqueId = crypto.randomUUID();
    const filename = `${folder}/${uniqueId}.${extension}`;

    const buffer = Buffer.from(await file.arrayBuffer());

    await r2.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: filename,
        Body: buffer,
        ContentType: file.type || 'application/octet-stream',
      })
    );

    // Return the public URL
    const publicUrl = `${process.env.R2_PUBLIC_URL}/${filename}`;

    // Automatically record item into SQLite database/gallery.db if it's a gallery upload
    if (folder.startsWith('gallery/')) {
      const galleryCategory = folder.split('/')[1] || type || 'general';
      try {
        const { addGalleryItem } = await import('@/lib/database/gallery-db');
        await addGalleryItem({
          name: file.name,
          url: publicUrl,
          category: galleryCategory,
          folder: folder,
          size: file.size,
          type: file.type,
        });
      } catch (dbErr) {
        console.warn('Failed to record upload in database/gallery.db:', dbErr);
      }
    }

    return NextResponse.json({ url: publicUrl });
  } catch (error: any) {
    console.error('R2 Upload Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
