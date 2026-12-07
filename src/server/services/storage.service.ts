import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { env } from '../config/env';
import { prisma } from '../config/db';
import { AppError } from '../middleware/error';

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/svg+xml': '.svg',
  'application/pdf': '.pdf',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

export interface StoredFileResult {
  filename: string;
  storageKey: string;
  fileUrl: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  storageProvider: string;
}

export interface StorageProvider {
  save(params: {
    buffer: Buffer;
    filename: string;
    folder: string;
    mimeType: string;
  }): Promise<{ storageKey: string; fileUrl: string }>;
  remove(storageKey: string): Promise<void>;
}

class LocalPersistentStorageProvider implements StorageProvider {
  private baseDir: string;

  constructor() {
    this.baseDir = path.resolve(process.cwd(), env.STORAGE_LOCAL_PATH);
  }

  async save(params: { buffer: Buffer; filename: string; folder: string; mimeType: string }) {
    const safeFolder = params.folder.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
    const targetDir = path.join(this.baseDir, safeFolder);
    await fs.mkdir(targetDir, { recursive: true });

    const fullPath = path.join(targetDir, params.filename);
    await fs.writeFile(fullPath, params.buffer);

    const storageKey = `${safeFolder}/${params.filename}`;
    const baseUrl = env.STORAGE_PUBLIC_BASE_URL.replace(/\/$/, '');
    return {
      storageKey,
      fileUrl: `${baseUrl}/${storageKey}`,
    };
  }

  async remove(storageKey: string) {
    const normalized = storageKey.replace(/\.\./g, '');
    const fullPath = path.join(this.baseDir, normalized);
    try {
      await fs.unlink(fullPath);
    } catch {
      // Ignore if file already missing on disk
    }
  }
}

class S3CompatibleStorageProvider implements StorageProvider {
  private client: S3Client;
  private bucket: string;

  constructor() {
    if (!env.STORAGE_BUCKET || !env.STORAGE_ACCESS_KEY || !env.STORAGE_SECRET_KEY) {
      throw new Error('S3 storage provider selected without bucket and credentials.');
    }
    this.bucket = env.STORAGE_BUCKET;
    this.client = new S3Client({
      region: env.STORAGE_REGION || 'auto',
      endpoint: env.STORAGE_ENDPOINT || undefined,
      credentials: {
        accessKeyId: env.STORAGE_ACCESS_KEY,
        secretAccessKey: env.STORAGE_SECRET_KEY,
      },
    });
  }

  async save(params: { buffer: Buffer; filename: string; folder: string; mimeType: string }) {
    const safeFolder = params.folder.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
    const storageKey = `terraa/${safeFolder}/${params.filename}`;

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        Body: params.buffer,
        ContentType: params.mimeType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );

    const publicBase = env.STORAGE_PUBLIC_BASE_URL.replace(/\/$/, '');
    return {
      storageKey,
      fileUrl: `${publicBase}/${storageKey}`,
    };
  }

  async remove(storageKey: string) {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
      })
    );
  }
}

function getStorageProvider(): StorageProvider {
  if (env.STORAGE_PROVIDER === 's3') {
    return new S3CompatibleStorageProvider();
  }
  return new LocalPersistentStorageProvider();
}

async function optimizeImageIfApplicable(
  buffer: Buffer,
  mimeType: string
): Promise<{ buffer: Buffer; mimeType: string; ext: string; width?: number; height?: number }> {
  const defaultExt = ALLOWED_MIME_TYPES[mimeType] || '.bin';
  if (
    mimeType === 'image/svg+xml' ||
    mimeType === 'application/pdf' ||
    mimeType.startsWith('video/')
  ) {
    return { buffer, mimeType, ext: defaultExt };
  }

  try {
    const sharpMod = await import('sharp');
    const sharp = sharpMod.default;
    const pipeline = sharp(buffer).rotate();
    const meta = await pipeline.metadata();
    const resized =
      meta.width && meta.width > 2200
        ? pipeline.resize({ width: 2200, withoutEnlargement: true })
        : pipeline;
    const optimized = await resized.webp({ quality: 84 }).toBuffer({ resolveWithObject: true });

    return {
      buffer: optimized.data,
      mimeType: 'image/webp',
      ext: '.webp',
      width: optimized.info.width,
      height: optimized.info.height,
    };
  } catch {
    // Graceful fallback if sharp native binary isn't supported on shared Linux host
    return { buffer, mimeType, ext: defaultExt };
  }
}

export const storageService = {
  async uploadMedia(params: {
    buffer: Buffer;
    originalName: string;
    mimeType: string;
    altText?: string;
    folder?: string;
    uploadedBy?: string;
  }) {
    if (!ALLOWED_MIME_TYPES[params.mimeType]) {
      throw new AppError(
        `Unsupported file format (${params.mimeType}). Allowed: JPEG, PNG, WebP, AVIF, SVG, PDF.`,
        400,
        'INVALID_FILE_TYPE'
      );
    }

    const isVideo = params.mimeType.startsWith('video/');
    const maxMb = isVideo ? Math.max(env.STORAGE_MAX_FILE_SIZE_MB, 50) : env.STORAGE_MAX_FILE_SIZE_MB;
    const maxBytes = maxMb * 1024 * 1024;
    if (params.buffer.length > maxBytes) {
      throw new AppError(
        `File exceeds maximum size of ${maxMb}MB.`,
        400,
        'FILE_TOO_LARGE'
      );
    }

    const processed = await optimizeImageIfApplicable(params.buffer, params.mimeType);
    const baseSlug = path
      .basename(params.originalName, path.extname(params.originalName))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50) || 'media';
    const uniqueSuffix = crypto.randomBytes(5).toString('hex');
    const filename = `${baseSlug}-${Date.now()}-${uniqueSuffix}${processed.ext}`;
    const folder = params.folder || 'general';

    const provider = getStorageProvider();
    const saved = await provider.save({
      buffer: processed.buffer,
      filename,
      folder,
      mimeType: processed.mimeType,
    });

    const media = await prisma.media.create({
      data: {
        filename,
        originalName: params.originalName,
        fileUrl: saved.fileUrl,
        storageKey: saved.storageKey,
        storageProvider: env.STORAGE_PROVIDER,
        mimeType: processed.mimeType,
        size: processed.buffer.length,
        width: processed.width ?? null,
        height: processed.height ?? null,
        altText: params.altText?.trim() || baseSlug.replace(/-/g, ' '),
        folder,
        uploadedBy: params.uploadedBy ?? null,
      },
    });

    return media;
  },

  async deleteMediaSafely(mediaId: string, force = false) {
    const media = await prisma.media.findUnique({ where: { id: mediaId } });
    if (!media) {
      throw new AppError('Media asset not found.', 404);
    }

    if (!force) {
      const [hotelRef, roomRef, blogRef, destRef, offerRef, expRef, videoRef] = await Promise.all([
        prisma.hotelImage.count({ where: { imageUrl: media.fileUrl } }),
        prisma.roomImage.count({ where: { imageUrl: media.fileUrl } }),
        prisma.blogPost.count({ where: { featuredImage: media.fileUrl } }),
        prisma.destination.count({ where: { heroImage: media.fileUrl } }),
        prisma.offer.count({ where: { image: media.fileUrl } }),
        prisma.experience.count({ where: { image: media.fileUrl } }),
        prisma.videoReview.count({
          where: { OR: [{ videoUrl: media.fileUrl }, { posterUrl: media.fileUrl }] },
        }),
      ]);

      const totalRefs = hotelRef + roomRef + blogRef + destRef + offerRef + expRef + videoRef;
      if (totalRefs > 0) {
        throw new AppError(
          `Cannot delete media asset while referenced in ${totalRefs} active content record(s). Remove references first.`,
          409,
          'MEDIA_IN_USE'
        );
      }
    }

    const provider = getStorageProvider();
    await provider.remove(media.storageKey);
    await prisma.media.delete({ where: { id: mediaId } });
    return { deleted: true };
  },
};
