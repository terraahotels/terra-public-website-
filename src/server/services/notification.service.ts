import nodemailer from 'nodemailer';
import type { Prisma } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/db';
import { escapeHtml } from '../utils/crypto';
import { settingsService, type SmtpRuntimeConfig } from './settings.service';

export function interpolateText(template: string, variables: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = variables[key];
    return val === undefined || val === null ? '' : String(val);
  });
}

export function interpolateHtmlEscaped(template: string, variables: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = variables[key];
    return escapeHtml(val);
  });
}

export function renderBrandedEmailHtml(params: {
  title: string;
  bodyHtml: string;
  summaryRows?: Array<{ label: string; value: string }>;
  ctaLabel?: string;
  ctaUrl?: string;
  disclaimer?: string;
}): string {
  const siteUrl = (env.PUBLIC_SITE_URL || env.APP_URL || 'https://www.terraahotels.com').replace(/\/$/, '');
  const summaryTable =
    params.summaryRows && params.summaryRows.length > 0
      ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;margin:20px 0;border:1px solid #DAD3C4;background:#FFFFFF;">
          ${params.summaryRows
            .map(
              (row) => `<tr>
                <td style="padding:10px 14px;border-bottom:1px solid #E6E0D4;font-family:Manrope,Arial,sans-serif;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#6B6B63;width:36%;">${escapeHtml(row.label)}</td>
                <td style="padding:10px 14px;border-bottom:1px solid #E6E0D4;font-family:Manrope,Arial,sans-serif;font-size:14px;color:#0E1A22;font-weight:600;">${escapeHtml(row.value)}</td>
              </tr>`
            )
            .join('')}
        </table>`
      : '';

  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `<p style="margin:24px 0 8px;"><a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background:#A8262C;color:#FFFFFF;text-decoration:none;font-family:Manrope,Arial,sans-serif;font-size:12px;letter-spacing:0.18em;text-transform:uppercase;font-weight:600;padding:13px 24px;">${escapeHtml(params.ctaLabel)}</a></p>`
      : '';

  const disclaimerText =
    params.disclaimer ??
    'This is a booking request, not a confirmed reservation. Our reservations team will contact you to confirm room availability and final tariff.';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F4F0E8;color:#24251F;font-family:Manrope,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F0E8;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border:1px solid #DAD3C4;">
          <tr>
            <td style="background:#0E1A22;padding:24px 28px;border-bottom:2px solid #E6BE55;">
              <div style="font-family:Georgia,serif;font-size:22px;letter-spacing:0.16em;color:#F4F0E8;text-transform:uppercase;">TERRAA HOTELS</div>
              <div style="font-family:Manrope,Arial,sans-serif;font-size:10px;letter-spacing:0.24em;color:#E6BE55;text-transform:uppercase;margin-top:4px;">Himalayan Hospitality &bull; Himachal Pradesh</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 14px;font-family:Georgia,serif;font-weight:400;font-size:26px;line-height:1.2;color:#0E1A22;">${escapeHtml(params.title)}</h1>
              <div style="font-size:14px;line-height:1.65;color:#24251F;">${params.bodyHtml}</div>
              ${summaryTable}
              ${ctaBlock}
              <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #E6E0D4;font-size:12px;line-height:1.5;color:#6B6B63;">${escapeHtml(disclaimerText)}</p>
            </td>
          </tr>
          <tr>
            <td style="background:#0E1A22;padding:18px 28px;font-size:11px;color:#A9B5BE;line-height:1.5;">
              Terraa Hotels &bull; <a href="${escapeHtml(siteUrl)}" style="color:#E6BE55;text-decoration:none;">${escapeHtml(siteUrl)}</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>|<\/div>|<\/tr>|<\/h\d>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&bull;/g, '•')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

let cachedTransporter: nodemailer.Transporter | null = null;
let cachedKey = '';
let customTestTransporter: nodemailer.Transporter | null = null;

export function setTestTransporter(transporter: nodemailer.Transporter | null) {
  customTestTransporter = transporter;
}

export function invalidateSmtpCache() {
  cachedTransporter = null;
  cachedKey = '';
}

async function resolveTransporter(): Promise<{
  transporter: nodemailer.Transporter | null;
  config: SmtpRuntimeConfig;
}> {
  const config = await settingsService.getSmtpConfig(true);
  if (customTestTransporter) {
    return { transporter: customTestTransporter, config };
  }
  if (!config.enabled || !config.host || !config.user) {
    return { transporter: null, config };
  }
  const cacheSignature = `${config.host}:${config.port}:${config.secure}:${config.user}:${config.password.length}`;
  if (!cachedTransporter || cachedKey !== cacheSignature) {
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.user,
        pass: config.password,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
    });
    cachedKey = cacheSignature;
  }
  return { transporter: cachedTransporter, config };
}

const BACKOFF_MS = [60_000, 5 * 60_000, 30 * 60_000];
let workerTimer: NodeJS.Timeout | null = null;
let workerRunning = false;

async function syncLeadEmailStatus(
  leadId: string | null,
  eventKey: string,
  status: 'SENT' | 'FAILED' | 'SKIPPED',
  errorMessage?: string | null
) {
  if (!leadId) return;
  const isGuest = eventKey === 'BOOKING_REQUEST_GUEST';
  const isTeam = eventKey === 'BOOKING_REQUEST_TEAM';
  if (!isGuest && !isTeam) return;

  await prisma.lead
    .update({
      where: { id: leadId },
      data: {
        ...(isGuest ? { guestEmailStatus: status } : {}),
        ...(isTeam ? { teamEmailStatus: status } : {}),
        ...(errorMessage ? { emailError: errorMessage.slice(0, 500) } : {}),
      },
    })
    .catch(() => {});

  await prisma.leadActivity
    .create({
      data: {
        leadId,
        activityType: status === 'SENT' ? 'EMAIL_SENT' : 'EMAIL_FAILED',
        description:
          status === 'SENT'
            ? `${isGuest ? 'Guest acknowledgement' : 'Team notification'} email delivered.`
            : `${isGuest ? 'Guest acknowledgement' : 'Team notification'} email ${status.toLowerCase()}: ${errorMessage || 'Unknown SMTP error'}`,
      },
    })
    .catch(() => {});
}

export const notificationService = {
  invalidateSmtpCache,

  async verifyConnection(): Promise<{ ok: boolean; error?: string }> {
    const { transporter, config } = await resolveTransporter();
    if (!config.enabled) {
      return { ok: false, error: 'SMTP is currently disabled in settings.' };
    }
    if (!transporter) {
      return { ok: false, error: 'SMTP host and username are required.' };
    }
    try {
      await transporter.verify();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'SMTP verification failed.' };
    }
  },

  async sendTest(toEmail: string): Promise<{ ok: boolean; messageId?: string; error?: string }> {
    const { transporter, config } = await resolveTransporter();
    if (!transporter) {
      return { ok: false, error: 'SMTP is not configured or disabled.' };
    }
    const html = renderBrandedEmailHtml({
      title: 'SMTP Connection Verified',
      bodyHtml: `<p>This is a test email sent from the <strong>Terraa Hotels Admin Panel</strong>.</p><p>Your SMTP host (<code>${escapeHtml(config.host)}:${config.port}</code>) is configured and delivering messages.</p>`,
      disclaimer: 'Automated test message from Terraa Hotels Admin Settings.',
    });
    try {
      const info = await transporter.sendMail({
        from: `${config.fromName} <${config.fromEmail}>`,
        to: toEmail,
        replyTo: config.replyTo || config.fromEmail,
        subject: '[Terraa Hotels] SMTP Test Email',
        html,
        text: htmlToPlainText(html),
      });
      return { ok: true, messageId: info.messageId };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to send test email.' };
    }
  },

  async enqueueEmail(params: {
    eventKey: string;
    leadId?: string | null;
    recipientEmail: string;
    replyTo?: string | null;
    subject: string;
    htmlBody: string;
    textBody?: string;
    payload?: Record<string, unknown>;
  }) {
    const notification = await prisma.notification.create({
      data: {
        eventKey: params.eventKey,
        leadId: params.leadId ?? null,
        recipientEmail: params.recipientEmail,
        replyTo: params.replyTo ?? null,
        subject: params.subject,
        htmlBody: params.htmlBody,
        textBody: params.textBody || htmlToPlainText(params.htmlBody),
        payload: (params.payload || {}) as Prisma.InputJsonValue,
        channel: 'EMAIL',
        status: 'QUEUED',
        attempts: 0,
        maxAttempts: 3,
        nextAttemptAt: new Date(),
      },
    });
    return notification;
  },

  async processQueue(options?: { forceImmediate?: boolean }): Promise<{ processed: number; sent: number; failed: number }> {
    if (workerRunning && !options?.forceImmediate) {
      return { processed: 0, sent: 0, failed: 0 };
    }
    workerRunning = true;
    let processed = 0;
    let sent = 0;
    let failed = 0;

    try {
      const now = new Date();
      const jobs = await prisma.notification.findMany({
        where: {
          status: 'QUEUED',
          channel: 'EMAIL',
          ...(options?.forceImmediate ? {} : { OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] }),
        },
        orderBy: { createdAt: 'asc' },
        take: 15,
      });

      if (jobs.length === 0) return { processed: 0, sent: 0, failed: 0 };

      const { transporter, config } = await resolveTransporter();

      for (const job of jobs) {
        processed += 1;

        if (!config.enabled && !customTestTransporter) {
          await prisma.notification.update({
            where: { id: job.id },
            data: {
              status: 'SKIPPED',
              errorMessage: 'SMTP is disabled in settings.',
            },
          });
          await syncLeadEmailStatus(job.leadId, job.eventKey, 'SKIPPED', 'SMTP is disabled in settings.');
          continue;
        }

        if (!transporter || !job.recipientEmail) {
          await prisma.notification.update({
            where: { id: job.id },
            data: {
              status: 'FAILED',
              attempts: job.attempts + 1,
              errorMessage: !job.recipientEmail ? 'Missing recipient email.' : 'SMTP transporter is not configured.',
            },
          });
          failed += 1;
          await syncLeadEmailStatus(
            job.leadId,
            job.eventKey,
            'FAILED',
            !job.recipientEmail ? 'Missing recipient email.' : 'SMTP transporter is not configured.'
          );
          continue;
        }

        const attemptNumber = job.attempts + 1;
        try {
          await transporter.sendMail({
            from: `${config.fromName} <${config.fromEmail}>`,
            to: job.recipientEmail,
            replyTo: job.replyTo || config.replyTo || config.fromEmail,
            subject: job.subject,
            html: job.htmlBody || `<p>${escapeHtml(job.subject)}</p>`,
            text: job.textBody || htmlToPlainText(job.htmlBody || job.subject),
          });

          await prisma.notification.update({
            where: { id: job.id },
            data: {
              status: 'SENT',
              attempts: attemptNumber,
              sentAt: new Date(),
              errorMessage: null,
            },
          });
          sent += 1;
          await syncLeadEmailStatus(job.leadId, job.eventKey, 'SENT', null);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'SMTP delivery error';
          const exhausted = attemptNumber >= job.maxAttempts;
          const backoffMs = BACKOFF_MS[Math.min(attemptNumber - 1, BACKOFF_MS.length - 1)] ?? 30 * 60_000;

          await prisma.notification.update({
            where: { id: job.id },
            data: {
              status: exhausted ? 'FAILED' : 'QUEUED',
              attempts: attemptNumber,
              errorMessage: msg.slice(0, 500),
              nextAttemptAt: exhausted ? null : new Date(Date.now() + backoffMs),
            },
          });

          if (exhausted) {
            failed += 1;
            await syncLeadEmailStatus(job.leadId, job.eventKey, 'FAILED', msg);
          }
        }
      }
    } finally {
      workerRunning = false;
    }

    return { processed, sent, failed };
  },

  startWorker(intervalMs = 15_000) {
    if (workerTimer || env.NODE_ENV === 'test') return;
    workerTimer = setInterval(() => {
      notificationService.processQueue().catch((err) => {
        console.error('[notification-worker] Queue processing error:', err);
      });
    }, intervalMs);
    workerTimer.unref();
  },

  stopWorker() {
    if (workerTimer) {
      clearInterval(workerTimer);
      workerTimer = null;
    }
  },

  async dispatch(params: {
    eventKey:
      | 'NEW_ENQUIRY'
      | 'LEAD_ASSIGNED'
      | 'FOLLOW_UP_DUE'
      | 'NEW_BOOKING'
      | 'PAYMENT_SUCCESS'
      | 'PAYMENT_FAILURE'
      | 'CANCELLATION_REQUEST'
      | 'NEW_CONTACT_ENQUIRY';
    recipientEmail?: string;
    recipientUserId?: string;
    variables: Record<string, unknown>;
  }) {
    try {
      const tpl = await prisma.notificationTemplate.findUnique({
        where: { eventKey: params.eventKey },
      });

      const subject = tpl
        ? interpolateText(tpl.subject, params.variables)
        : `[Terraa Hotels] ${params.eventKey}`;
      const bodyFragment = tpl
        ? interpolateHtmlEscaped(tpl.bodyHtml, params.variables)
        : `<p>Event: ${escapeHtml(params.eventKey)}</p>`;
      const htmlBody = renderBrandedEmailHtml({
        title: subject,
        bodyHtml: bodyFragment,
      });

      const notifyCfg = await settingsService.getNotifyConfig();
      const toEmail =
        params.recipientEmail || notifyCfg.defaultTeamEmails[0] || env.NOTIFICATION_ADMIN_EMAIL;

      const { transporter, config } = await resolveTransporter();
      let status = 'LOGGED';
      let errorMessage: string | null = null;

      if ((!tpl || tpl.enabled) && transporter && toEmail) {
        try {
          await transporter.sendMail({
            from: `${config.fromName} <${config.fromEmail}>`,
            to: toEmail,
            subject,
            html: htmlBody,
            text: htmlToPlainText(htmlBody),
          });
          status = 'SENT';
        } catch (mailErr) {
          status = 'FAILED';
          errorMessage = mailErr instanceof Error ? mailErr.message : 'SMTP error';
        }
      }

      return await prisma.notification.create({
        data: {
          eventKey: params.eventKey,
          recipientEmail: toEmail,
          recipientUserId: params.recipientUserId ?? null,
          subject,
          htmlBody,
          textBody: htmlToPlainText(htmlBody),
          payload: params.variables as Prisma.InputJsonValue,
          channel: config.enabled ? 'EMAIL' : 'IN_APP',
          status,
          attempts: status === 'SENT' || status === 'FAILED' ? 1 : 0,
          sentAt: status === 'SENT' ? new Date() : null,
          errorMessage,
        },
      });
    } catch (err) {
      console.error('[notification] Failed to dispatch notification:', err);
      return null;
    }
  },
};
