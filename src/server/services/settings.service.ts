import type { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { env } from '../config/env';
import { decryptSecret, encryptSecret, normalizeWhatsAppDigits } from '../utils/crypto';

export interface SmtpRuntimeConfig {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  hasPassword: boolean;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  teamRecipients: string;
}

export interface NotifyRuntimeConfig {
  defaultTeamEmails: string[];
  guestEmailEnabled: boolean;
  teamEmailEnabled: boolean;
  whatsappRedirectEnabled: boolean;
  sendGuestConfirmation: boolean;
  sendTeamNotification: boolean;
}

export interface WhatsAppRuntimeConfig {
  defaultNumber: string;
  routing: 'PER_HOTEL' | 'DEFAULT_ONLY';
  usePerHotelNumber: boolean;
  afterSubmit: 'AUTO_OPEN' | 'BUTTON_ONLY';
  desktopMode: 'WEB' | 'QR';
  messageTemplate: string;
  template: string;
}

export interface BookingFormRuntimeConfig {
  maxRooms: number;
  maxGuestsPerRoom: number;
  maxNights: number;
  emailRequired: boolean;
  requireEmail: boolean;
  consentText: string;
  turnstileEnabled: boolean;
  duplicateWindowMinutes: number;
  thankYouHeadline: string;
  thankYouSubtext: string;
}

export interface ReviewsRuntimeConfig {
  googleRating: string;
  googleCount: string;
  googleProfileUrl: string;
  tripadvisorRating: string;
  tripadvisorCount: string;
  tripadvisorProfileUrl: string;
}

export const DEFAULT_WHATSAPP_TEMPLATE = `Hello Terraa Hotels, I would like to request a stay:
Hotel: {{hotel}}
Dates: {{check_in}} to {{check_out}} ({{nights}} nights)
Guests: {{adults}} adults, {{children}} children, {{rooms}} room(s)
Name: {{name}}
Phone: {{phone}}
Email: {{email}}
Request: {{request}}
Ref: {{ref}}`;

function parseEmails(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((v) => String(v).trim()).filter((v) => v.includes('@'));
  }
  if (typeof val === 'string') {
    return val
      .split(/[,;\n]+/)
      .map((v) => v.trim())
      .filter((v) => v.includes('@'));
  }
  return [];
}

function asBool(val: unknown, fallback: boolean): boolean {
  if (typeof val === 'boolean') return val;
  if (val === 'true') return true;
  if (val === 'false') return false;
  return fallback;
}

function asStr(val: unknown, fallback = ''): string {
  if (val === undefined || val === null) return fallback;
  return String(val);
}

function asNum(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export async function getSettingsMap(prefixes?: string[]): Promise<Record<string, unknown>> {
  const rows = await prisma.websiteSetting.findMany({
    where:
      prefixes && prefixes.length > 0
        ? {
            OR: prefixes.map((p) => ({ settingKey: { startsWith: p } })),
          }
        : undefined,
  });

  const map: Record<string, unknown> = {};
  for (const r of rows) {
    map[r.settingKey] = r.settingValue;
  }
  return map;
}

export async function upsertSetting(
  key: string,
  value: unknown,
  group = 'GENERAL',
  updatedBy?: string
) {
  await prisma.websiteSetting.upsert({
    where: { settingKey: key },
    update: {
      settingValue: value as Prisma.InputJsonValue,
      settingGroup: group,
      updatedBy: updatedBy ?? null,
    },
    create: {
      settingKey: key,
      settingValue: value as Prisma.InputJsonValue,
      settingGroup: group,
      updatedBy: updatedBy ?? null,
    },
  });
}

export const settingsService = {
  async getSmtpConfig(includeDecryptedPassword = false): Promise<SmtpRuntimeConfig> {
    const map = await getSettingsMap(['smtp.']);
    const storedEnc = asStr(map['smtp.passwordEnc'] ?? map['smtp.password'], '');
    const decryptedPass = storedEnc ? decryptSecret(storedEnc) : env.SMTP_PASSWORD || '';
    const hasPassword = Boolean(decryptedPass);
    const host = asStr(map['smtp.host'], env.SMTP_HOST || 'smtp.hostinger.com');
    const user = asStr(map['smtp.user'], env.SMTP_USER || '');

    const explicitEnabled = map['smtp.enabled'];
    const enabled =
      explicitEnabled !== undefined
        ? asBool(explicitEnabled, env.SMTP_ENABLED)
        : Boolean(env.SMTP_ENABLED || (host && user && hasPassword));

    return {
      enabled,
      host,
      port: asNum(map['smtp.port'], env.SMTP_PORT || 465),
      secure: map['smtp.secure'] !== undefined ? asBool(map['smtp.secure'], env.SMTP_SECURE) : env.SMTP_SECURE,
      user,
      password: includeDecryptedPassword ? decryptedPass : '',
      hasPassword,
      fromName: asStr(map['smtp.fromName'], 'Terraa Hotels Reservations'),
      fromEmail: asStr(map['smtp.fromEmail'], user || 'reservations@terraahotels.com'),
      replyTo: asStr(map['smtp.replyTo'], 'reservations@terraahotels.com'),
      teamRecipients: asStr(
        map['smtp.teamRecipients'],
        env.NOTIFICATION_ADMIN_EMAIL || 'reservations@terraahotels.com'
      ),
    };
  },

  async getNotifyConfig(): Promise<NotifyRuntimeConfig> {
    const map = await getSettingsMap(['notify.', 'smtp.teamRecipients']);
    const parsedRecipients = parseEmails(map['smtp.teamRecipients'] ?? map['notify.defaultTeamEmails']);
    const guestEmailEnabled = asBool(
      map['notify.guestEmailEnabled'] ?? map['notify.sendGuestConfirmation'],
      true
    );
    const teamEmailEnabled = asBool(
      map['notify.teamEmailEnabled'] ?? map['notify.sendTeamNotification'],
      true
    );
    const whatsappRedirectEnabled = asBool(map['notify.whatsappRedirectEnabled'], true);

    return {
      defaultTeamEmails:
        parsedRecipients.length > 0
          ? parsedRecipients
          : parseEmails(env.NOTIFICATION_ADMIN_EMAIL || 'reservations@terraahotels.com'),
      guestEmailEnabled,
      teamEmailEnabled,
      whatsappRedirectEnabled,
      sendGuestConfirmation: guestEmailEnabled,
      sendTeamNotification: teamEmailEnabled,
    };
  },

  async getWhatsAppConfig(): Promise<WhatsAppRuntimeConfig> {
    const map = await getSettingsMap(['whatsapp.']);
    const fallbackNum = normalizeWhatsAppDigits(env.WHATSAPP_DEFAULT_NUMBER);
    const dbNum = normalizeWhatsAppDigits(asStr(map['whatsapp.defaultNumber'], ''));
    const routingRaw = asStr(map['whatsapp.routing'], '');
    const routing: 'PER_HOTEL' | 'DEFAULT_ONLY' =
      routingRaw === 'DEFAULT_ONLY'
        ? 'DEFAULT_ONLY'
        : map['whatsapp.usePerHotelNumber'] === false
        ? 'DEFAULT_ONLY'
        : 'PER_HOTEL';

    const afterRaw = asStr(map['whatsapp.afterSubmit'], 'AUTO_OPEN');
    const afterSubmit: 'AUTO_OPEN' | 'BUTTON_ONLY' =
      afterRaw === 'BUTTON_ONLY' ? 'BUTTON_ONLY' : 'AUTO_OPEN';

    const deskRaw = asStr(map['whatsapp.desktopMode'], 'WEB');
    const desktopMode: 'WEB' | 'QR' =
      deskRaw === 'QR' || deskRaw === 'QR_AND_LINK' ? 'QR' : 'WEB';

    const messageTemplate =
      asStr(map['whatsapp.messageTemplate'] ?? map['whatsapp.template'], DEFAULT_WHATSAPP_TEMPLATE) ||
      DEFAULT_WHATSAPP_TEMPLATE;

    return {
      defaultNumber: dbNum || fallbackNum,
      routing,
      usePerHotelNumber: routing === 'PER_HOTEL',
      afterSubmit,
      desktopMode,
      messageTemplate,
      template: messageTemplate,
    };
  },

  async getBookingFormConfig(): Promise<BookingFormRuntimeConfig> {
    const map = await getSettingsMap(['bookingForm.']);
    const emailRequired = asBool(
      map['bookingForm.emailRequired'] ?? map['bookingForm.requireEmail'],
      true
    );
    return {
      maxRooms: Math.max(1, Math.min(30, asNum(map['bookingForm.maxRooms'], 6))),
      maxGuestsPerRoom: Math.max(1, Math.min(10, asNum(map['bookingForm.maxGuestsPerRoom'], 4))),
      maxNights: Math.max(1, Math.min(90, asNum(map['bookingForm.maxNights'], 30))),
      emailRequired,
      requireEmail: emailRequired,
      consentText: asStr(
        map['bookingForm.consentText'],
        'By continuing you agree to be contacted about this request on email and WhatsApp. See our Privacy Policy.'
      ),
      turnstileEnabled: asBool(map['bookingForm.turnstileEnabled'], false),
      duplicateWindowMinutes: Math.max(1, Math.min(120, asNum(map['bookingForm.duplicateWindowMinutes'], 30))),
      thankYouHeadline: asStr(map['bookingForm.thankYouHeadline'], 'Booking request received'),
      thankYouSubtext: asStr(
        map['bookingForm.thankYouSubtext'],
        'Our reservations team has received your request and will confirm room availability shortly.'
      ),
    };
  },

  async getReviewsConfig(): Promise<ReviewsRuntimeConfig> {
    const map = await getSettingsMap(['reviews.']);
    return {
      googleRating: asStr(map['reviews.googleRating'], ''),
      googleCount: asStr(map['reviews.googleCount'], ''),
      googleProfileUrl: asStr(map['reviews.googleProfileUrl'] ?? map['reviews.googleUrl'], ''),
      tripadvisorRating: asStr(map['reviews.tripadvisorRating'], ''),
      tripadvisorCount: asStr(map['reviews.tripadvisorCount'], ''),
      tripadvisorProfileUrl: asStr(
        map['reviews.tripadvisorProfileUrl'] ?? map['reviews.tripadvisorUrl'],
        ''
      ),
    };
  },

  async saveSmtpSettings(
    payload: Partial<SmtpRuntimeConfig> &
      Partial<NotifyRuntimeConfig> & { password?: string },
    updatedBy?: string
  ) {
    if (payload.enabled !== undefined) await upsertSetting('smtp.enabled', Boolean(payload.enabled), 'SMTP', updatedBy);
    if (payload.host !== undefined) await upsertSetting('smtp.host', String(payload.host).trim(), 'SMTP', updatedBy);
    if (payload.port !== undefined) await upsertSetting('smtp.port', Number(payload.port) || 465, 'SMTP', updatedBy);
    if (payload.secure !== undefined) await upsertSetting('smtp.secure', Boolean(payload.secure), 'SMTP', updatedBy);
    if (payload.user !== undefined) await upsertSetting('smtp.user', String(payload.user).trim(), 'SMTP', updatedBy);
    if (typeof payload.password === 'string' && payload.password.trim().length > 0) {
      await upsertSetting('smtp.passwordEnc', encryptSecret(payload.password.trim()), 'SMTP', updatedBy);
    }
    if (payload.fromName !== undefined) await upsertSetting('smtp.fromName', String(payload.fromName).trim(), 'SMTP', updatedBy);
    if (payload.fromEmail !== undefined) await upsertSetting('smtp.fromEmail', String(payload.fromEmail).trim(), 'SMTP', updatedBy);
    if (payload.replyTo !== undefined) await upsertSetting('smtp.replyTo', String(payload.replyTo).trim(), 'SMTP', updatedBy);
    if (payload.teamRecipients !== undefined) {
      await upsertSetting('smtp.teamRecipients', String(payload.teamRecipients).trim(), 'SMTP', updatedBy);
    } else if (payload.defaultTeamEmails !== undefined) {
      await upsertSetting('smtp.teamRecipients', parseEmails(payload.defaultTeamEmails).join(', '), 'SMTP', updatedBy);
    }
    if (payload.guestEmailEnabled !== undefined || payload.sendGuestConfirmation !== undefined) {
      const val = Boolean(payload.guestEmailEnabled ?? payload.sendGuestConfirmation);
      await upsertSetting('notify.guestEmailEnabled', val, 'SMTP', updatedBy);
    }
    if (payload.teamEmailEnabled !== undefined || payload.sendTeamNotification !== undefined) {
      const val = Boolean(payload.teamEmailEnabled ?? payload.sendTeamNotification);
      await upsertSetting('notify.teamEmailEnabled', val, 'SMTP', updatedBy);
    }
    if (payload.whatsappRedirectEnabled !== undefined) {
      await upsertSetting('notify.whatsappRedirectEnabled', Boolean(payload.whatsappRedirectEnabled), 'SMTP', updatedBy);
    }
  },

  async saveWhatsAppSettings(payload: Partial<WhatsAppRuntimeConfig>, updatedBy?: string) {
    if (payload.defaultNumber !== undefined) {
      await upsertSetting('whatsapp.defaultNumber', normalizeWhatsAppDigits(payload.defaultNumber), 'WHATSAPP', updatedBy);
    }
    if (payload.routing !== undefined) {
      await upsertSetting(
        'whatsapp.routing',
        payload.routing === 'DEFAULT_ONLY' ? 'DEFAULT_ONLY' : 'PER_HOTEL',
        'WHATSAPP',
        updatedBy
      );
    } else if (payload.usePerHotelNumber !== undefined) {
      await upsertSetting(
        'whatsapp.routing',
        payload.usePerHotelNumber ? 'PER_HOTEL' : 'DEFAULT_ONLY',
        'WHATSAPP',
        updatedBy
      );
    }
    if (payload.afterSubmit !== undefined) {
      await upsertSetting(
        'whatsapp.afterSubmit',
        payload.afterSubmit === 'BUTTON_ONLY' ? 'BUTTON_ONLY' : 'AUTO_OPEN',
        'WHATSAPP',
        updatedBy
      );
    }
    if (payload.desktopMode !== undefined) {
      await upsertSetting(
        'whatsapp.desktopMode',
        payload.desktopMode === 'QR' ? 'QR' : 'WEB',
        'WHATSAPP',
        updatedBy
      );
    }
    const tpl = payload.messageTemplate ?? payload.template;
    if (tpl !== undefined) {
      await upsertSetting('whatsapp.messageTemplate', String(tpl), 'WHATSAPP', updatedBy);
    }
  },

  async saveBookingFormSettings(payload: Partial<BookingFormRuntimeConfig>, updatedBy?: string) {
    if (payload.maxRooms !== undefined) await upsertSetting('bookingForm.maxRooms', Number(payload.maxRooms) || 6, 'BOOKING_FORM', updatedBy);
    if (payload.maxGuestsPerRoom !== undefined) await upsertSetting('bookingForm.maxGuestsPerRoom', Number(payload.maxGuestsPerRoom) || 4, 'BOOKING_FORM', updatedBy);
    if (payload.maxNights !== undefined) await upsertSetting('bookingForm.maxNights', Number(payload.maxNights) || 30, 'BOOKING_FORM', updatedBy);
    if (payload.emailRequired !== undefined || payload.requireEmail !== undefined) {
      await upsertSetting('bookingForm.emailRequired', Boolean(payload.emailRequired ?? payload.requireEmail), 'BOOKING_FORM', updatedBy);
    }
    if (payload.consentText !== undefined) {
      await upsertSetting('bookingForm.consentText', String(payload.consentText).trim(), 'BOOKING_FORM', updatedBy);
    }
    if (payload.turnstileEnabled !== undefined) {
      await upsertSetting('bookingForm.turnstileEnabled', Boolean(payload.turnstileEnabled), 'BOOKING_FORM', updatedBy);
    }
    if (payload.duplicateWindowMinutes !== undefined) {
      await upsertSetting('bookingForm.duplicateWindowMinutes', Number(payload.duplicateWindowMinutes) || 30, 'BOOKING_FORM', updatedBy);
    }
    if (payload.thankYouHeadline !== undefined) {
      await upsertSetting('bookingForm.thankYouHeadline', String(payload.thankYouHeadline).trim(), 'BOOKING_FORM', updatedBy);
    }
    if (payload.thankYouSubtext !== undefined) {
      await upsertSetting('bookingForm.thankYouSubtext', String(payload.thankYouSubtext).trim(), 'BOOKING_FORM', updatedBy);
    }
  },

  async saveReviewsSettings(payload: Partial<ReviewsRuntimeConfig>, updatedBy?: string) {
    const keys: Array<keyof ReviewsRuntimeConfig> = [
      'googleRating',
      'googleCount',
      'googleProfileUrl',
      'tripadvisorRating',
      'tripadvisorCount',
      'tripadvisorProfileUrl',
    ];
    for (const k of keys) {
      if (payload[k] !== undefined) {
        await upsertSetting(`reviews.${k}`, String(payload[k] ?? '').trim(), 'REVIEWS', updatedBy);
      }
    }
  },
};
