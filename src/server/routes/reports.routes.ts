import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma, serializeDecimals } from '../config/db';
import { PERMISSIONS } from '../../shared/constants/index';
import { requirePermission } from '../middleware/auth';
import { asyncHandler } from '../middleware/error';

const router = Router();

router.get(
  '/admin/dashboard',
  requirePermission(PERMISSIONS.DASHBOARD_VIEW),
  asyncHandler(async (_req, res) => {
    const [
      totalBookings,
      confirmedBookings,
      newLeadsCount,
      totalWebsiteEnquiries,
      paidAggregate,
      pendingAggregate,
      leadsBySourceRaw,
      allBookingsRecent,
      recentLeads,
      recentBookings,
      recentAuditLogs,
      hotelsList,
    ] = await Promise.all([
      prisma.booking.count(),
      prisma.booking.count({
        where: { bookingStatus: { in: ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] } },
      }),
      prisma.lead.count({ where: { status: 'NEW' } }),
      prisma.lead.count(),
      prisma.booking.aggregate({
        where: {
          paymentStatus: 'PAID',
          bookingStatus: { in: ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'] },
        },
        _sum: { totalAmount: true },
      }),
      prisma.booking.aggregate({
        where: {
          paymentStatus: 'PENDING',
          bookingStatus: 'PENDING_PAYMENT',
        },
        _sum: { totalAmount: true },
      }),
      prisma.lead.groupBy({
        by: ['source'],
        _count: { id: true },
      }),
      prisma.booking.findMany({
        select: {
          id: true,
          hotelId: true,
          totalAmount: true,
          paymentStatus: true,
          bookingStatus: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 300,
      }),
      prisma.lead.findMany({
        include: { hotel: { select: { name: true } }, assignee: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
      prisma.booking.findMany({
        include: { hotel: { select: { name: true } }, room: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
      prisma.auditLog.findMany({
        include: { user: { select: { name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      prisma.hotel.findMany({
        select: { id: true, name: true, city: true, status: true },
      }),
    ]);

    const confirmedRevenue = Number(paidAggregate._sum.totalAmount || 0);
    const pendingPaymentsAmount = Number(pendingAggregate._sum.totalAmount || 0);

    // 7-day daily trend buckets from actual DB timestamps
    const allLeadsRecent = await prisma.lead.findMany({
      select: { createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });

    const dailyTrends: Array<{
      date: string;
      leads: number;
      bookings: number;
      revenue: number;
    }> = [];

    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setUTCDate(now.getUTCDate() - i);
      const dayKey = d.toISOString().slice(0, 10);

      const dayLeads = allLeadsRecent.filter(
        (l) => l.createdAt.toISOString().slice(0, 10) === dayKey
      ).length;
      const dayBks = allBookingsRecent.filter(
        (b) => b.createdAt.toISOString().slice(0, 10) === dayKey
      );
      const dayRev = dayBks
        .filter((b) => b.paymentStatus === 'PAID')
        .reduce((acc, b) => acc + Number(b.totalAmount), 0);

      dailyTrends.push({
        date: dayKey,
        leads: dayLeads,
        bookings: dayBks.length,
        revenue: Number(dayRev.toFixed(2)),
      });
    }

    const propertyPerformance = hotelsList.map((h) => {
      const propBookings = allBookingsRecent.filter(
        (b) => b.hotelId === h.id && ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(b.bookingStatus)
      );
      const revenue = propBookings.reduce((sum, b) => sum + Number(b.totalAmount), 0);
      return {
        hotelId: h.id,
        hotelName: h.name,
        city: h.city,
        status: h.status,
        confirmedBookings: propBookings.length,
        confirmedRevenue: Number(revenue.toFixed(2)),
      };
    });

    res.json({
      success: true,
      data: serializeDecimals({
        metrics: {
          totalBookings,
          newLeads: newLeadsCount,
          confirmedBookings,
          confirmedRevenue,
          pendingPayments: pendingPaymentsAmount,
          websiteEnquiries: totalWebsiteEnquiries,
        },
        leadsBySource: leadsBySourceRaw.map((r) => ({
          source: r.source,
          count: r._count.id,
        })),
        dailyTrends,
        propertyPerformance,
        recentActivity: {
          leads: recentLeads,
          bookings: recentBookings,
          contentAndAudit: recentAuditLogs,
        },
      }),
    });
  })
);

router.get(
  '/admin/reports',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  asyncHandler(async (req, res) => {
    const startDate = typeof req.query.startDate === 'string' && req.query.startDate
      ? new Date(req.query.startDate)
      : undefined;
    const endDate = typeof req.query.endDate === 'string' && req.query.endDate
      ? new Date(`${req.query.endDate}T23:59:59.999Z`)
      : undefined;
    const hotelId = typeof req.query.hotelId === 'string' && req.query.hotelId ? req.query.hotelId : undefined;
    const source = typeof req.query.source === 'string' && req.query.source ? req.query.source : undefined;
    const bookingStatus = typeof req.query.bookingStatus === 'string' && req.query.bookingStatus ? req.query.bookingStatus : undefined;

    const leadWhere: Prisma.LeadWhereInput = {
      ...(hotelId ? { hotelId } : {}),
      ...(source ? { source: source as any } : {}),
      ...(startDate || endDate
        ? {
            createdAt: {
              ...(startDate ? { gte: startDate } : {}),
              ...(endDate ? { lte: endDate } : {}),
            },
          }
        : {}),
    };

    const bookingWhere: Prisma.BookingWhereInput = {
      ...(hotelId ? { hotelId } : {}),
      ...(bookingStatus ? { bookingStatus: bookingStatus as any } : {}),
      ...(startDate || endDate
        ? {
            createdAt: {
              ...(startDate ? { gte: startDate } : {}),
              ...(endDate ? { lte: endDate } : {}),
            },
          }
        : {}),
    };

    const [leads, bookings, inventoryAgg, offers, blogs, hotels] = await Promise.all([
      prisma.lead.findMany({
        where: leadWhere,
        include: { hotel: { select: { id: true, name: true } } },
      }),
      prisma.booking.findMany({
        where: bookingWhere,
        include: {
          hotel: { select: { id: true, name: true } },
          offer: { select: { id: true, title: true, promoCode: true } },
        },
      }),
      prisma.roomInventory.aggregate({
        where: {
          ...(hotelId ? { room: { hotelId } } : {}),
          inventoryDate: {
            gte: startDate || new Date(),
            lte: endDate || new Date(Date.now() + 30 * 86400000),
          },
        },
        _sum: { totalRooms: true, reservedRooms: true, availableRooms: true },
      }),
      prisma.offer.findMany({ select: { id: true, title: true, promoCode: true } }),
      prisma.blogPost.findMany({
        where: { status: 'PUBLISHED' },
        select: { id: true, title: true, slug: true, viewCount: true, publishAt: true },
        orderBy: { viewCount: 'desc' },
      }),
      prisma.hotel.findMany({ select: { id: true, name: true } }),
    ]);

    const totalEnquiries = leads.length;
    const convertedLeads = leads.filter((l) => l.status === 'CONVERTED').length;
    const leadConversionRate =
      totalEnquiries > 0 ? Number(((convertedLeads / totalEnquiries) * 100).toFixed(1)) : 0;

    // Strictly separate Confirmed Paid Booking Revenue vs Pending Payments vs Enquiry Pipeline Value
    const confirmedPaidBookings = bookings.filter(
      (b) => b.paymentStatus === 'PAID' && ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(b.bookingStatus)
    );
    const confirmedBookingRevenue = confirmedPaidBookings.reduce(
      (sum, b) => sum + Number(b.totalAmount),
      0
    );

    const pendingPaymentValue = bookings
      .filter((b) => b.paymentStatus === 'PENDING' && b.bookingStatus === 'PENDING_PAYMENT')
      .reduce((sum, b) => sum + Number(b.totalAmount), 0);

    const enquiryPipelineValue = leads.reduce(
      (sum, l) => sum + Number(l.estimatedValue || 0),
      0
    );

    const cancelledCount = bookings.filter((b) => b.bookingStatus === 'CANCELLED').length;
    const cancellationRate =
      bookings.length > 0 ? Number(((cancelledCount / bookings.length) * 100).toFixed(1)) : 0;

    const totalInvRooms = inventoryAgg._sum.totalRooms || 0;
    const reservedInvRooms = inventoryAgg._sum.reservedRooms || 0;
    const occupancyRate =
      totalInvRooms > 0 ? Number(((reservedInvRooms / totalInvRooms) * 100).toFixed(1)) : 0;

    const leadsBySourceMap = new Map<string, number>();
    for (const l of leads) {
      leadsBySourceMap.set(l.source, (leadsBySourceMap.get(l.source) || 0) + 1);
    }

    const byHotel = hotels.map((h) => {
      const hLeads = leads.filter((l) => l.hotelId === h.id).length;
      const hBookings = confirmedPaidBookings.filter((b) => b.hotelId === h.id);
      const hRevenue = hBookings.reduce((sum, b) => sum + Number(b.totalAmount), 0);
      return {
        hotelId: h.id,
        hotelName: h.name,
        enquiries: hLeads,
        confirmedBookings: hBookings.length,
        confirmedRevenue: Number(hRevenue.toFixed(2)),
      };
    });

    const offerPerformance = offers.map((o) => {
      const redemptions = confirmedPaidBookings.filter((b) => b.offerId === o.id);
      const discountTotal = redemptions.reduce((s, b) => s + Number(b.discount), 0);
      const revenueGenerated = redemptions.reduce((s, b) => s + Number(b.totalAmount), 0);
      return {
        offerId: o.id,
        title: o.title,
        promoCode: o.promoCode,
        redemptions: redemptions.length,
        discountTotal: Number(discountTotal.toFixed(2)),
        revenueGenerated: Number(revenueGenerated.toFixed(2)),
      };
    });

    res.json({
      success: true,
      data: {
        summary: {
          totalEnquiries,
          convertedLeads,
          leadConversionRate,
          totalBookingsCount: bookings.length,
          confirmedBookingsCount: confirmedPaidBookings.length,
          confirmedBookingRevenue: Number(confirmedBookingRevenue.toFixed(2)),
          pendingPaymentValue: Number(pendingPaymentValue.toFixed(2)),
          enquiryPipelineValue: Number(enquiryPipelineValue.toFixed(2)),
          cancellationRate,
          occupancyRate,
        },
        leadsBySource: Array.from(leadsBySourceMap.entries()).map(([src, count]) => ({
          source: src,
          count,
        })),
        byHotel,
        offerPerformance,
        blogTraffic: blogs,
      },
    });
  })
);

router.get(
  '/admin/reports/export.csv',
  requirePermission(PERMISSIONS.REPORTS_VIEW),
  asyncHandler(async (_req, res) => {
    const hotels = await prisma.hotel.findMany({
      include: {
        leads: true,
        bookings: true,
      },
    });

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'Property',
      'Status',
      'Total Enquiries',
      'Confirmed Paid Bookings',
      'Confirmed Booking Revenue (INR)',
      'Pending Payment Reservations (INR)',
      'Estimated Lead Pipeline Value (INR)',
    ].join(',');

    const lines = hotels.map((h) => {
      const paidBks = h.bookings.filter(
        (b) => b.paymentStatus === 'PAID' && ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(b.bookingStatus)
      );
      const paidRev = paidBks.reduce((s, b) => s + Number(b.totalAmount), 0);
      const pendingRev = h.bookings
        .filter((b) => b.paymentStatus === 'PENDING' && b.bookingStatus === 'PENDING_PAYMENT')
        .reduce((s, b) => s + Number(b.totalAmount), 0);
      const pipelineVal = h.leads.reduce((s, l) => s + Number(l.estimatedValue || 0), 0);

      return [
        h.name,
        h.status,
        h.leads.length,
        paidBks.length,
        paidRev.toFixed(2),
        pendingRev.toFixed(2),
        pipelineVal.toFixed(2),
      ]
        .map(esc)
        .join(',');
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="terraa-property-report.csv"');
    res.send([header, ...lines].join('\n'));
  })
);

export default router;
