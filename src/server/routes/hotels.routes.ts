import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma, serializeDecimals } from '../config/db';
import { PERMISSIONS } from '../../shared/constants/index';
import { hotelDownloadSchema, hotelSchema } from '../../shared/validation/index';
import { requirePermission, resolveAuthUser } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/error';
import { recordAuditLog } from '../utils/audit';

const router = Router();

export async function enrichHotelCardMetrics(hotels: any[]) {
  if (hotels.length === 0) return [];
  const hotelIds = hotels.map((h) => h.id);

  // Only verified & published reviews count toward public ratings (Section 7)
  const reviewAgg = await prisma.review.groupBy({
    by: ['hotelId'],
    where: {
      hotelId: { in: hotelIds },
      verified: true,
      status: 'PUBLISHED',
    },
    _avg: { rating: true },
    _count: { rating: true },
  });

  const ratingMap = new Map<string, { average: number | null; count: number }>();
  for (const row of reviewAgg) {
    if (row.hotelId) {
      ratingMap.set(row.hotelId, {
        average: row._avg.rating ? Number(row._avg.rating.toFixed(1)) : null,
        count: row._count.rating,
      });
    }
  }

  return hotels.map((hotel) => {
    const ratingInfo = ratingMap.get(hotel.id) || { average: null, count: 0 };
    const activeRooms = Array.isArray(hotel.rooms) ? hotel.rooms : [];
    const roomMin =
      activeRooms.length > 0
        ? Math.min(...activeRooms.map((r: any) => Number(r.baseRate)))
        : null;
    const computedStartingPrice =
      roomMin ?? (hotel.startingPrice ? Number(hotel.startingPrice) : null);

    const heroImage =
      hotel.images?.[0]?.imageUrl || '/images/hotel-tree-valley.jpg';
    const heroAlt = hotel.images?.[0]?.altText || hotel.name;

    return serializeDecimals({
      ...hotel,
      heroImage,
      heroAlt,
      startingPrice: computedStartingPrice,
      verifiedRating: ratingInfo.average,
      verifiedReviewCount: ratingInfo.count,
    });
  });
}

// ============================================================================
// PUBLIC ROUTES
// ============================================================================

router.get(
  '/hotels',
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const destination = typeof req.query.destination === 'string' ? req.query.destination.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const amenity = typeof req.query.amenity === 'string' ? req.query.amenity.trim() : '';
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
    const minRating = req.query.minRating ? Number(req.query.minRating) : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'recommended';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 9));

    const includeComingSoon = req.query.includeComingSoon === 'true';
    const where: Prisma.HotelWhereInput = {
      status: includeComingSoon ? { in: ['PUBLISHED', 'COMING_SOON'] } : 'PUBLISHED',
    };

    if (q) {
      where.OR = [
        { name: { contains: q } },
        { city: { contains: q } },
        { state: { contains: q } },
        { destination: { name: { contains: q } } },
      ];
    }

    if (destination) {
      where.OR = [
        ...(where.OR || []),
        ...(where.OR
          ? []
          : [
              { destination: { slug: destination } },
              { destinationId: destination },
              { city: { contains: destination } },
            ]),
      ];
      if (q) {
        where.AND = [
          {
            OR: [
              { destination: { slug: destination } },
              { destinationId: destination },
              { city: { contains: destination } },
            ],
          },
        ];
      }
    }

    if (category) {
      where.category = category;
    }

    const rawHotels = await prisma.hotel.findMany({
      where,
      include: {
        destination: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' }, take: 3 },
        rooms: {
          where: { status: 'ACTIVE' },
          select: { id: true, baseRate: true },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { featured: 'desc' }, { createdAt: 'asc' }],
    });

    let enriched = await enrichHotelCardMetrics(rawHotels);

    // Server-side filter on JSON amenities, dynamic room starting price, and verified rating
    if (amenity) {
      const needle = amenity.toLowerCase();
      enriched = enriched.filter((h: any) =>
        Array.isArray(h.amenities) &&
        h.amenities.some((a: string) => a.toLowerCase().includes(needle))
      );
    }
    if (minPrice !== undefined && !Number.isNaN(minPrice)) {
      enriched = enriched.filter((h: any) => h.startingPrice !== null && h.startingPrice >= minPrice);
    }
    if (maxPrice !== undefined && !Number.isNaN(maxPrice)) {
      enriched = enriched.filter((h: any) => h.startingPrice !== null && h.startingPrice <= maxPrice);
    }
    if (minRating !== undefined && !Number.isNaN(minRating)) {
      enriched = enriched.filter((h: any) => h.verifiedRating !== null && h.verifiedRating >= minRating);
    }

    if (sort === 'price_asc') {
      enriched.sort((a: any, b: any) => (a.startingPrice ?? 9999999) - (b.startingPrice ?? 9999999));
    } else if (sort === 'price_desc') {
      enriched.sort((a: any, b: any) => (b.startingPrice ?? 0) - (a.startingPrice ?? 0));
    } else if (sort === 'rating_desc') {
      enriched.sort((a: any, b: any) => (b.verifiedRating ?? 0) - (a.verifiedRating ?? 0));
    }

    const total = enriched.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const paginated = enriched.slice(offset, offset + limit);

    // Facets from all published hotels
    const allPublished = await prisma.hotel.findMany({
      where: { status: 'PUBLISHED' },
      select: {
        category: true,
        amenities: true,
        destination: { select: { name: true, slug: true } },
      },
    });

    const categoriesSet = new Set<string>();
    const amenitiesSet = new Set<string>();
    const destMap = new Map<string, string>();
    const destCount = new Map<string, number>();

    for (const h of allPublished) {
      if (h.category) categoriesSet.add(h.category);
      if (Array.isArray(h.amenities)) {
        for (const am of h.amenities as string[]) amenitiesSet.add(am);
      }
      if (h.destination) {
        destMap.set(h.destination.slug, h.destination.name);
        destCount.set(h.destination.slug, (destCount.get(h.destination.slug) || 0) + 1);
      }
    }

    res.json({
      success: true,
      data: paginated,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      facets: {
        categories: Array.from(categoriesSet),
        amenities: Array.from(amenitiesSet).slice(0, 16),
        destinations: Array.from(destMap.entries()).map(([slug, name]) => ({ slug, name, count: destCount.get(slug) || 0 })),
        totalStays: Array.from(destCount.values()).reduce((a, b) => a + b, 0),
      },
    });
  })
);

router.get(
  '/hotels/:slug',
  asyncHandler(async (req, res) => {
    const slug = req.params.slug;
    const wantPreview = req.query.preview === 'true';

    let allowPreview = false;
    if (wantPreview) {
      const authUser = await resolveAuthUser(req);
      if (
        authUser &&
        (authUser.permissions.includes(PERMISSIONS.HOTELS_VIEW) ||
          authUser.permissions.includes(PERMISSIONS.HOTELS_MANAGE))
      ) {
        allowPreview = true;
      }
    }

    const hotel = await prisma.hotel.findUnique({
      where: { slug },
      include: {
        destination: true,
        images: { orderBy: { sortOrder: 'asc' } },
        rooms: {
          where: { status: 'ACTIVE' },
          include: { images: { orderBy: { sortOrder: 'asc' } } },
          orderBy: { sortOrder: 'asc' },
        },
        reviews: {
          where: { status: 'PUBLISHED' },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
          take: 12,
        },
        videoReviews: {
          where: { status: 'PUBLISHED', consentConfirmed: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
          take: 12,
        },
        experiences: {
          where: { status: 'PUBLISHED' },
          orderBy: { sortOrder: 'asc' },
        },
        downloads: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: { id: true, title: true, description: true, fileUrl: true, fileSize: true },
        },
      },
    });

    if (!hotel || (hotel.status !== 'PUBLISHED' && !allowPreview)) {
      throw new AppError('Property not found.', 404, 'HOTEL_NOT_FOUND');
    }

    const now = new Date();
    const allOffers = await prisma.offer.findMany({
      where: {
        status: 'PUBLISHED',
        startDate: { lte: now },
        endDate: { gte: now },
      },
    });

    const applicableOffers = allOffers.filter((o) => {
      const list = Array.isArray(o.applicableHotels) ? (o.applicableHotels as string[]) : [];
      return list.length === 0 || list.includes(hotel.id) || list.includes('ALL');
    });

    const similarRaw = await prisma.hotel.findMany({
      where: {
        status: 'PUBLISHED',
        id: { not: hotel.id },
        ...(hotel.destinationId ? { destinationId: hotel.destinationId } : {}),
      },
      include: {
        destination: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' }, take: 2 },
        rooms: { where: { status: 'ACTIVE' }, select: { id: true, baseRate: true } },
      },
      orderBy: { sortOrder: 'asc' },
      take: 3,
    });
    const similarHotels = await enrichHotelCardMetrics(similarRaw);

    const [enrichedSelf] = await enrichHotelCardMetrics([hotel]);

    res.json({
      success: true,
      isPreview: hotel.status !== 'PUBLISHED',
      data: serializeDecimals({
        ...enrichedSelf,
        offers: applicableOffers,
        similarHotels,
      }),
    });
  })
);

// ============================================================================
// ADMIN HOTEL ROUTES
// ============================================================================

router.get(
  '/admin/hotels',
  requirePermission(PERMISSIONS.HOTELS_VIEW),
  asyncHandler(async (_req, res) => {
    const hotels = await prisma.hotel.findMany({
      include: {
        destination: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        rooms: { orderBy: { baseRate: 'asc' } },
        _count: { select: { rooms: true, bookings: true, leads: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
    });
    res.json({ success: true, data: serializeDecimals(hotels) });
  })
);

router.post(
  '/admin/hotels',
  requirePermission(PERMISSIONS.HOTELS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = hotelSchema.parse(req.body);
    if (parsed.status === 'PUBLISHED' && !req.authUser?.permissions.includes(PERMISSIONS.HOTELS_PUBLISH)) {
      throw new AppError('You do not have permission to publish hotels directly.', 403);
    }

    const { images, latitude, longitude, startingPrice, ...rest } = parsed;

    const created = await prisma.$transaction(async (tx) => {
      const h = await tx.hotel.create({
        data: {
          ...rest,
          destinationId: rest.destinationId || null,
          latitude: latitude !== undefined && latitude !== null ? new Prisma.Decimal(latitude) : null,
          longitude: longitude !== undefined && longitude !== null ? new Prisma.Decimal(longitude) : null,
          startingPrice:
            startingPrice !== undefined && startingPrice !== null
              ? new Prisma.Decimal(startingPrice)
              : null,
        },
      });

      if (images && images.length > 0) {
        await tx.hotelImage.createMany({
          data: images.map((img, idx) => ({
            hotelId: h.id,
            imageUrl: img.imageUrl,
            altText: img.altText || h.name,
            caption: img.caption ?? null,
            imageType: img.imageType || 'GALLERY',
            category: img.category || 'EXTERIOR',
            sortOrder: img.sortOrder ?? idx,
          })),
        });
      }

      return tx.hotel.findUnique({
        where: { id: h.id },
        include: { images: { orderBy: { sortOrder: 'asc' } }, destination: true },
      });
    });

    await recordAuditLog({
      req,
      action: 'HOTEL_CREATED',
      entity: 'Hotel',
      entityId: created?.id,
      details: { name: created?.name, slug: created?.slug, status: created?.status },
    });

    res.status(201).json({ success: true, data: serializeDecimals(created) });
  })
);

router.put(
  '/admin/hotels/:id',
  requirePermission(PERMISSIONS.HOTELS_MANAGE),
  asyncHandler(async (req, res) => {
    const hotelId = req.params.id;
    const parsed = hotelSchema.parse(req.body);
    if (parsed.status === 'PUBLISHED' && !req.authUser?.permissions.includes(PERMISSIONS.HOTELS_PUBLISH)) {
      throw new AppError('You do not have permission to publish hotels.', 403);
    }

    const { images, latitude, longitude, startingPrice, ...rest } = parsed;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.hotel.update({
        where: { id: hotelId },
        data: {
          ...rest,
          destinationId: rest.destinationId || null,
          latitude: latitude !== undefined && latitude !== null ? new Prisma.Decimal(latitude) : null,
          longitude: longitude !== undefined && longitude !== null ? new Prisma.Decimal(longitude) : null,
          startingPrice:
            startingPrice !== undefined && startingPrice !== null
              ? new Prisma.Decimal(startingPrice)
              : null,
        },
      });

      if (images !== undefined) {
        await tx.hotelImage.deleteMany({ where: { hotelId } });
        if (images.length > 0) {
          await tx.hotelImage.createMany({
            data: images.map((img, idx) => ({
              hotelId,
              imageUrl: img.imageUrl,
              altText: img.altText || rest.name,
              caption: img.caption ?? null,
              imageType: img.imageType || 'GALLERY',
              category: img.category || 'EXTERIOR',
              sortOrder: img.sortOrder ?? idx,
            })),
          });
        }
      }

      return tx.hotel.findUnique({
        where: { id: hotelId },
        include: { images: { orderBy: { sortOrder: 'asc' } }, destination: true },
      });
    });

    await recordAuditLog({
      req,
      action: 'HOTEL_UPDATED',
      entity: 'Hotel',
      entityId: hotelId,
      details: { name: updated?.name, status: updated?.status },
    });

    res.json({ success: true, data: serializeDecimals(updated) });
  })
);

router.patch(
  '/admin/hotels/:id/status',
  requirePermission(PERMISSIONS.HOTELS_PUBLISH),
  asyncHandler(async (req, res) => {
    const status = req.body.status as 'DRAFT' | 'PUBLISHED' | 'COMING_SOON' | 'UNPUBLISHED' | 'ARCHIVED';
    if (!['DRAFT', 'PUBLISHED', 'COMING_SOON', 'UNPUBLISHED', 'ARCHIVED'].includes(status)) {
      throw new AppError('Invalid hotel publication status.', 400);
    }

    const updated = await prisma.hotel.update({
      where: { id: req.params.id },
      data: { status },
    });

    await recordAuditLog({
      req,
      action: `HOTEL_STATUS_${status}`,
      entity: 'Hotel',
      entityId: updated.id,
      details: { name: updated.name, status },
    });

    res.json({ success: true, data: serializeDecimals(updated) });
  })
);

router.patch(
  '/admin/hotels/reorder',
  requirePermission(PERMISSIONS.HOTELS_MANAGE),
  asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
    await prisma.$transaction(
      ids.map((id, idx) =>
        prisma.hotel.update({
          where: { id },
          data: { sortOrder: idx + 1 },
        })
      )
    );
    res.json({ success: true });
  })
);

// ----------------------------------------------------------------------------
// Hotel downloads (brochures, menus, fact sheets) — shown on the hotel page
// ----------------------------------------------------------------------------
router.get(
  '/admin/hotels/:id/downloads',
  requirePermission(PERMISSIONS.HOTELS_VIEW),
  asyncHandler(async (req, res) => {
    const items = await prisma.hotelDownload.findMany({
      where: { hotelId: req.params.id },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    res.json({ success: true, data: items });
  })
);

router.post(
  '/admin/hotels/:id/downloads',
  requirePermission(PERMISSIONS.HOTELS_MANAGE),
  asyncHandler(async (req, res) => {
    const hotel = await prisma.hotel.findUnique({ where: { id: req.params.id }, select: { id: true, name: true } });
    if (!hotel) throw new AppError('Property not found.', 404, 'HOTEL_NOT_FOUND');
    const parsed = hotelDownloadSchema.parse(req.body);
    const created = await prisma.hotelDownload.create({ data: { ...parsed, hotelId: hotel.id } });
    await recordAuditLog({
      req,
      action: 'HOTEL_DOWNLOAD_ADDED',
      entity: 'HotelDownload',
      entityId: created.id,
      details: { hotel: hotel.name, title: created.title },
    });
    res.status(201).json({ success: true, data: created });
  })
);

router.put(
  '/admin/hotels/:id/downloads/:downloadId',
  requirePermission(PERMISSIONS.HOTELS_MANAGE),
  asyncHandler(async (req, res) => {
    const existing = await prisma.hotelDownload.findFirst({
      where: { id: req.params.downloadId, hotelId: req.params.id },
    });
    if (!existing) throw new AppError('Download not found.', 404);
    const parsed = hotelDownloadSchema.parse(req.body);
    const updated = await prisma.hotelDownload.update({ where: { id: existing.id }, data: parsed });
    res.json({ success: true, data: updated });
  })
);

router.delete(
  '/admin/hotels/:id/downloads/:downloadId',
  requirePermission(PERMISSIONS.HOTELS_MANAGE),
  asyncHandler(async (req, res) => {
    const existing = await prisma.hotelDownload.findFirst({
      where: { id: req.params.downloadId, hotelId: req.params.id },
    });
    if (!existing) throw new AppError('Download not found.', 404);
    await prisma.hotelDownload.delete({ where: { id: existing.id } });
    await recordAuditLog({
      req,
      action: 'HOTEL_DOWNLOAD_REMOVED',
      entity: 'HotelDownload',
      entityId: existing.id,
      details: { title: existing.title },
    });
    res.json({ success: true });
  })
);

export default router;
