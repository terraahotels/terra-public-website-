import { Router } from 'express';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { Prisma } from '@prisma/client';
import { prisma, serializeDecimals } from '../config/db';
import { PERMISSIONS } from '../../shared/constants/index';
import {
  leadCreateSchema,
  leadUpdateSchema,
  leadActivityCreateSchema,
} from '../../shared/validation/index';
import { requirePermission } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/error';
import { notificationService } from '../services/notification.service';
import { recordAuditLog } from '../utils/audit';

const router = Router();

const publicLeadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 35,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many enquiries submitted recently. Please try again shortly.' },
});

async function generateLeadNumber(): Promise<string> {
  const year = new Date().getUTCFullYear();
  const count = await prisma.lead.count();
  const suffix = String(1001 + count).padStart(4, '0');
  const entropy = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `TR-LD-${year}-${suffix}${entropy}`;
}

// ============================================================================
// PUBLIC ENQUIRY & NEWSLETTER ENDPOINTS
// ============================================================================

router.post(
  '/leads',
  publicLeadLimiter,
  asyncHandler(async (req, res) => {
    const parsed = leadCreateSchema.parse(req.body);
    const leadNumber = await generateLeadNumber();

    // Auto-attribute Google Ads / Meta Ads source when UTM parameters indicate paid media
    let resolvedSource = parsed.source;
    const utmSrc = (parsed.utmSource || '').toLowerCase();
    if (resolvedSource === 'HOMEPAGE' || resolvedSource === 'HOTEL_DETAIL') {
      if (utmSrc.includes('google') || utmSrc.includes('gclid')) resolvedSource = 'GOOGLE_ADS';
      else if (utmSrc.includes('meta') || utmSrc.includes('facebook') || utmSrc.includes('instagram')) {
        resolvedSource = 'META_ADS';
      }
    }

    const created = await prisma.lead.create({
      data: {
        leadNumber,
        guestName: parsed.guestName,
        email: parsed.email.toLowerCase(),
        phone: parsed.phone,
        hotelId: parsed.hotelId || null,
        destination: parsed.destination || null,
        checkIn: parsed.checkIn ? new Date(parsed.checkIn) : null,
        checkOut: parsed.checkOut ? new Date(parsed.checkOut) : null,
        adults: parsed.adults,
        children: parsed.children,
        rooms: parsed.rooms,
        enquiryType: parsed.enquiryType,
        message: parsed.message || null,
        source: resolvedSource,
        campaign: parsed.campaign || null,
        landingPage: parsed.landingPage || null,
        utmSource: parsed.utmSource || null,
        utmMedium: parsed.utmMedium || null,
        utmCampaign: parsed.utmCampaign || null,
        utmTerm: parsed.utmTerm || null,
        utmContent: parsed.utmContent || null,
        estimatedValue:
          parsed.estimatedValue !== undefined && parsed.estimatedValue !== null
            ? new Prisma.Decimal(parsed.estimatedValue.toFixed(2))
            : null,
        status: 'NEW',
        activities: {
          create: {
            activityType: 'CREATED',
            description: `Website enquiry received via ${resolvedSource}${parsed.landingPage ? ` (${parsed.landingPage})` : ''}.`,
          },
        },
      },
      include: {
        hotel: { select: { id: true, name: true, slug: true } },
      },
    });

    await notificationService.dispatch({
      eventKey: resolvedSource === 'CONTACT_PAGE' ? 'NEW_CONTACT_ENQUIRY' : 'NEW_ENQUIRY',
      variables: {
        leadNumber: created.leadNumber,
        guestName: created.guestName,
        email: created.email,
        phone: created.phone,
        source: created.source,
        message: created.message || '',
      },
    });

    res.status(201).json({
      success: true,
      data: {
        id: created.id,
        leadNumber: created.leadNumber,
        guestName: created.guestName,
        status: created.status,
      },
    });
  })
);

router.post(
  '/newsletter/subscribe',
  publicLeadLimiter,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError('Please enter a valid email address.', 422);
    }

    const existing = await prisma.lead.findFirst({
      where: { email, enquiryType: 'NEWSLETTER' },
    });
    if (existing) {
      return res.json({ success: true, message: 'You are already subscribed to The Terraa Journal.' });
    }

    const leadNumber = await generateLeadNumber();
    await prisma.lead.create({
      data: {
        leadNumber,
        guestName: 'Newsletter Subscriber',
        email,
        phone: 'N/A',
        enquiryType: 'NEWSLETTER',
        source: 'HOMEPAGE',
        landingPage: String(req.body.landingPage || '/'),
        status: 'NEW',
        activities: {
          create: {
            activityType: 'CREATED',
            description: 'Subscribed to Terraa Hotels newsletter.',
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      message: 'Thank you for subscribing to Terraa Hotels updates.',
    });
  })
);

// ============================================================================
// ADMIN LEAD MANAGEMENT CRM (SECTION 11)
// ============================================================================

router.get(
  '/admin/leads',
  requirePermission(PERMISSIONS.LEADS_VIEW),
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
    const source = typeof req.query.source === 'string' && req.query.source ? req.query.source : undefined;
    const hotelId = typeof req.query.hotelId === 'string' && req.query.hotelId ? req.query.hotelId : undefined;
    const assignedTo = typeof req.query.assignedTo === 'string' && req.query.assignedTo ? req.query.assignedTo : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    const where: Prisma.LeadWhereInput = {};
    if (status) where.status = status as any;
    if (source) where.source = source as any;
    if (hotelId) where.hotelId = hotelId;
    if (assignedTo) where.assignedTo = assignedTo === 'UNASSIGNED' ? null : assignedTo;

    if (q) {
      where.OR = [
        { leadNumber: { contains: q } },
        { guestName: { contains: q } },
        { email: { contains: q } },
        { phone: { contains: q } },
        { destination: { contains: q } },
      ];
    }

    const orderBy: Prisma.LeadOrderByWithRelationInput =
      sort === 'oldest'
        ? { createdAt: 'asc' }
        : sort === 'followup'
        ? { followUpAt: 'asc' }
        : { createdAt: 'desc' };

    const [total, leads] = await Promise.all([
      prisma.lead.count({ where }),
      prisma.lead.findMany({
        where,
        include: {
          hotel: { select: { id: true, name: true, slug: true } },
          assignee: { select: { id: true, name: true, email: true } },
        },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: serializeDecimals(leads),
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
  '/admin/leads/export.csv',
  requirePermission(PERMISSIONS.LEADS_EXPORT),
  asyncHandler(async (_req, res) => {
    const leads = await prisma.lead.findMany({
      include: {
        hotel: { select: { name: true } },
        assignee: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'Lead Number',
      'Guest Name',
      'Email',
      'Phone',
      'Hotel',
      'Destination',
      'Check-In',
      'Check-Out',
      'Adults',
      'Children',
      'Rooms',
      'Enquiry Type',
      'Source',
      'UTM Source',
      'UTM Medium',
      'UTM Campaign',
      'Status',
      'Assigned To',
      'Follow-Up At',
      'Created At',
    ].join(',');

    const rows = leads.map((l) =>
      [
        l.leadNumber,
        l.guestName,
        l.email,
        l.phone,
        l.hotel?.name || '',
        l.destination || '',
        l.checkIn ? l.checkIn.toISOString().slice(0, 10) : '',
        l.checkOut ? l.checkOut.toISOString().slice(0, 10) : '',
        l.adults,
        l.children,
        l.rooms,
        l.enquiryType,
        l.source,
        l.utmSource || '',
        l.utmMedium || '',
        l.utmCampaign || '',
        l.status,
        l.assignee?.name || 'Unassigned',
        l.followUpAt ? l.followUpAt.toISOString() : '',
        l.createdAt.toISOString(),
      ]
        .map(esc)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="terraa-crm-leads.csv"');
    res.send([header, ...rows].join('\n'));
  })
);

router.post(
  '/admin/leads',
  requirePermission(PERMISSIONS.LEADS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = leadCreateSchema.parse({ ...req.body, source: req.body.source || 'MANUAL' });
    const leadNumber = await generateLeadNumber();

    const created = await prisma.lead.create({
      data: {
        leadNumber,
        guestName: parsed.guestName,
        email: parsed.email.toLowerCase(),
        phone: parsed.phone,
        hotelId: parsed.hotelId || null,
        destination: parsed.destination || null,
        checkIn: parsed.checkIn ? new Date(parsed.checkIn) : null,
        checkOut: parsed.checkOut ? new Date(parsed.checkOut) : null,
        adults: parsed.adults,
        children: parsed.children,
        rooms: parsed.rooms,
        nights:
          parsed.checkIn && parsed.checkOut
            ? Math.max(1, Math.round((new Date(parsed.checkOut).getTime() - new Date(parsed.checkIn).getTime()) / 86_400_000))
            : null,
        enquiryType: parsed.enquiryType,
        message: parsed.message || null,
        source: parsed.source,
        sourcePage: 'MANUAL',
        guestEmailStatus: 'SKIPPED',
        teamEmailStatus: 'SKIPPED',
        estimatedValue:
          parsed.estimatedValue !== undefined && parsed.estimatedValue !== null
            ? new Prisma.Decimal(parsed.estimatedValue.toFixed(2))
            : null,
        assignedTo: req.authUser?.id ?? null,
        activities: {
          create: {
            activityType: 'CREATED',
            description: `Lead entered manually by ${req.authUser?.name || 'Admin'}.`,
            createdBy: req.authUser?.id ?? null,
          },
        },
      },
    });

    await recordAuditLog({
      req,
      action: 'LEAD_CREATED_MANUAL',
      entity: 'Lead',
      entityId: created.id,
      details: { leadNumber: created.leadNumber },
    });

    res.status(201).json({ success: true, data: serializeDecimals(created) });
  })
);

router.get(
  '/admin/leads/:id',
  requirePermission(PERMISSIONS.LEADS_VIEW),
  asyncHandler(async (req, res) => {
    const lead = await prisma.lead.findUnique({
      where: { id: req.params.id },
      include: {
        hotel: { select: { id: true, name: true, slug: true, city: true } },
        assignee: { select: { id: true, name: true, email: true } },
        activities: {
          include: { author: { select: { id: true, name: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!lead) throw new AppError('Lead not found.', 404);
    res.json({ success: true, data: serializeDecimals(lead) });
  })
);

router.patch(
  '/admin/leads/:id',
  requirePermission(PERMISSIONS.LEADS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = leadUpdateSchema.parse(req.body);
    const existing = await prisma.lead.findUnique({
      where: { id: req.params.id },
      include: { assignee: true },
    });
    if (!existing) throw new AppError('Lead not found.', 404);

    if (
      parsed.assignedTo !== undefined &&
      parsed.assignedTo !== existing.assignedTo &&
      !req.authUser?.permissions.includes(PERMISSIONS.LEADS_ASSIGN)
    ) {
      throw new AppError('Insufficient permission to assign leads.', 403);
    }

    const activitiesToCreate: Array<{
      activityType: string;
      description: string;
      scheduledAt?: Date | null;
      createdBy?: string | null;
    }> = [];

    if (parsed.status && parsed.status !== existing.status) {
      activitiesToCreate.push({
        activityType: parsed.status === 'CONVERTED' ? 'CONVERTED' : parsed.status === 'LOST' ? 'LOST' : 'STATUS_CHANGE',
        description: `Status changed from ${existing.status} to ${parsed.status}${parsed.note ? ` — ${parsed.note}` : ''}`,
        createdBy: req.authUser?.id ?? null,
      });
    }

    let newlyAssignedUser: { id: string; name: string; email: string } | null = null;
    if (parsed.assignedTo !== undefined && parsed.assignedTo !== existing.assignedTo) {
      if (parsed.assignedTo) {
        newlyAssignedUser = await prisma.user.findUnique({
          where: { id: parsed.assignedTo },
          select: { id: true, name: true, email: true },
        });
      }
      activitiesToCreate.push({
        activityType: 'ASSIGNED',
        description: newlyAssignedUser
          ? `Lead assigned to ${newlyAssignedUser.name}`
          : 'Lead unassigned',
        createdBy: req.authUser?.id ?? null,
      });
    }

    if (parsed.followUpAt) {
      const fDate = new Date(parsed.followUpAt);
      activitiesToCreate.push({
        activityType: 'FOLLOW_UP_SCHEDULED',
        description: `Follow-up scheduled for ${fDate.toISOString().slice(0, 16).replace('T', ' ')}${parsed.note ? `: ${parsed.note}` : ''}`,
        scheduledAt: fDate,
        createdBy: req.authUser?.id ?? null,
      });
    } else if (parsed.note && !parsed.status) {
      activitiesToCreate.push({
        activityType: 'NOTE',
        description: parsed.note,
        createdBy: req.authUser?.id ?? null,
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

      for (const act of activitiesToCreate) {
        await tx.leadActivity.create({
          data: {
            leadId: l.id,
            ...act,
          },
        });
      }

      return tx.lead.findUnique({
        where: { id: l.id },
        include: {
          hotel: { select: { id: true, name: true, slug: true } },
          assignee: { select: { id: true, name: true, email: true } },
          activities: {
            include: { author: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
      });
    });

    if (newlyAssignedUser) {
      await notificationService.dispatch({
        eventKey: 'LEAD_ASSIGNED',
        recipientEmail: newlyAssignedUser.email,
        recipientUserId: newlyAssignedUser.id,
        variables: {
          leadNumber: existing.leadNumber,
          guestName: existing.guestName,
        },
      });
    }

    if (parsed.followUpAt) {
      await notificationService.dispatch({
        eventKey: 'FOLLOW_UP_DUE',
        recipientUserId: updated?.assignedTo ?? req.authUser?.id,
        variables: {
          leadNumber: existing.leadNumber,
          guestName: existing.guestName,
          scheduledAt: parsed.followUpAt,
        },
      });
    }

    await recordAuditLog({
      req,
      action: 'LEAD_UPDATED',
      entity: 'Lead',
      entityId: existing.id,
      details: { status: updated?.status, assignedTo: updated?.assignedTo },
    });

    res.json({ success: true, data: serializeDecimals(updated) });
  })
);

router.post(
  '/admin/leads/:id/activities',
  requirePermission(PERMISSIONS.LEADS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = leadActivityCreateSchema.parse(req.body);
    const existing = await prisma.lead.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Lead not found.', 404);

    const activity = await prisma.$transaction(async (tx) => {
      const created = await tx.leadActivity.create({
        data: {
          leadId: existing.id,
          activityType: parsed.activityType,
          description: parsed.description,
          scheduledAt: parsed.scheduledAt ? new Date(parsed.scheduledAt) : null,
          createdBy: req.authUser?.id ?? null,
        },
        include: { author: { select: { id: true, name: true } } },
      });

      if (parsed.activityType === 'FOLLOW_UP_SCHEDULED' && parsed.scheduledAt) {
        await tx.lead.update({
          where: { id: existing.id },
          data: { followUpAt: new Date(parsed.scheduledAt), status: 'FOLLOW_UP' },
        });
      } else if (
        (parsed.activityType === 'CALL' || parsed.activityType === 'EMAIL') &&
        existing.status === 'NEW'
      ) {
        await tx.lead.update({
          where: { id: existing.id },
          data: { status: 'CONTACTED' },
        });
      }

      return created;
    });

    res.status(201).json({ success: true, data: activity });
  })
);

export default router;
