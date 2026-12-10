import { Router } from 'express';
import { prisma, serializeDecimals } from '../config/db';
import { PERMISSIONS } from '../../shared/constants/index';
import { destinationSchema } from '../../shared/validation/index';
import { requirePermission } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/error';
import { enrichHotelCardMetrics } from './hotels.routes';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get(
  '/destinations',
  asyncHandler(async (_req, res) => {
    const destinations = await prisma.destination.findMany({
      where: { status: 'PUBLISHED' },
      include: {
        hotels: {
          where: { status: 'PUBLISHED' },
          select: { id: true, name: true, slug: true, category: true, sortOrder: true },
          orderBy: { sortOrder: 'asc' },
        },
        _count: {
          select: {
            hotels: { where: { status: 'PUBLISHED' } },
          },
        },
      },
      orderBy: [{ featured: 'desc' }, { name: 'asc' }],
    });

    const firstHotel = (d: (typeof destinations)[number]) => (d.hotels.length ? Math.min(...d.hotels.map((h) => h.sortOrder)) : 9999);
    res.json({
      success: true,
      data: [...destinations]
        .sort((a, b) => firstHotel(a) - firstHotel(b))
        .map((d) => ({
          ...d,
          hotelCount: d._count.hotels,
        })),
    });
  })
);

router.get(
  '/destinations/:slug',
  asyncHandler(async (req, res) => {
    const dest = await prisma.destination.findUnique({
      where: { slug: req.params.slug },
      include: {
        hotels: {
          where: { status: 'PUBLISHED' },
          include: {
            images: { orderBy: { sortOrder: 'asc' }, take: 2 },
            rooms: { where: { status: 'ACTIVE' }, select: { id: true, baseRate: true } },
          },
        },
        blogPosts: {
          where: { status: 'PUBLISHED' },
          include: { category: true },
          orderBy: { publishAt: 'desc' },
          take: 3,
        },
      },
    });

    if (!dest || dest.status !== 'PUBLISHED') {
      throw new AppError('Destination not found.', 404);
    }

    const enrichedHotels = await enrichHotelCardMetrics(dest.hotels);
    const relatedDestinations = await prisma.destination.findMany({
      where: {
        status: 'PUBLISHED',
        id: { not: dest.id },
      },
      take: 3,
    });

    res.json({
      success: true,
      data: serializeDecimals({
        ...dest,
        hotels: enrichedHotels,
        relatedDestinations,
      }),
    });
  })
);

router.get(
  '/admin/destinations',
  requirePermission(PERMISSIONS.DESTINATIONS_MANAGE),
  asyncHandler(async (_req, res) => {
    const list = await prisma.destination.findMany({
      include: { _count: { select: { hotels: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ success: true, data: list });
  })
);

router.post(
  '/admin/destinations',
  requirePermission(PERMISSIONS.DESTINATIONS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = destinationSchema.parse(req.body);
    const created = await prisma.destination.create({ data: parsed });
    await recordAuditLog({
      req,
      action: 'DESTINATION_CREATED',
      entity: 'Destination',
      entityId: created.id,
      details: { name: created.name, slug: created.slug },
    });
    res.status(201).json({ success: true, data: created });
  })
);

router.put(
  '/admin/destinations/:id',
  requirePermission(PERMISSIONS.DESTINATIONS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = destinationSchema.parse(req.body);
    const updated = await prisma.destination.update({
      where: { id: req.params.id },
      data: parsed,
    });
    await recordAuditLog({
      req,
      action: 'DESTINATION_UPDATED',
      entity: 'Destination',
      entityId: updated.id,
      details: { name: updated.name, status: updated.status },
    });
    res.json({ success: true, data: updated });
  })
);

export default router;
