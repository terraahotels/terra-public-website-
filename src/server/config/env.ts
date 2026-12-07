import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  APP_URL: z.string().default('http://localhost:3000'),
  API_URL: z.string().default('http://localhost:3000/api/v1'),
  CANONICAL_DOMAIN: z.string().default('https://www.terraahotels.com'),
  FORCE_WWW_REDIRECT: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  TRUST_PROXY: z
    .string()
    .optional()
    .transform((v) => v === 'true'),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  SESSION_SECRET: z.string().min(16, 'SESSION_SECRET must be at least 16 characters').default('terraa_default_session_secret_override_me'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),

  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_PATH: z.string().default('./storage/uploads'),
  STORAGE_PUBLIC_BASE_URL: z.string().default('/uploads'),
  STORAGE_MAX_FILE_SIZE_MB: z.coerce.number().positive().default(8),
  STORAGE_ENDPOINT: z.string().optional().default(''),
  STORAGE_REGION: z.string().optional().default('auto'),
  STORAGE_BUCKET: z.string().optional().default(''),
  STORAGE_ACCESS_KEY: z.string().optional().default(''),
  STORAGE_SECRET_KEY: z.string().optional().default(''),

  BOOKING_INVENTORY_MODE: z.enum(['development', 'external_pms']).default('development'),
  RESERVATION_HOLD_MINUTES: z.coerce.number().int().min(5).max(120).default(20),
  PMS_PROVIDER_NAME: z.string().optional().default(''),
  PMS_API_BASE_URL: z.string().optional().default(''),
  PMS_API_KEY: z.string().optional().default(''),

  PAYMENT_GATEWAY: z.enum(['development_sandbox', 'razorpay']).default('development_sandbox'),
  PAYMENT_CURRENCY: z.string().default('INR'),
  PAYMENT_PUBLIC_KEY: z.string().optional().default(''),
  PAYMENT_SECRET_KEY: z.string().optional().default(''),
  PAYMENT_WEBHOOK_SECRET: z.string().optional().default(''),

  SMTP_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().optional().default(465),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  NOTIFICATION_FROM_EMAIL: z.string().default('Terraa Hotels <reservations@terraahotels.com>'),
  NOTIFICATION_ADMIN_EMAIL: z.string().default('crm@terraahotels.com'),

  SETTINGS_ENCRYPTION_KEY: z.string().optional().default(''),
  PUBLIC_SITE_URL: z.string().optional().default('http://localhost:3000'),
  WHATSAPP_DEFAULT_NUMBER: z.string().optional().default(''),
  TURNSTILE_SECRET_KEY: z.string().optional().default(''),
  IP_HASH_SALT: z.string().optional().default('terraa-dev-ip-salt'),

  GOOGLE_MAPS_API_KEY: z.string().optional().default(''),
  GA4_MEASUREMENT_ID: z.string().optional().default(''),
  GOOGLE_TAG_MANAGER_ID: z.string().optional().default(''),
  GOOGLE_ADS_CONVERSION_ID: z.string().optional().default(''),
  META_PIXEL_ID: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('[FATAL] Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production') {
  if (parsed.data.JWT_SECRET.includes('local_dev') || parsed.data.JWT_SECRET.length < 32) {
    console.warn('[SECURITY WARNING] Production JWT_SECRET should be a strong 32+ character random secret.');
  }
  // The SMTP password is stored encrypted with this key. Without it the key would be derived from JWT_SECRET,
  // and rotating JWT_SECRET would silently make the saved password unreadable.
  const encKey = (parsed.data.SETTINGS_ENCRYPTION_KEY || '').trim();
  if (!encKey || encKey.startsWith('replace_with')) {
    console.error(
      '[CONFIG ERROR] SETTINGS_ENCRYPTION_KEY is required in production. Generate one with: ' +
        `  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
    );
    process.exit(1);
  }
}

export const env = parsed.data;
