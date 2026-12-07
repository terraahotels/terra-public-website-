import crypto from 'crypto';
import { env } from '../config/env';

const ALGO = 'aes-256-gcm';
const PREFIX = 'enc:v1:';

function getEncryptionKey(): Buffer {
  const raw = (env.SETTINGS_ENCRYPTION_KEY || '').trim();
  if (raw) {
    // Support 64-char hex (32 bytes) or 44-char base64 or arbitrary passphrase hashed to 32 bytes
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
    const b64 = Buffer.from(raw, 'base64');
    if (b64.length === 32) {
      return b64;
    }
    return crypto.createHash('sha256').update(raw).digest();
  }
  return crypto.createHash('sha256').update(env.JWT_SECRET).digest();
}

export function encryptSecret(plaintext: string): string {
  if (!plaintext) return '';
  if (plaintext.startsWith(PREFIX)) return plaintext;
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(stored: string): string {
  if (!stored) return '';
  if (!stored.startsWith(PREFIX)) return stored;
  try {
    const rest = stored.slice(PREFIX.length);
    const [ivHex, tagHex, dataHex] = rest.split(':');
    if (!ivHex || !tagHex || !dataHex) return '';
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function hashIp(ip: string): string {
  const salt = env.IP_HASH_SALT || 'terraa-default-salt';
  return crypto.createHash('sha256').update(`${salt}:${ip || 'unknown'}`).digest('hex');
}

export function escapeHtml(value: unknown): string {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeWhatsAppDigits(raw: string | null | undefined): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  return digits;
}

export type VideoSource = 'UPLOAD' | 'YOUTUBE' | 'INSTAGRAM' | 'VIMEO';

/** Extracts the numeric id and the private-link hash (unlisted videos) from any common Vimeo URL. */
export function parseVimeoUrl(rawUrl: string): { id: string; hash: string | null } | null {
  const url = (rawUrl || '').trim();
  const m = url.match(/vimeo\.com\/(?:video\/|channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d{6,})(?:\/([0-9a-f]{6,}))?/i);
  if (!m) return null;
  const hashParam = url.match(/[?&]h=([0-9a-f]{6,})/i);
  return { id: m[1], hash: m[2] || (hashParam ? hashParam[1] : null) };
}

/** Returns an error message when the URL does not match the chosen video source, otherwise null. */
export function videoUrlProblem(sourceType: VideoSource, rawUrl: string): string | null {
  if (sourceType === 'YOUTUBE' && !/youtube\.com|youtu\.be/i.test(rawUrl)) return 'Please enter a valid YouTube or YouTube Shorts URL.';
  if (sourceType === 'INSTAGRAM' && !/instagram\.com/i.test(rawUrl)) return 'Please enter a valid Instagram Reel URL.';
  if (sourceType === 'VIMEO' && !parseVimeoUrl(rawUrl)) return 'Please enter a valid Vimeo video URL (for example https://vimeo.com/123456789).';
  return null;
}

/**
 * Looks up a Vimeo video's thumbnail and duration through Vimeo's public oEmbed endpoint.
 * Best effort: returns nulls when Vimeo can't be reached, and the review is saved without them.
 */
export async function fetchVimeoMeta(rawUrl: string): Promise<{ posterUrl: string | null; durationSec: number | null }> {
  const v = parseVimeoUrl(rawUrl);
  if (!v) return { posterUrl: null, durationSec: null };
  const pageUrl = `https://vimeo.com/${v.id}${v.hash ? `/${v.hash}` : ''}`;
  try {
    const res = await fetch(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(pageUrl)}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { posterUrl: null, durationSec: null };
    const data = (await res.json()) as { thumbnail_url?: string; duration?: number };
    const thumb = typeof data.thumbnail_url === 'string' ? data.thumbnail_url.replace(/-d_\d+x\d+/, '-d_640') : null;
    const duration = Number(data.duration);
    return {
      posterUrl: thumb && thumb.startsWith('https://') ? thumb : null,
      durationSec: Number.isFinite(duration) && duration > 0 && duration <= 600 ? Math.round(duration) : null,
    };
  } catch {
    return { posterUrl: null, durationSec: null };
  }
}

export function normalizeVideoEmbedUrl(
  sourceType: VideoSource,
  rawUrl: string
): string {
  const url = (rawUrl || '').trim();
  if (!url) return '';
  if (sourceType === 'UPLOAD') return url;

  if (sourceType === 'YOUTUBE') {
    const shortsMatch = url.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{6,})/i);
    if (shortsMatch) return `https://www.youtube.com/embed/${shortsMatch[1]}?rel=0&modestbranding=1`;

    const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]{6,})/i);
    if (watchMatch) return `https://www.youtube.com/embed/${watchMatch[1]}?rel=0&modestbranding=1`;

    const shortLink = url.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/i);
    if (shortLink) return `https://www.youtube.com/embed/${shortLink[1]}?rel=0&modestbranding=1`;

    if (url.includes('youtube.com/embed/')) return url;
    return url;
  }

  if (sourceType === 'VIMEO') {
    const v = parseVimeoUrl(url);
    if (!v) return url;
    const params = new URLSearchParams();
    if (v.hash) params.set('h', v.hash);
    params.set('title', '0');
    params.set('byline', '0');
    params.set('portrait', '0');
    params.set('dnt', '1');
    return `https://player.vimeo.com/video/${v.id}?${params.toString()}`;
  }

  if (sourceType === 'INSTAGRAM') {
    const reelMatch = url.match(/instagram\.com\/(?:reel|reels|p)\/([a-zA-Z0-9_-]+)/i);
    if (reelMatch) return `https://www.instagram.com/reel/${reelMatch[1]}/embed/`;
    return url;
  }

  return url;
}
