import { Router } from 'express';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { Prisma } from '@prisma/client';
import { prisma, serializeDecimals } from '../config/db';
import { PERMISSIONS } from '../../shared/constants/index';
import {
  calculateNights,
  createBookingRequestSchema,
  formatHumanDate,
} from '../../shared/validation/bookingRequest';
import { leadUpdateSchema, videoReviewSchema } from '../../shared/validation/index';
import { requirePermission, type AuthUserContext } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/error';
import { fetchVimeoMeta, hashIp, normalizeVideoEmbedUrl, videoUrlProblem } from '../utils/crypto';
import { recordAuditLog } from '../utils/audit';
import { settingsService } from '../services/settings.service';
import {
  interpolateHtmlEscaped,
  interpolateText,
  notificationService,
  renderBrandedEmailHtml,
} from '../services/notification.service';
import {
  bookingRequestService,
  buildTemplateVariables,
  buildWhatsAppPayload,
  checkBookingRequestRateLimit,
  queueEmailsForLead,
  verifyTurnstileToken,
} from '../services/bookingRequest.service';

const router = Router();

const whatsappClickLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many requests.' },
});

function sanitizeTemplateHtml(rawHtml: string): string {
  return String(rawHtml || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    .replace(/javascript:/gi, '');
}

function canViewAllLeads(user?: AuthUserContext): boolean {
  if (!user) return false;
  if (user.roleName === 'Super Admin' || user.roleName === 'Sales Manager') return true;
  return user.permissions.includes(PERMISSIONS.LEADS_ASSIGN);
}

function assertLeadAccess(user: AuthUserContext | undefined, assignedTo: string | null) {
  if (canViewAllLeads(user)) return;
  if (!user || assignedTo !== user.id) {
    throw new AppError('You do not have permission to view or modify unassigned requests.', 403, 'FORBIDDEN_LEAD');
  }
}

function requireSuperAdminSettings(req: any, _res: any, next: any) {
  if (req.authUser?.roleName !== 'Super Admin') {
    return next(new AppError('Only Super Admin can manage SMTP and WhatsApp credentials.', 403));
  }
  next();
}

// ============================================================================
// PUBLIC BOOKING REQUEST, VIDEO REVIEWS & SAFE WIDGET CONFIG
// ============================================================================

router.get(
  ['/public-booking-config', '/booking-config'],
  asyncHandler(async (_req, res) => {
    const [hotels, bookingForm, whatsapp, reviews, notify] = await Promise.all([
      prisma.hotel.findMany({
        where: { status: { in: ['PUBLISHED', 'COMING_SOON'] } },
        select: {
          id: true,
          name: true,
          slug: true,
          city: true,
          state: true,
          status: true,
          category: true,
          startingPrice: true,
          destination: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { imageUrl: true } },
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      settingsService.getBookingFormConfig(),
      settingsService.getWhatsAppConfig(),
      settingsService.getReviewsConfig(),
      settingsService.getNotifyConfig(),
    ]);

    res.json({
      success: true,
      data: {
        hotels: serializeDecimals(
          hotels.map((h) => ({
            ...h,
            heroImage: h.images?.[0]?.imageUrl || '/images/hotel-tree-valley.jpg',
          }))
        ),
        bookingForm: {
          maxRooms: bookingForm.maxRooms,
          maxGuestsPerRoom: bookingForm.maxGuestsPerRoom,
          maxNights: bookingForm.maxNights,
          emailRequired: bookingForm.emailRequired,
          requireEmail: bookingForm.emailRequired,
          consentText: bookingForm.consentText,
          turnstileEnabled: bookingForm.turnstileEnabled,
          duplicateWindowMinutes: bookingForm.duplicateWindowMinutes,
          thankYouHeadline: bookingForm.thankYouHeadline,
          thankYouSubtext: bookingForm.thankYouSubtext,
        },
        whatsapp: {
          afterSubmit: whatsapp.afterSubmit,
          desktopMode: whatsapp.desktopMode,
          enabled: notify.whatsappRedirectEnabled,
          configured: Boolean(whatsapp.defaultNumber),
          hasNumber: Boolean(whatsapp.defaultNumber),
        },
        reviews,
      },
    });
  })
);

router.post(
  '/booking-requests',
  asyncHandler(async (req, res) => {
    // 1. Silent Honeypot trap: return 200 OK without saving or emailing
    const rawCompany = req.body?.company;
    if (typeof rawCompany === 'string' && rawCompany.trim().length > 0) {
      return res.status(200).json({
        success: true,
        ref: 'TH-REQ-000000',
        whatsappUrl: 'https://wa.me/',
        whatsappText: '',
        autoOpen: false,
        desktopMode: 'WEB',
        thankYouUrl: '/booking/thank-you?ref=TH-REQ-000000',
        data: {
          ref: 'TH-REQ-000000',
          whatsappUrl: 'https://wa.me/',
          whatsappText: '',
          autoOpen: false,
          desktopMode: 'WEB',
          thankYouUrl: '/booking/thank-you?ref=TH-REQ-000000',
        },
      });
    }

    const formCfg = await settingsService.getBookingFormConfig();

    // Support guestName alias for fullName if submitted by legacy callers
    const bodyNormalized = {
      ...req.body,
      fullName: req.body?.fullName ?? req.body?.guestName ?? '',
    };

    const schema = createBookingRequestSchema({
      maxRooms: formCfg.maxRooms,
      maxNights: formCfg.maxNights,
      requireEmail: formCfg.emailRequired,
    });
    const validation = schema.safeParse(bodyNormalized);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: validation.error.issues[0]?.message || 'Please check the highlighted fields.',
        details: validation.error.flatten().fieldErrors,
      });
    }
    const parsed = validation.data;

    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : req.ip) || '127.0.0.1';

    if (formCfg.turnstileEnabled) {
      const ok = await verifyTurnstileToken(parsed.turnstileToken, clientIp);
      if (!ok) {
        throw new AppError('Security verification failed. Please refresh and try again.', 400, 'TURNSTILE_FAILED');
      }
    }

    const ipHash = hashIp(clientIp);
    const rateCheck = await checkBookingRequestRateLimit({
      ipHash,
      normalizedPhone: parsed.phone.replace(/\D/g, '').slice(-10),
    });
    if (!rateCheck.allowed) {
      throw new AppError(rateCheck.reason || 'Too many requests.', 429, 'RATE_LIMIT_EXCEEDED');
    }

    const result = await bookingRequestService.createRequest(parsed, {
      ip: clientIp,
      userAgent: req.headers['user-agent'],
    });

    const status = result.deduplicated ? 200 : 201;
    res.status(status).json({
      success: true,
      ref: result.ref,
      whatsappUrl: result.whatsappUrl,
      whatsappText: result.whatsappText,
      autoOpen: result.autoOpen,
      desktopMode: result.desktopMode,
      thankYouUrl: result.thankYouUrl,
      deduplicated: result.deduplicated,
      data: result,
    });
  })
);

router.get(
  '/booking-requests/:ref/summary',
  asyncHandler(async (req, res) => {
    const ref = String(req.params.ref || '').trim();
    const lead = await prisma.lead.findFirst({
      where: {
        OR: [{ requestNumber: ref }, { leadNumber: ref }],
      },
      include: {
        hotel: { include: { destination: true } },
      },
    });

    if (!lead) {
      throw new AppError('Booking request reference not found.', 404, 'REQUEST_NOT_FOUND');
    }

    const [waCfg, formCfg, notifyCfg] = await Promise.all([
      settingsService.getWhatsAppConfig(),
      settingsService.getBookingFormConfig(),
      settingsService.getNotifyConfig(),
    ]);

    const checkInIso = lead.checkIn ? lead.checkIn.toISOString().slice(0, 10) : '';
    const checkOutIso = lead.checkOut ? lead.checkOut.toISOString().slice(0, 10) : '';
    const nights = lead.nights ?? (checkInIso && checkOutIso ? calculateNights(checkInIso, checkOutIso) : 1);
    const hotelName = lead.hotel?.name || lead.destination || 'Any Terraa hotel';
    const destName = lead.hotel?.destination?.name || lead.destination || 'Himachal Pradesh';
    const firstName = lead.guestName.split(/\s+/)[0] || 'Guest';

    const targetNumber =
      waCfg.usePerHotelNumber && lead.hotel?.whatsappNumber
        ? lead.hotel.whatsappNumber
        : waCfg.defaultNumber;

    const vars = buildTemplateVariables({
      ref: lead.requestNumber || lead.leadNumber,
      hotelName,
      destinationName: destName,
      checkInIso,
      checkOutIso,
      nights,
      adults: lead.adults,
      children: lead.children,
      rooms: lead.rooms,
      name: lead.guestName,
      phone: lead.phone,
      email: lead.email || '',
      specialRequest: lead.specialRequest || '',
      sourcePage: lead.sourcePage || 'WEBSITE',
      submittedAt: lead.createdAt,
    });

    const { whatsappUrl } = buildWhatsAppPayload({
      template: waCfg.messageTemplate,
      targetNumber,
      variables: vars,
    });

    // Mask contact info on public summary endpoint
    const maskedPhone = lead.phone.length > 6 ? `${lead.phone.slice(0, 6)}•••••${lead.phone.slice(-2)}` : lead.phone;
    const maskedEmail = lead.email.includes('@')
      ? `${lead.email.slice(0, 2)}•••@${lead.email.split('@')[1]}`
      : '';

    res.json({
      success: true,
      data: {
        ref: lead.requestNumber || lead.leadNumber,
        firstName,
        hotelName,
        hotelSlug: lead.hotel?.slug || null,
        destination: destName,
        checkIn: checkInIso,
        checkOut: checkOutIso,
        checkInFormatted: formatHumanDate(checkInIso),
        checkOutFormatted: formatHumanDate(checkOutIso),
        nights,
        adults: lead.adults,
        children: lead.children,
        rooms: lead.rooms,
        maskedPhone,
        maskedEmail,
        status: lead.status,
        whatsappUrl: notifyCfg.whatsappRedirectEnabled ? whatsappUrl : '',
        desktopMode: waCfg.desktopMode,
        headline: formCfg.thankYouHeadline,
        subtext: formCfg.thankYouSubtext,
        disclaimer:
          'This is a booking request, not a confirmed reservation. Booking is confirmed only after our team confirms availability.',
      },
    });
  })
);

router.post(
  '/booking-requests/:ref/whatsapp-click',
  whatsappClickLimiter,
  asyncHandler(async (req, res) => {
    const ref = String(req.params.ref || '').trim();
    const lead = await prisma.lead.findFirst({
      where: {
        OR: [{ requestNumber: ref }, { leadNumber: ref }],
      },
    });

    if (!lead) {
      return res.json({ success: true });
    }

    await prisma.lead.update({
      where: { id: lead.id },
      data: { whatsappRedirectedAt: new Date() },
    });

    await prisma.leadActivity.create({
      data: {
        leadId: lead.id,
        activityType: 'WHATSAPP_CLICKED',
        description: 'Guest opened WhatsApp chat from confirmation step.',
      },
    });

    res.json({ success: true });
  })
);

router.get(
  '/video-reviews',
  asyncHandler(async (req, res) => {
    const hotelSlug = typeof req.query.hotelSlug === 'string' ? req.query.hotelSlug.trim() : '';
    const hotelId = typeof req.query.hotelId === 'string' ? req.query.hotelId.trim() : '';

    const allPublished = await prisma.videoReview.findMany({
      where: { status: 'PUBLISHED', consentConfirmed: true },
      include: {
        hotel: {
          select: {
            id: true,
            name: true,
            slug: true,
            city: true,
            destination: { select: { name: true, slug: true } },
          },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      take: 24,
    });

    if (hotelSlug || hotelId) {
      const matching = allPublished.filter(
        (v) => (hotelSlug && v.hotel?.slug === hotelSlug) || (hotelId && v.hotelId === hotelId)
      );
      // Spec Section 4.1: on hotel detail show videos for that hotel if >= 3, otherwise show all published video reviews
      const effective = matching.length >= 3 ? matching : allPublished;
      return res.json({
        success: true,
        data: effective,
        hotelSpecificCount: matching.length,
      });
    }

    res.json({ success: true, data: allPublished });
  })
);

// ============================================================================
// ADMIN V4 DASHBOARD, BOOKING REQUESTS, SETTINGS & VIDEO REVIEWS
// ============================================================================

router.get(
  '/admin/dashboard-v4',
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  asyncHandler(async (req, res) => {
    const scopeWhere: Prisma.LeadWhereInput = canViewAllLeads(req.authUser)
      ? {}
      : { assignedTo: req.authUser?.id };

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);

    const [
      newToday,
      awaitingReply,
      confirmed7d,
      sentEmailsCount,
      failedEmailsCount,
      pendingEmailsCount,
      recentRequests,
      hotels,
      recent30dLeads,
      publishedHotelsCount,
      publishedVideosCount,
      pendingWrittenReviewsCount,
    ] = await Promise.all([
      prisma.lead.count({ where: { ...scopeWhere, createdAt: { gte: startOfToday } } }),
      prisma.lead.count({ where: { ...scopeWhere, status: 'NEW' } }),
      prisma.lead.count({
        where: {
          ...scopeWhere,
          status: { in: ['CONFIRMED', 'CONVERTED'] },
          updatedAt: { gte: sevenDaysAgo },
        },
      }),
      prisma.notification.count({
        where: { status: 'SENT', createdAt: { gte: sevenDaysAgo } },
      }),
      prisma.lead.count({
        where: {
          ...scopeWhere,
          OR: [{ guestEmailStatus: 'FAILED' }, { teamEmailStatus: 'FAILED' }],
        },
      }),
      prisma.notification.count({ where: { status: 'QUEUED' } }),
      prisma.lead.findMany({
        where: scopeWhere,
        include: {
          hotel: { select: { id: true, name: true, slug: true, city: true } },
          assignee: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      prisma.hotel.findMany({
        where: { status: { in: ['PUBLISHED', 'COMING_SOON'] } },
        select: { id: true, name: true, slug: true, city: true, status: true, sortOrder: true },
        orderBy: { sortOrder: 'asc' },
      }),
      prisma.lead.findMany({
        where: { ...scopeWhere, createdAt: { gte: thirtyDaysAgo } },
        select: { hotelId: true },
      }),
      prisma.hotel.count({ where: { status: 'PUBLISHED' } }),
      prisma.videoReview.count({ where: { status: 'PUBLISHED' } }),
      prisma.review.count({ where: { status: 'PENDING' } }),
    ]);

    const perHotelCountMap = new Map<string, number>();
    for (const l of recent30dLeads) {
      if (l.hotelId) {
        perHotelCountMap.set(l.hotelId, (perHotelCountMap.get(l.hotelId) || 0) + 1);
      }
    }

    const fourteenDaysAgo = new Date(Date.now() - 14 * 86_400_000);
    const [smtpCfg, notifyCfg, waCfg, requests7d, requestsPrev7d, opened7d, confirmedTotal, lastSmtpTest, pendingWritten, draftVideos] =
      await Promise.all([
        settingsService.getSmtpConfig(false),
        settingsService.getNotifyConfig(),
        settingsService.getWhatsAppConfig(),
        prisma.lead.count({ where: { ...scopeWhere, createdAt: { gte: sevenDaysAgo } } }),
        prisma.lead.count({ where: { ...scopeWhere, createdAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo } } }),
        prisma.lead.count({ where: { ...scopeWhere, createdAt: { gte: sevenDaysAgo }, whatsappRedirectedAt: { not: null } } }),
        prisma.lead.count({ where: { ...scopeWhere, status: { in: ['CONFIRMED', 'CONVERTED'] } } }),
        prisma.auditLog.findFirst({ where: { action: 'SMTP_TEST_SENT' }, orderBy: { createdAt: 'desc' } }),
        prisma.review.findMany({
          where: { status: 'PENDING' },
          include: { hotel: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 3,
        }),
        prisma.videoReview.findMany({
          where: { status: 'DRAFT' },
          include: { hotel: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 3,
        }),
      ]);

    const lastTestDetails = (lastSmtpTest?.details || null) as { ok?: boolean; error?: string } | null;

    res.json({
      success: true,
      data: {
        kpis: {
          newToday,
          awaitingReply,
          confirmed7d,
          confirmedTotal,
          requests7d,
          requestsPrev7d,
          whatsappOpenedPct: requests7d > 0 ? Math.round((opened7d / requests7d) * 100) : null,
          lastSmtpTest: lastSmtpTest
            ? { at: lastSmtpTest.createdAt, ok: lastTestDetails?.ok !== false, error: lastTestDetails?.error || null }
            : null,
          emailHealth: {
            sent7d: sentEmailsCount,
            failedLeads: failedEmailsCount,
            queued: pendingEmailsCount,
            smtpEnabled: smtpCfg.enabled,
            smtpConfigured: Boolean(smtpCfg.host && smtpCfg.user && smtpCfg.hasPassword),
          },
        },
        recentRequests: serializeDecimals(recentRequests),
        hotelsBreakdown: hotels.map((h) => ({
          ...h,
          requests30d: perHotelCountMap.get(h.id) || 0,
        })),
        counts: {
          publishedHotelsCount,
          publishedVideosCount,
          pendingWrittenReviewsCount,
        },
        notifications: {
          guestEmailEnabled: notifyCfg.guestEmailEnabled,
          teamEmailEnabled: notifyCfg.teamEmailEnabled,
          whatsappRedirectEnabled: notifyCfg.whatsappRedirectEnabled,
          teamRecipientCount: String(smtpCfg.teamRecipients || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean).length,
          whatsappNumber: waCfg.defaultNumber || '',
          smtpHost: smtpCfg.host || '',
        },
        reviewsToApprove: [
          ...pendingWritten.map((r) => ({ id: r.id, kind: 'WRITTEN', label: r.hotel?.name || 'Any hotel', guestName: r.guestName })),
          ...draftVideos.map((v) => ({ id: v.id, kind: 'VIDEO', label: v.hotel?.name || 'Any hotel', guestName: v.guestName })),
        ].slice(0, 5),
      },
    });
  })
);

router.get(
  '/admin/booking-requests/badge-count',
  requirePermission(PERMISSIONS.LEADS_VIEW),
  asyncHandler(async (req, res) => {
    const where: Prisma.LeadWhereInput = {
      status: 'NEW',
      ...(canViewAllLeads(req.authUser) ? {} : { assignedTo: req.authUser?.id }),
    };
    const count = await prisma.lead.count({ where });
    res.json({ success: true, count });
  })
);

router.get(
  '/admin/booking-requests/export.csv',
  requirePermission(PERMISSIONS.LEADS_EXPORT),
  asyncHandler(async (req, res) => {
    const where: Prisma.LeadWhereInput = canViewAllLeads(req.authUser)
      ? {}
      : { assignedTo: req.authUser?.id };

    const leads = await prisma.lead.findMany({
      where,
      include: {
        hotel: { select: { name: true } },
        assignee: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'Ref',
      'Guest Name',
      'Phone',
      'Email',
      'Hotel',
      'Destination',
      'Check-In',
      'Check-Out',
      'Nights',
      'Adults',
      'Children',
      'Rooms',
      'Source Page',
      'Guest Email',
      'Team Email',
      'WhatsApp Opened',
      'Status',
      'Assigned To',
      'Special Request',
      'Created At',
    ].join(',');

    const rows = leads.map((l) =>
      [
        l.requestNumber || l.leadNumber,
        l.guestName,
        l.phone,
        l.email,
        l.hotel?.name || 'Any Terraa hotel',
        l.destination || '',
        l.checkIn ? l.checkIn.toISOString().slice(0, 10) : '',
        l.checkOut ? l.checkOut.toISOString().slice(0, 10) : '',
        l.nights ?? '',
        l.adults,
        l.children,
        l.rooms,
        l.sourcePage || l.source,
        l.guestEmailStatus,
        l.teamEmailStatus,
        l.whatsappRedirectedAt ? l.whatsappRedirectedAt.toISOString() : 'No',
        l.status,
        l.assignee?.name || 'Unassigned',
        l.specialRequest || l.message || '',
        l.createdAt.toISOString(),
      ]
        .map(esc)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="terraa-booking-requests.csv"');
    res.send([header, ...rows].join('\n'));
  })
);

router.get(
  '/admin/booking-requests',
  requirePermission(PERMISSIONS.LEADS_VIEW),
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
    const hotelId = typeof req.query.hotelId === 'string' && req.query.hotelId ? req.query.hotelId : undefined;
    const sourcePage = typeof req.query.sourcePage === 'string' && req.query.sourcePage ? req.query.sourcePage : undefined;
    const emailIssue = req.query.emailIssue === 'true';
    const dateFrom = typeof req.query.dateFrom === 'string' && req.query.dateFrom ? req.query.dateFrom : undefined;
    const dateTo = typeof req.query.dateTo === 'string' && req.query.dateTo ? req.query.dateTo : undefined;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const rbacScope: Prisma.LeadWhereInput = canViewAllLeads(req.authUser)
      ? {}
      : { assignedTo: req.authUser?.id };

    const andClauses: Prisma.LeadWhereInput[] = [rbacScope];
    if (status && status !== 'ALL') andClauses.push({ status: status as any });
    if (hotelId && hotelId !== 'ALL') {
      if (hotelId === 'ANY') andClauses.push({ hotelId: null });
      else andClauses.push({ hotelId });
    }
    if (sourcePage && sourcePage !== 'ALL') andClauses.push({ sourcePage });
    if (emailIssue) {
      andClauses.push({
        OR: [{ guestEmailStatus: 'FAILED' }, { teamEmailStatus: 'FAILED' }],
      });
    }
    if (dateFrom || dateTo) {
      andClauses.push({
        createdAt: {
          ...(dateFrom ? { gte: new Date(`${dateFrom}T00:00:00.000Z`) } : {}),
          ...(dateTo ? { lte: new Date(`${dateTo}T23:59:59.999Z`) } : {}),
        },
      });
    }
    if (q) {
      andClauses.push({
        OR: [
          { requestNumber: { contains: q } },
          { leadNumber: { contains: q } },
          { guestName: { contains: q } },
          { phone: { contains: q } },
          { email: { contains: q } },
          { destination: { contains: q } },
        ],
      });
    }

    const where: Prisma.LeadWhereInput = { AND: andClauses };

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000);

    const [total, items, todayCount, awaitingCount, confirmedWeekCount, failedEmailsCount, unassignedCount] =
      await Promise.all([
        prisma.lead.count({ where }),
        prisma.lead.findMany({
          where,
          include: {
            hotel: { select: { id: true, name: true, slug: true, city: true } },
            assignee: { select: { id: true, name: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.lead.count({ where: { ...rbacScope, createdAt: { gte: startOfToday } } }),
        prisma.lead.count({ where: { ...rbacScope, status: 'NEW' } }),
        prisma.lead.count({
          where: {
            ...rbacScope,
            status: { in: ['CONFIRMED', 'CONVERTED'] },
            updatedAt: { gte: sevenDaysAgo },
          },
        }),
        prisma.lead.count({
          where: {
            ...rbacScope,
            OR: [{ guestEmailStatus: 'FAILED' }, { teamEmailStatus: 'FAILED' }],
          },
        }),
        prisma.lead.count({ where: { ...rbacScope, assignedTo: null } }),
      ]);

    res.json({
      success: true,
      data: serializeDecimals(items),
      summary: {
        todayCount,
        awaitingCount,
        confirmedWeekCount,
        failedEmailsCount,
        unassignedCount,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  })
);

router.get(
  '/admin/booking-requests/:id',
  requirePermission(PERMISSIONS.LEADS_VIEW),
  asyncHandler(async (req, res) => {
    const lead = await prisma.lead.findUnique({
      where: { id: req.params.id },
      include: {
        hotel: { select: { id: true, name: true, slug: true, city: true, whatsappNumber: true, reservationEmail: true } },
        assignee: { select: { id: true, name: true, email: true } },
        activities: {
          include: { author: { select: { id: true, name: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!lead) throw new AppError('Booking request not found.', 404);
    assertLeadAccess(req.authUser, lead.assignedTo);

    const emailLogs = await prisma.notification.findMany({
      where: { leadId: lead.id },
      select: {
        id: true,
        eventKey: true,
        recipientEmail: true,
        subject: true,
        status: true,
        attempts: true,
        maxAttempts: true,
        sentAt: true,
        errorMessage: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    res.json({
      success: true,
      data: serializeDecimals({
        ...lead,
        emailLogs,
      }),
    });
  })
);

router.patch(
  '/admin/booking-requests/:id',
  requirePermission(PERMISSIONS.LEADS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = leadUpdateSchema.parse(req.body);
    const existing = await prisma.lead.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Booking request not found.', 404);
    assertLeadAccess(req.authUser, existing.assignedTo);

    if (
      parsed.assignedTo !== undefined &&
      parsed.assignedTo !== existing.assignedTo &&
      !canViewAllLeads(req.authUser)
    ) {
      throw new AppError('Insufficient permission to reassign booking requests.', 403);
    }

    const activities: Array<{ activityType: string; description: string; scheduledAt?: Date | null }> = [];
    if (parsed.status && parsed.status !== existing.status) {
      activities.push({
        activityType: 'STATUS_CHANGE',
        description: `Status updated from ${existing.status} to ${parsed.status}${parsed.note ? ` — ${parsed.note}` : ''}`,
      });
    }
    if (parsed.assignedTo !== undefined && parsed.assignedTo !== existing.assignedTo) {
      let assigneeName = 'Unassigned';
      if (parsed.assignedTo) {
        const u = await prisma.user.findUnique({ where: { id: parsed.assignedTo }, select: { name: true } });
        if (u) assigneeName = u.name;
      }
      activities.push({
        activityType: 'ASSIGNED',
        description: parsed.assignedTo ? `Assigned to ${assigneeName}` : 'Unassigned',
      });
    }
    if (parsed.followUpAt) {
      const fDate = new Date(parsed.followUpAt);
      activities.push({
        activityType: 'FOLLOW_UP_SCHEDULED',
        description: `Follow-up scheduled for ${fDate.toISOString().slice(0, 16).replace('T', ' ')}`,
        scheduledAt: fDate,
      });
    } else if (parsed.note && !parsed.status) {
      activities.push({
        activityType: 'NOTE',
        description: parsed.note,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const l = await tx.lead.update({
        where: { id: existing.id },
        data: {
          ...(parsed.status ? { status: parsed.status } : {}),
          ...(parsed.assignedTo !== undefined ? { assignedTo: parsed.assignedTo } : {}),
          ...(parsed.followUpAt !== undefined
            ? { followUpAt: parsed.followUpAt ? new Date(parsed.followUpAt) : null }
            : {}),
          ...(parsed.estimatedValue !== undefined
            ? {
                estimatedValue:
                  parsed.estimatedValue !== null
                    ? new Prisma.Decimal(parsed.estimatedValue.toFixed(2))
                    : null,
              }
            : {}),
        },
      });

      for (const act of activities) {
        await tx.leadActivity.create({
          data: {
            leadId: l.id,
            activityType: act.activityType,
            description: act.description,
            scheduledAt: act.scheduledAt ?? null,
            createdBy: req.authUser?.id ?? null,
          },
        });
      }

      return tx.lead.findUnique({
        where: { id: l.id },
        include: {
          hotel: { select: { id: true, name: true, slug: true, city: true } },
          assignee: { select: { id: true, name: true, email: true } },
          activities: {
            include: { author: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
      });
    });

    await recordAuditLog({
      req,
      action: 'BOOKING_REQUEST_UPDATED',
      entity: 'Lead',
      entityId: existing.id,
      details: { status: updated?.status, assignedTo: updated?.assignedTo },
    });

    res.json({ success: true, data: serializeDecimals(updated) });
  })
);

router.post(
  '/admin/booking-requests/:id/notes',
  requirePermission(PERMISSIONS.LEADS_MANAGE),
  asyncHandler(async (req, res) => {
    const existing = await prisma.lead.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Booking request not found.', 404);
    assertLeadAccess(req.authUser, existing.assignedTo);

    const note = String(req.body?.note ?? req.body?.description ?? '').trim();
    const activityType = String(req.body?.activityType || 'NOTE').toUpperCase();
    if (note.length < 2) {
      throw new AppError('Please enter a note of at least 2 characters.', 422);
    }

    const created = await prisma.leadActivity.create({
      data: {
        leadId: existing.id,
        activityType,
        description: note,
        createdBy: req.authUser?.id ?? null,
      },
      include: { author: { select: { id: true, name: true } } },
    });

    res.status(201).json({ success: true, data: created });
  })
);

router.post(
  '/admin/booking-requests/:id/resend',
  requirePermission(PERMISSIONS.LEADS_MANAGE),
  asyncHandler(async (req, res) => {
    const existing = await prisma.lead.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Booking request not found.', 404);
    assertLeadAccess(req.authUser, existing.assignedTo);

    const targetRaw = String(req.body?.target || 'both').toLowerCase();
    const target: 'guest' | 'team' | 'both' =
      targetRaw === 'guest' || targetRaw === 'team' ? targetRaw : 'both';

    await queueEmailsForLead(existing.id, target);
    await prisma.leadActivity.create({
      data: {
        leadId: existing.id,
        activityType: 'EMAIL_RESEND',
        description: `Manual resend queued (${target}) by ${req.authUser?.name || 'Admin'}.`,
        createdBy: req.authUser?.id ?? null,
      },
    });

    const queueRes = await notificationService.processQueue({ forceImmediate: true });

    await recordAuditLog({
      req,
      action: 'BOOKING_REQUEST_EMAIL_RESENT',
      entity: 'Lead',
      entityId: existing.id,
      details: { target, ...queueRes },
    });

    const refreshed = await prisma.lead.findUnique({ where: { id: existing.id } });
    res.json({ success: true, data: serializeDecimals(refreshed), queue: queueRes });
  })
);

router.post(
  '/admin/booking-requests/:id/convert',
  requirePermission(PERMISSIONS.BOOKINGS_MANAGE),
  asyncHandler(async (req, res) => {
    const lead = await prisma.lead.findUnique({
      where: { id: req.params.id },
      include: { hotel: { include: { rooms: { where: { status: 'ACTIVE' }, orderBy: { sortOrder: 'asc' } } } } },
    });
    if (!lead) throw new AppError('Booking request not found.', 404);
    assertLeadAccess(req.authUser, lead.assignedTo);

    const targetHotelId = String(req.body?.hotelId || lead.hotelId || '');
    if (!targetHotelId) {
      throw new AppError('Please assign a specific Terraa property before converting to a confirmed booking.', 400);
    }

    let roomId = typeof req.body?.roomId === 'string' && req.body.roomId ? req.body.roomId : '';
    if (!roomId) {
      const firstRoom = await prisma.room.findFirst({
        where: { hotelId: targetHotelId, status: 'ACTIVE' },
        orderBy: { sortOrder: 'asc' },
      });
      if (!firstRoom) {
        throw new AppError('Add at least one active room to this hotel before converting a request to a booking.', 400);
      }
      roomId = firstRoom.id;
    }

    const totalAmountNum = Math.max(0, Number(req.body?.totalAmount ?? lead.estimatedValue ?? 0));
    const checkIn = lead.checkIn || new Date();
    const checkOut = lead.checkOut || new Date(Date.now() + 86_400_000);
    const nights = lead.nights || 1;
    const bookingRef = `TR-BK-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const booking = await prisma.$transaction(async (tx) => {
      const guest = await tx.guest.create({
        data: {
          name: lead.guestName,
          email: lead.email || 'reservations@terraahotels.com',
          phone: lead.phone,
        },
      });

      const bk = await tx.booking.create({
        data: {
          bookingReference: bookingRef,
          guestId: guest.id,
          hotelId: targetHotelId,
          roomId,
          guestName: lead.guestName,
          guestEmail: lead.email || 'reservations@terraahotels.com',
          guestPhone: lead.phone,
          specialRequests: lead.specialRequest || lead.message || null,
          checkIn,
          checkOut,
          nights,
          adults: lead.adults,
          children: lead.children,
          roomCount: lead.rooms,
          subtotal: new Prisma.Decimal(totalAmountNum.toFixed(2)),
          taxes: new Prisma.Decimal('0.00'),
          totalAmount: new Prisma.Decimal(totalAmountNum.toFixed(2)),
          paymentStatus: req.body?.paymentStatus === 'PAID' ? 'PAID' : 'PENDING',
          bookingStatus: 'CONFIRMED',
          bookingSource: 'CRM_CONVERTED',
        },
      });

      await tx.lead.update({
        where: { id: lead.id },
        data: {
          status: 'CONVERTED',
          hotelId: targetHotelId,
          convertedBookingId: bk.id,
        },
      });

      await tx.leadActivity.create({
        data: {
          leadId: lead.id,
          activityType: 'CONVERTED',
          description: `Converted to confirmed booking ${bookingRef} by ${req.authUser?.name || 'Admin'}.`,
          createdBy: req.authUser?.id ?? null,
        },
      });

      return bk;
    });

    await recordAuditLog({
      req,
      action: 'BOOKING_REQUEST_CONVERTED',
      entity: 'Booking',
      entityId: booking.id,
      details: { leadId: lead.id, bookingReference: booking.bookingReference },
    });

    res.status(201).json({ success: true, data: serializeDecimals(booking) });
  })
);

// ============================================================================
// ADMIN SETTINGS GROUPS (SMTP, WHATSAPP, TEMPLATES, BOOKING FORM, REVIEWS)
// ============================================================================

router.get(
  '/admin/settings/:group',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  asyncHandler(async (req, res) => {
    const group = req.params.group;

    if (group === 'smtp') {
      if (req.authUser?.roleName !== 'Super Admin') {
        throw new AppError('Only Super Admin can view SMTP settings.', 403);
      }
      const [smtp, notify] = await Promise.all([
        settingsService.getSmtpConfig(false),
        settingsService.getNotifyConfig(),
      ]);
      return res.json({
        success: true,
        data: {
          enabled: smtp.enabled,
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          user: smtp.user,
          hasPassword: smtp.hasPassword,
          fromName: smtp.fromName,
          fromEmail: smtp.fromEmail,
          replyTo: smtp.replyTo,
          teamRecipients: smtp.teamRecipients,
          guestEmailEnabled: notify.guestEmailEnabled,
          teamEmailEnabled: notify.teamEmailEnabled,
          whatsappRedirectEnabled: notify.whatsappRedirectEnabled,
        },
      });
    }

    if (group === 'whatsapp') {
      if (req.authUser?.roleName !== 'Super Admin') {
        throw new AppError('Only Super Admin can view WhatsApp routing settings.', 403);
      }
      const wa = await settingsService.getWhatsAppConfig();
      const hotels = await prisma.hotel.findMany({
        where: { status: { not: 'ARCHIVED' } },
        select: { id: true, name: true, slug: true, city: true, whatsappNumber: true, reservationEmail: true },
        orderBy: { sortOrder: 'asc' },
      });
      return res.json({ success: true, data: { ...wa, hotels } });
    }

    if (group === 'templates') {
      const templates = await prisma.notificationTemplate.findMany({
        where: { eventKey: { in: ['BOOKING_REQUEST_GUEST', 'BOOKING_REQUEST_TEAM'] } },
      });
      const sampleVars = buildTemplateVariables({
        ref: 'TH-REQ-000128',
        hotelName: 'Tree Valley by Terraa Hotels',
        destinationName: 'Manali',
        checkInIso: '2026-12-18',
        checkOutIso: '2026-12-21',
        nights: 3,
        adults: 2,
        children: 0,
        rooms: 1,
        name: 'Aarav Sharma',
        phone: '+91 98765 43210',
        email: 'aarav@example.com',
        specialRequest: 'Valley-facing room if available',
        sourcePage: 'HOTEL_DETAIL',
      });

      const guestTpl = templates.find((t) => t.eventKey === 'BOOKING_REQUEST_GUEST') || null;
      const teamTpl = templates.find((t) => t.eventKey === 'BOOKING_REQUEST_TEAM') || null;

      const buildPreview = (tpl: typeof guestTpl, isTeam: boolean) => {
        if (!tpl) return '';
        return renderBrandedEmailHtml({
          title: isTeam ? 'New Booking Request · TH-REQ-000128' : 'Request received (TH-REQ-000128)',
          bodyHtml: interpolateHtmlEscaped(tpl.bodyHtml, sampleVars),
          summaryRows: [
            { label: 'Reference', value: 'TH-REQ-000128' },
            { label: 'Hotel', value: 'Tree Valley by Terraa Hotels' },
            { label: 'Dates', value: `${sampleVars.check_in} to ${sampleVars.check_out} (3 nights)` },
            { label: 'Guests', value: '2 adults, 0 children · 1 room' },
          ],
          ctaLabel: isTeam ? 'Reply to Guest on WhatsApp' : 'Continue on WhatsApp',
          ctaUrl: 'https://wa.me/',
        });
      };

      return res.json({
        success: true,
        data: {
          guest: guestTpl ? { ...guestTpl, previewHtml: buildPreview(guestTpl, false) } : null,
          team: teamTpl ? { ...teamTpl, previewHtml: buildPreview(teamTpl, true) } : null,
        },
      });
    }

    if (group === 'booking-form') {
      const cfg = await settingsService.getBookingFormConfig();
      return res.json({ success: true, data: cfg });
    }

    if (group === 'reviews') {
      const cfg = await settingsService.getReviewsConfig();
      return res.json({ success: true, data: cfg });
    }

    throw new AppError(`Unknown settings group: ${group}`, 404);
  })
);

router.put(
  '/admin/settings/:group',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  asyncHandler(async (req, res, next) => {
    const group = req.params.group;

    if (group === 'smtp') {
      if (req.authUser?.roleName !== 'Super Admin') {
        throw new AppError('Only Super Admin can update SMTP settings.', 403);
      }
      const before = await settingsService.getSmtpConfig(false);
      await settingsService.saveSmtpSettings(req.body || {}, req.authUser.email);
      notificationService.invalidateSmtpCache();
      const after = await settingsService.getSmtpConfig(false);
      const notify = await settingsService.getNotifyConfig();

      await recordAuditLog({
        req,
        action: 'SETTINGS_SMTP_UPDATED',
        entity: 'WebsiteSetting',
        entityId: 'smtp',
        details: {
          before: { host: before.host, port: before.port, user: before.user, enabled: before.enabled },
          after: { host: after.host, port: after.port, user: after.user, enabled: after.enabled },
          passwordUpdated: Boolean(req.body?.password && String(req.body.password).trim()),
        },
      });

      return res.json({
        success: true,
        data: {
          enabled: after.enabled,
          host: after.host,
          port: after.port,
          secure: after.secure,
          user: after.user,
          hasPassword: after.hasPassword,
          fromName: after.fromName,
          fromEmail: after.fromEmail,
          replyTo: after.replyTo,
          teamRecipients: after.teamRecipients,
          guestEmailEnabled: notify.guestEmailEnabled,
          teamEmailEnabled: notify.teamEmailEnabled,
          whatsappRedirectEnabled: notify.whatsappRedirectEnabled,
        },
      });
    }

    if (group === 'whatsapp') {
      if (req.authUser?.roleName !== 'Super Admin') {
        throw new AppError('Only Super Admin can update WhatsApp settings.', 403);
      }
      const before = await settingsService.getWhatsAppConfig();
      await settingsService.saveWhatsAppSettings(req.body || {}, req.authUser.email);
      const after = await settingsService.getWhatsAppConfig();

      await recordAuditLog({
        req,
        action: 'SETTINGS_WHATSAPP_UPDATED',
        entity: 'WebsiteSetting',
        entityId: 'whatsapp',
        details: {
          before: { defaultNumber: before.defaultNumber, routing: before.routing, afterSubmit: before.afterSubmit },
          after: { defaultNumber: after.defaultNumber, routing: after.routing, afterSubmit: after.afterSubmit },
        },
      });

      return res.json({ success: true, data: after });
    }

    if (group === 'templates') {
      const eventKey =
        req.body?.eventKey === 'BOOKING_REQUEST_TEAM'
          ? 'BOOKING_REQUEST_TEAM'
          : 'BOOKING_REQUEST_GUEST';
      const subject = String(req.body?.subject || '').trim();
      const bodyHtml = sanitizeTemplateHtml(String(req.body?.bodyHtml || ''));
      const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : true;

      if (!subject) throw new AppError('Template subject is required.', 422);

      const updated = await prisma.notificationTemplate.upsert({
        where: { eventKey },
        update: { subject, bodyHtml, enabled },
        create: {
          eventKey,
          name: eventKey === 'BOOKING_REQUEST_TEAM' ? 'Team Booking Request Alert' : 'Guest Booking Request Received',
          subject,
          bodyHtml,
          enabled,
        },
      });

      await recordAuditLog({
        req,
        action: 'EMAIL_TEMPLATE_UPDATED',
        entity: 'NotificationTemplate',
        entityId: eventKey,
        details: { subject: interpolateText(subject, { ref: 'TH-REQ-000001' }), enabled },
      });

      return res.json({ success: true, data: updated });
    }

    if (group === 'booking-form') {
      await settingsService.saveBookingFormSettings(req.body || {}, req.authUser?.email);
      const after = await settingsService.getBookingFormConfig();
      await recordAuditLog({
        req,
        action: 'SETTINGS_BOOKING_FORM_UPDATED',
        entity: 'WebsiteSetting',
        entityId: 'bookingForm',
      });
      return res.json({ success: true, data: after });
    }

    if (group === 'reviews') {
      await settingsService.saveReviewsSettings(req.body || {}, req.authUser?.email);
      const after = await settingsService.getReviewsConfig();
      await recordAuditLog({
        req,
        action: 'SETTINGS_REVIEWS_UPDATED',
        entity: 'WebsiteSetting',
        entityId: 'reviews',
      });
      return res.json({ success: true, data: after });
    }

    // Fall through to legacy single setting key route in cms.routes.ts if not one of the 5 V4 groups
    return next();
  })
);

router.post(
  '/admin/settings/smtp/test',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  requireSuperAdminSettings,
  asyncHandler(async (req, res) => {
    const to = String(req.body?.to || req.authUser?.email || '').trim();
    if (!to || !to.includes('@')) {
      throw new AppError('Please provide a valid recipient email address for the test.', 422);
    }

    const result = await notificationService.sendTest(to);
    await recordAuditLog({
      req,
      action: 'SMTP_TEST_SENT',
      entity: 'WebsiteSetting',
      entityId: 'smtp',
      details: { to, ok: result.ok, error: result.error },
    });

    if (!result.ok) {
      return res.status(400).json({
        success: false,
        error: result.error || 'SMTP connection failed.',
      });
    }

    res.json({
      success: true,
      messageId: result.messageId,
      message: `Test email delivered to ${to}.`,
    });
  })
);

// ============================================================================
// ADMIN VIDEO REVIEWS & WRITTEN REVIEW QUICK STATUS
// ============================================================================

router.get(
  '/admin/video-reviews',
  requirePermission(PERMISSIONS.REVIEWS_MANAGE),
  asyncHandler(async (_req, res) => {
    const items = await prisma.videoReview.findMany({
      include: {
        hotel: { select: { id: true, name: true, slug: true, city: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: items });
  })
);

router.post(
  '/admin/video-reviews',
  requirePermission(PERMISSIONS.REVIEWS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = videoReviewSchema.parse(req.body);
    if (parsed.status === 'PUBLISHED' && !parsed.consentConfirmed) {
      throw new AppError('Guest consent must be confirmed before publishing a video review.', 422);
    }

    const urlProblem = videoUrlProblem(parsed.sourceType, parsed.videoUrl);
    if (urlProblem) throw new AppError(urlProblem, 422);
    const normalizedUrl = normalizeVideoEmbedUrl(parsed.sourceType, parsed.videoUrl);
    // Vimeo has no predictable thumbnail URL, so look the cover image and length up once when saving.
    const vimeo =
      parsed.sourceType === 'VIMEO' && (!parsed.posterUrl || !parsed.durationSec)
        ? await fetchVimeoMeta(parsed.videoUrl)
        : { posterUrl: null, durationSec: null };

    const created = await prisma.videoReview.create({
      data: {
        hotelId: parsed.hotelId || null,
        guestName: parsed.guestName,
        stayPeriod: parsed.stayPeriod || null,
        quote: parsed.quote,
        sourceType: parsed.sourceType,
        videoUrl: normalizedUrl,
        posterUrl: parsed.posterUrl || vimeo.posterUrl || null,
        durationSec: parsed.durationSec ?? vimeo.durationSec ?? null,
        sortOrder: parsed.sortOrder,
        status: parsed.status,
        consentConfirmed: parsed.consentConfirmed,
      },
      include: { hotel: { select: { id: true, name: true, slug: true } } },
    });

    await recordAuditLog({
      req,
      action: 'VIDEO_REVIEW_CREATED',
      entity: 'VideoReview',
      entityId: created.id,
      details: { guestName: created.guestName, status: created.status },
    });

    res.status(201).json({ success: true, data: created });
  })
);

router.patch(
  '/admin/video-reviews/reorder',
  requirePermission(PERMISSIONS.REVIEWS_MANAGE),
  asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
    await prisma.$transaction(
      ids.map((id, idx) =>
        prisma.videoReview.update({
          where: { id },
          data: { sortOrder: idx + 1 },
        })
      )
    );
    res.json({ success: true });
  })
);

router.patch(
  '/admin/video-reviews/:id',
  requirePermission(PERMISSIONS.REVIEWS_MANAGE),
  asyncHandler(async (req, res) => {
    const existing = await prisma.videoReview.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Video review not found.', 404);

    const parsed = videoReviewSchema.partial().parse(req.body);
    const nextConsent = parsed.consentConfirmed ?? existing.consentConfirmed;
    const nextStatus = parsed.status ?? existing.status;

    if (nextStatus === 'PUBLISHED' && !nextConsent) {
      throw new AppError('Guest consent must be confirmed before publishing a video review.', 422);
    }

    const nextSource = parsed.sourceType ?? existing.sourceType;
    if (parsed.videoUrl) {
      const urlProblem = videoUrlProblem(nextSource, parsed.videoUrl);
      if (urlProblem) throw new AppError(urlProblem, 422);
    }
    const nextUrl = parsed.videoUrl
      ? normalizeVideoEmbedUrl(nextSource, parsed.videoUrl)
      : existing.videoUrl;
    const urlChanged = Boolean(parsed.videoUrl) && nextUrl !== existing.videoUrl;
    const keepsPoster = parsed.posterUrl !== undefined ? Boolean(parsed.posterUrl) : Boolean(existing.posterUrl) && !urlChanged;
    const vimeo =
      nextSource === 'VIMEO' && (!keepsPoster || urlChanged)
        ? await fetchVimeoMeta(parsed.videoUrl || existing.videoUrl)
        : { posterUrl: null, durationSec: null };

    const updated = await prisma.videoReview.update({
      where: { id: existing.id },
      data: {
        ...(parsed.hotelId !== undefined ? { hotelId: parsed.hotelId || null } : {}),
        ...(parsed.guestName !== undefined ? { guestName: parsed.guestName } : {}),
        ...(parsed.stayPeriod !== undefined ? { stayPeriod: parsed.stayPeriod || null } : {}),
        ...(parsed.quote !== undefined ? { quote: parsed.quote } : {}),
        ...(parsed.sourceType !== undefined ? { sourceType: parsed.sourceType } : {}),
        videoUrl: nextUrl,
        ...(parsed.posterUrl
          ? { posterUrl: parsed.posterUrl }
          : vimeo.posterUrl
            ? { posterUrl: vimeo.posterUrl }
            : parsed.posterUrl !== undefined
              ? { posterUrl: null }
              : {}),
        ...(parsed.durationSec !== undefined && parsed.durationSec !== null
          ? { durationSec: parsed.durationSec }
          : vimeo.durationSec
            ? { durationSec: vimeo.durationSec }
            : parsed.durationSec !== undefined
              ? { durationSec: null }
              : {}),
        ...(parsed.sortOrder !== undefined ? { sortOrder: parsed.sortOrder } : {}),
        status: nextStatus,
        consentConfirmed: nextConsent,
      },
      include: { hotel: { select: { id: true, name: true, slug: true } } },
    });

    await recordAuditLog({
      req,
      action: 'VIDEO_REVIEW_UPDATED',
      entity: 'VideoReview',
      entityId: updated.id,
      details: { status: updated.status },
    });

    res.json({ success: true, data: updated });
  })
);

router.delete(
  '/admin/video-reviews/:id',
  requirePermission(PERMISSIONS.REVIEWS_MANAGE),
  asyncHandler(async (req, res) => {
    await prisma.videoReview.delete({ where: { id: req.params.id } });
    await recordAuditLog({
      req,
      action: 'VIDEO_REVIEW_DELETED',
      entity: 'VideoReview',
      entityId: req.params.id,
    });
    res.json({ success: true });
  })
);

router.patch(
  '/admin/reviews/:id/status',
  requirePermission(PERMISSIONS.REVIEWS_MANAGE),
  asyncHandler(async (req, res) => {
    const status = req.body?.status as 'PENDING' | 'PUBLISHED' | 'HIDDEN' | undefined;
    const verified = req.body?.verified !== undefined ? Boolean(req.body.verified) : undefined;
    const featuredOnHome =
      req.body?.featuredOnHome !== undefined ? Boolean(req.body.featuredOnHome) : undefined;

    const updated = await prisma.review.update({
      where: { id: req.params.id },
      data: {
        ...(status ? { status, ...(status === 'PUBLISHED' && verified === undefined ? { verified: true } : {}) } : {}),
        ...(verified !== undefined ? { verified } : {}),
        ...(featuredOnHome !== undefined ? { featuredOnHome } : {}),
      },
    });

    await recordAuditLog({
      req,
      action: 'REVIEW_STATUS_UPDATED',
      entity: 'Review',
      entityId: updated.id,
      details: { status: updated.status, verified: updated.verified },
    });

    res.json({ success: true, data: updated });
  })
);

export default router;
