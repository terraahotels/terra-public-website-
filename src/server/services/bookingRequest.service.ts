import { prisma } from '../config/db';
import { env } from '../config/env';
import {
  calculateNights,
  formatHumanDate,
  formatIndianPhoneDisplay,
  normalizeIndianPhone,
  type BookingRequestInput,
} from '../../shared/validation/bookingRequest';
import { hashIp, normalizeWhatsAppDigits } from '../utils/crypto';
import { settingsService } from './settings.service';
import {
  interpolateHtmlEscaped,
  interpolateText,
  notificationService,
  renderBrandedEmailHtml,
} from './notification.service';

export async function generateNextRequestNumber(): Promise<{
  requestNumber: string;
  leadNumber: string;
}> {
  const nextVal = await prisma.$transaction(async (tx) => {
    const updated = await tx.requestCounter.upsert({
      where: { id: 'BOOKING_REQUEST' },
      update: { seq: { increment: 1 } },
      create: { id: 'BOOKING_REQUEST', seq: 1 },
    });
    return updated.seq;
  });

  const padded = String(nextVal).padStart(6, '0');
  const ref = `TH-REQ-${padded}`;
  return { requestNumber: ref, leadNumber: ref };
}

export async function verifyTurnstileToken(token?: string, remoteIp?: string): Promise<boolean> {
  const secret = (env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({
      secret,
      response: token,
      ...(remoteIp ? { remoteip: remoteIp } : {}),
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
    });
    const json = (await res.json()) as { success?: boolean };
    return Boolean(json.success);
  } catch {
    return false;
  }
}

export async function checkBookingRequestRateLimit(params: {
  ipHash: string;
  normalizedPhone: string;
}): Promise<{ allowed: boolean; reason?: string }> {
  const tenMinutesAgo = new Date(Date.now() - 10 * 60_000);
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60_000);

  const [ipCount, phoneCount] = await Promise.all([
    prisma.lead.count({
      where: {
        ipHash: params.ipHash,
        createdAt: { gte: tenMinutesAgo },
      },
    }),
    prisma.lead.count({
      where: {
        phone: { contains: params.normalizedPhone },
        createdAt: { gte: oneDayAgo },
      },
    }),
  ]);

  if (ipCount >= 5) {
    return {
      allowed: false,
      reason: 'Too many booking requests from this connection. Please wait a few minutes and try again.',
    };
  }
  if (phoneCount >= 20) {
    return {
      allowed: false,
      reason: 'Daily booking request limit reached for this phone number. Please contact our reservations desk directly.',
    };
  }
  return { allowed: true };
}

export function buildTemplateVariables(params: {
  ref: string;
  hotelName: string;
  destinationName: string;
  checkInIso: string;
  checkOutIso: string;
  nights: number;
  adults: number;
  children: number;
  rooms: number;
  name: string;
  phone: string;
  email: string;
  specialRequest: string;
  sourcePage: string;
  leadId?: string;
  submittedAt?: Date;
}): Record<string, string | number> {
  const siteUrl = (env.PUBLIC_SITE_URL || env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  const checkInFmt = formatHumanDate(params.checkInIso) || params.checkInIso;
  const checkOutFmt = formatHumanDate(params.checkOutIso) || params.checkOutIso;
  const reqText = params.specialRequest || 'None';
  const submittedStr = (params.submittedAt || new Date()).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return {
    ref: params.ref,
    hotel: params.hotelName,
    destination: params.destinationName,
    check_in: checkInFmt,
    checkIn: checkInFmt,
    check_out: checkOutFmt,
    checkOut: checkOutFmt,
    nights: params.nights,
    adults: params.adults,
    children: params.children,
    rooms: params.rooms,
    name: params.name,
    phone: params.phone,
    email: params.email || 'Not provided',
    request: reqText,
    specialRequest: reqText,
    source_page: params.sourcePage || 'WEBSITE',
    sourcePage: params.sourcePage || 'WEBSITE',
    submitted_at: submittedStr,
    adminUrl: params.leadId ? `${siteUrl}/admin?tab=requests&id=${params.leadId}` : `${siteUrl}/admin`,
    thankYouUrl: `${siteUrl}/booking/thank-you?ref=${encodeURIComponent(params.ref)}`,
  };
}

export function buildWhatsAppPayload(params: {
  template: string;
  targetNumber: string;
  variables: Record<string, string | number>;
}) {
  const waText = interpolateText(params.template, params.variables).trim();
  const digits = normalizeWhatsAppDigits(params.targetNumber);
  const whatsappUrl = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(waText)}`
    : `https://wa.me/?text=${encodeURIComponent(waText)}`;
  return { waText, whatsappUrl, digits };
}

export async function queueEmailsForLead(
  leadId: string,
  target: 'guest' | 'team' | 'both' = 'both'
) {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    include: { hotel: { include: { destination: true } } },
  });
  if (!lead) return;

  const [notifyCfg, smtpCfg, waCfg] = await Promise.all([
    settingsService.getNotifyConfig(),
    settingsService.getSmtpConfig(false),
    settingsService.getWhatsAppConfig(),
  ]);

  const ref = lead.requestNumber || lead.leadNumber;
  const hotelName = lead.hotel?.name || lead.destination || 'Any Terraa hotel';
  const destinationName = lead.hotel?.destination?.name || lead.destination || 'Himachal Pradesh';
  const checkInIso = lead.checkIn ? lead.checkIn.toISOString().slice(0, 10) : '';
  const checkOutIso = lead.checkOut ? lead.checkOut.toISOString().slice(0, 10) : '';
  const nights = lead.nights ?? (checkInIso && checkOutIso ? calculateNights(checkInIso, checkOutIso) : 1);

  const vars = buildTemplateVariables({
    ref,
    hotelName,
    destinationName,
    checkInIso,
    checkOutIso,
    nights,
    adults: lead.adults,
    children: lead.children,
    rooms: lead.rooms,
    name: lead.guestName,
    phone: lead.phone,
    email: lead.email || '',
    specialRequest: lead.specialRequest || lead.message || '',
    sourcePage: lead.sourcePage || 'WEBSITE',
    leadId: lead.id,
    submittedAt: lead.createdAt,
  });

  const targetNumber =
    waCfg.usePerHotelNumber && lead.hotel?.whatsappNumber
      ? lead.hotel.whatsappNumber
      : waCfg.defaultNumber;
  const { whatsappUrl } = buildWhatsAppPayload({
    template: waCfg.messageTemplate,
    targetNumber,
    variables: vars,
  });

  const summaryRows = [
    { label: 'Reference', value: ref },
    { label: 'Hotel', value: hotelName },
    { label: 'Check-in', value: String(vars.check_in) },
    { label: 'Check-out', value: String(vars.check_out) },
    { label: 'Nights', value: String(nights) },
    { label: 'Guests & Rooms', value: `${lead.adults} adult(s), ${lead.children} child(ren) · ${lead.rooms} room(s)` },
    { label: 'Guest', value: lead.guestName },
    { label: 'Phone', value: lead.phone },
    ...(lead.email ? [{ label: 'Email', value: lead.email }] : []),
    ...(lead.specialRequest ? [{ label: 'Special Request', value: lead.specialRequest }] : []),
  ];

  // 1. Guest acknowledgement email
  if (target === 'guest' || target === 'both') {
    if (!notifyCfg.guestEmailEnabled || !lead.email) {
      await prisma.lead.update({
        where: { id: lead.id },
        data: { guestEmailStatus: 'SKIPPED' },
      });
    } else {
      const tpl = await prisma.notificationTemplate.findUnique({
        where: { eventKey: 'BOOKING_REQUEST_GUEST' },
      });
      const subject = tpl
        ? interpolateText(tpl.subject, vars)
        : `We have your request — ${hotelName}, ${vars.check_in} to ${vars.check_out} (${ref})`;
      const bodyFragment = tpl
        ? interpolateHtmlEscaped(tpl.bodyHtml, vars)
        : `<p>Thank you, ${vars.name}. We have received your booking request for <strong>${vars.hotel}</strong>.</p>`;

      const htmlBody = renderBrandedEmailHtml({
        title: `Request received (${ref})`,
        bodyHtml: bodyFragment,
        summaryRows,
        ctaLabel: notifyCfg.whatsappRedirectEnabled ? 'Continue on WhatsApp' : 'View Request Summary',
        ctaUrl: notifyCfg.whatsappRedirectEnabled ? whatsappUrl : String(vars.thankYouUrl),
        disclaimer:
          'This is a booking request, not a confirmed reservation. Your stay is confirmed only after our team confirms availability.',
      });

      await notificationService.enqueueEmail({
        eventKey: 'BOOKING_REQUEST_GUEST',
        leadId: lead.id,
        recipientEmail: lead.email,
        replyTo: lead.hotel?.reservationEmail || smtpCfg.replyTo || smtpCfg.fromEmail,
        subject,
        htmlBody,
        payload: vars,
      });

      await prisma.lead.update({
        where: { id: lead.id },
        data: { guestEmailStatus: 'PENDING' },
      });
    }
  }

  // 2. Team notification email (per-hotel reservationEmail + ccEmails, fallback to defaultTeamEmails)
  if (target === 'team' || target === 'both') {
    const teamRecipients = new Set<string>();
    if (lead.hotel?.reservationEmail) {
      lead.hotel.reservationEmail
        .split(/[,;\n]+/)
        .map((e) => e.trim())
        .filter((e) => e.includes('@'))
        .forEach((e) => teamRecipients.add(e));
    }
    if (lead.hotel?.ccEmails) {
      lead.hotel.ccEmails
        .split(/[,;\n]+/)
        .map((e) => e.trim())
        .filter((e) => e.includes('@'))
        .forEach((e) => teamRecipients.add(e));
    }
    if (teamRecipients.size === 0) {
      notifyCfg.defaultTeamEmails.forEach((e) => teamRecipients.add(e));
    }

    const recipientsList = Array.from(teamRecipients);
    if (!notifyCfg.teamEmailEnabled || recipientsList.length === 0) {
      await prisma.lead.update({
        where: { id: lead.id },
        data: { teamEmailStatus: 'SKIPPED' },
      });
    } else {
      const tpl = await prisma.notificationTemplate.findUnique({
        where: { eventKey: 'BOOKING_REQUEST_TEAM' },
      });
      const subject = tpl
        ? interpolateText(tpl.subject, vars)
        : `New booking request · ${hotelName} · ${vars.check_in}–${vars.check_out} · ${lead.guestName} (${ref})`;
      const bodyFragment = tpl
        ? interpolateHtmlEscaped(tpl.bodyHtml, vars)
        : `<p>A new booking request has been submitted from <strong>${vars.source_page}</strong>.</p>`;

      const guestDigits = normalizeWhatsAppDigits(lead.phone);
      const replyWaUrl = guestDigits
        ? `https://wa.me/${guestDigits}?text=${encodeURIComponent(
            `Hello ${lead.guestName}, this is Terraa Hotels Reservations regarding your stay request ${ref} for ${hotelName} (${vars.check_in} to ${vars.check_out}).`
          )}`
        : String(vars.adminUrl);

      const htmlBody = renderBrandedEmailHtml({
        title: `New Booking Request · ${ref}`,
        bodyHtml: bodyFragment,
        summaryRows,
        ctaLabel: 'Reply to Guest on WhatsApp',
        ctaUrl: replyWaUrl,
        disclaimer: `Open in Admin Panel: ${vars.adminUrl}`,
      });

      await notificationService.enqueueEmail({
        eventKey: 'BOOKING_REQUEST_TEAM',
        leadId: lead.id,
        recipientEmail: recipientsList.join(', '),
        replyTo: lead.email || smtpCfg.replyTo || smtpCfg.fromEmail,
        subject,
        htmlBody,
        payload: vars,
      });

      await prisma.lead.update({
        where: { id: lead.id },
        data: { teamEmailStatus: 'PENDING' },
      });
    }
  }
}

export const bookingRequestService = {
  async createRequest(
    input: BookingRequestInput,
    meta: { ip: string; userAgent?: string }
  ) {
    const [waCfg, formCfg, notifyCfg] = await Promise.all([
      settingsService.getWhatsAppConfig(),
      settingsService.getBookingFormConfig(),
      settingsService.getNotifyConfig(),
    ]);

    const normalizedPhone = normalizeIndianPhone(input.phone);
    const displayPhone = formatIndianPhoneDisplay(normalizedPhone);
    const ipHash = hashIp(meta.ip);
    const nights = calculateNights(input.checkIn, input.checkOut);

    // Resolve hotel if specified (by id or slug)
    let hotel = null;
    if (input.hotelId) {
      hotel = await prisma.hotel.findUnique({
        where: { id: input.hotelId },
        include: { destination: true },
      });
    } else if (input.hotelSlug && input.hotelSlug !== 'any') {
      hotel = await prisma.hotel.findUnique({
        where: { slug: input.hotelSlug },
        include: { destination: true },
      });
    }

    const extraNotes: string[] = [];
    if (input.roomName) extraNotes.push(`Preferred room: ${input.roomName}`);
    if (input.promoCode) extraNotes.push(`Offer code: ${input.promoCode}`);
    if (input.specialRequest) extraNotes.push(input.specialRequest);
    const combinedSpecialRequest = extraNotes.join(' | ');

    // Duplicate merge check within configured window
    const windowStart = new Date(Date.now() - formCfg.duplicateWindowMinutes * 60_000);
    const checkInDate = new Date(`${input.checkIn}T00:00:00.000Z`);
    const checkOutDate = new Date(`${input.checkOut}T00:00:00.000Z`);

    const existing = await prisma.lead.findFirst({
      where: {
        phone: displayPhone,
        hotelId: hotel ? hotel.id : null,
        checkIn: checkInDate,
        checkOut: checkOutDate,
        createdAt: { gte: windowStart },
      },
      orderBy: { createdAt: 'desc' },
    });

    const targetNumber =
      waCfg.usePerHotelNumber && hotel?.whatsappNumber
        ? hotel.whatsappNumber
        : waCfg.defaultNumber;

    const hotelLabel = hotel?.name || input.destination || 'Any Terraa hotel';
    const destLabel = hotel?.destination?.name || input.destination || 'Himachal Pradesh';

    if (existing) {
      const ref = existing.requestNumber || existing.leadNumber;
      await prisma.leadActivity.create({
        data: {
          leadId: existing.id,
          activityType: 'DUPLICATE_SUBMISSION',
          description: `Duplicate submission detected within ${formCfg.duplicateWindowMinutes} min window from ${input.sourcePage || 'HOME_HERO'}. Returned existing reference ${ref}.`,
        },
      });

      const vars = buildTemplateVariables({
        ref,
        hotelName: hotelLabel,
        destinationName: destLabel,
        checkInIso: input.checkIn,
        checkOutIso: input.checkOut,
        nights,
        adults: input.adults,
        children: input.children,
        rooms: input.rooms,
        name: input.fullName,
        phone: displayPhone,
        email: input.email || '',
        specialRequest: combinedSpecialRequest,
        sourcePage: input.sourcePage || 'HOME_HERO',
        leadId: existing.id,
      });

      const { waText, whatsappUrl } = buildWhatsAppPayload({
        template: waCfg.messageTemplate,
        targetNumber,
        variables: vars,
      });

      return {
        deduplicated: true,
        leadId: existing.id,
        ref,
        whatsappUrl: notifyCfg.whatsappRedirectEnabled ? whatsappUrl : '',
        whatsappText: waText,
        waText,
        autoOpen: notifyCfg.whatsappRedirectEnabled && waCfg.afterSubmit === 'AUTO_OPEN',
        desktopMode: waCfg.desktopMode,
        thankYouUrl: `/booking/thank-you?ref=${encodeURIComponent(ref)}`,
      };
    }

    const { requestNumber, leadNumber } = await generateNextRequestNumber();
    const vars = buildTemplateVariables({
      ref: requestNumber,
      hotelName: hotelLabel,
      destinationName: destLabel,
      checkInIso: input.checkIn,
      checkOutIso: input.checkOut,
      nights,
      adults: input.adults,
      children: input.children,
      rooms: input.rooms,
      name: input.fullName,
      phone: displayPhone,
      email: input.email || '',
      specialRequest: combinedSpecialRequest,
      sourcePage: input.sourcePage || 'HOME_HERO',
    });

    const { waText, whatsappUrl, digits } = buildWhatsAppPayload({
      template: waCfg.messageTemplate,
      targetNumber,
      variables: vars,
    });

    const lead = await prisma.lead.create({
      data: {
        leadNumber,
        requestNumber,
        guestName: input.fullName,
        email: input.email || '',
        phone: displayPhone,
        hotelId: hotel?.id ?? null,
        destination: hotel?.destination?.name || input.destination || null,
        checkIn: checkInDate,
        checkOut: checkOutDate,
        nights,
        adults: input.adults,
        children: input.children,
        rooms: input.rooms,
        enquiryType: input.enquiryType || 'ROOM_BOOKING',
        specialRequest: combinedSpecialRequest || null,
        message: combinedSpecialRequest || null,
        source: input.sourcePage === 'EXPERIENCES' ? 'EXPERIENCES' : 'BOOKING_WIDGET',
        sourcePage: input.sourcePage || 'HOME_HERO',
        landingPage: input.landingPage || null,
        utmSource: input.utmSource || null,
        utmMedium: input.utmMedium || null,
        utmCampaign: input.utmCampaign || null,
        status: 'NEW',
        guestEmailStatus: 'PENDING',
        teamEmailStatus: 'PENDING',
        whatsappNumberUsed: digits || null,
        consentAt: new Date(),
        ipHash,
        userAgent: meta.userAgent ? meta.userAgent.slice(0, 250) : null,
      },
    });

    await prisma.leadActivity.create({
      data: {
        leadId: lead.id,
        activityType: 'REQUEST_CREATED',
        description: `Booking request ${requestNumber} submitted for ${hotelLabel} (${input.checkIn} to ${input.checkOut}, ${nights} night(s), ${input.adults}A/${input.children}C, ${input.rooms} room(s)) via ${input.sourcePage || 'HOME_HERO'}.`,
      },
    });

    // Queue emails into DB Notification table without awaiting SMTP network I/O
    await queueEmailsForLead(lead.id, 'both');

    // Trigger immediate async queue flush in non-test mode so emails dispatch swiftly
    if (env.NODE_ENV !== 'test') {
      setImmediate(() => {
        notificationService.processQueue().catch(() => {});
      });
    }

    return {
      deduplicated: false,
      leadId: lead.id,
      ref: requestNumber,
      whatsappUrl: notifyCfg.whatsappRedirectEnabled ? whatsappUrl : '',
      whatsappText: waText,
      waText,
      autoOpen: notifyCfg.whatsappRedirectEnabled && waCfg.afterSubmit === 'AUTO_OPEN',
      desktopMode: waCfg.desktopMode,
      thankYouUrl: `/booking/thank-you?ref=${encodeURIComponent(requestNumber)}`,
    };
  },
};
