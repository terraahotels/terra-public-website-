import { Router } from 'express';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { Prisma } from '@prisma/client';
import { prisma, serializeDecimals } from '../config/db';
import { env } from '../config/env';
import { PERMISSIONS } from '../../shared/constants/index';
import { bookingInitiateSchema } from '../../shared/validation/index';
import { requirePermission } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/error';
import { bookingService, calculateServerQuote } from '../services/booking.service';
import { paymentService } from '../services/payment.service';
import { notificationService } from '../services/notification.service';
import { recordAuditLog } from '../utils/audit';

const router = Router();

const checkoutLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
});

// ============================================================================
// PUBLIC BOOKING JOURNEY ENDPOINTS
// ============================================================================

router.get(
  '/booking/search',
  asyncHandler(async (req, res) => {
    const today = new Date();
    const tomorrow = new Date(today.getTime() + 86400000);
    const dayAfter = new Date(today.getTime() + 2 * 86400000);

    const checkIn =
      typeof req.query.checkIn === 'string' && req.query.checkIn
        ? req.query.checkIn
        : tomorrow.toISOString().slice(0, 10);
    const checkOut =
      typeof req.query.checkOut === 'string' && req.query.checkOut
        ? req.query.checkOut
        : dayAfter.toISOString().slice(0, 10);

    const data = await bookingService.searchAvailability({
      destination: typeof req.query.destination === 'string' ? req.query.destination : undefined,
      hotelId: typeof req.query.hotelId === 'string' ? req.query.hotelId : undefined,
      checkIn,
      checkOut,
      adults: Math.max(1, Number(req.query.adults) || 2),
      children: Math.max(0, Number(req.query.children) || 0),
      rooms: Math.max(1, Number(req.query.rooms) || 1),
      mealPlan: typeof req.query.mealPlan === 'string' ? req.query.mealPlan : 'CP',
    });

    res.json({ success: true, data });
  })
);

router.post(
  '/booking/price-quote',
  asyncHandler(async (req, res) => {
    const quote = await calculateServerQuote({
      hotelId: String(req.body.hotelId || ''),
      roomId: String(req.body.roomId || ''),
      checkIn: String(req.body.checkIn || ''),
      checkOut: String(req.body.checkOut || ''),
      adults: Math.max(1, Number(req.body.adults) || 2),
      children: Math.max(0, Number(req.body.children) || 0),
      roomCount: Math.max(1, Number(req.body.roomCount) || 1),
      mealPlan: String(req.body.mealPlan || 'CP'),
      promoCode: req.body.promoCode ? String(req.body.promoCode) : null,
    });

    res.json({
      success: true,
      data: serializeDecimals({
        hotelName: quote.hotel.name,
        roomName: quote.room.name,
        nights: quote.nights,
        roomCount: quote.roomCount,
        subtotal: quote.subtotal,
        discount: quote.discount,
        taxes: quote.taxes,
        additionalCharges: quote.additionalCharges,
        totalAmount: quote.totalAmount,
        cancellationPolicy: quote.cancellationPolicy,
        appliedOffer: quote.appliedOffer,
        inventoryMode: quote.inventoryMode,
        isLivePmsConnected: quote.isLivePmsConnected,
      }),
    });
  })
);

router.post(
  '/booking/initiate',
  checkoutLimiter,
  asyncHandler(async (req, res) => {
    const parsed = bookingInitiateSchema.parse(req.body);
    const result = await bookingService.initiateReservation(parsed);
    res.status(201).json({ success: true, data: result });
  })
);

/**
 * Controlled Development Sandbox payment simulator endpoint:
 * Explicitly blocked unless PAYMENT_GATEWAY === 'development_sandbox' AND NODE_ENV !== 'production'
 * (or explicit sandbox mode). Generates server-verified signature rather than trusting URL query params.
 */
router.post(
  '/booking/sandbox-authorize',
  checkoutLimiter,
  asyncHandler(async (req, res) => {
    if (env.PAYMENT_GATEWAY !== 'development_sandbox') {
      throw new AppError('Sandbox authorization is disabled when live payment gateway is active.', 403);
    }

    const { bookingReference, gatewayOrderId, outcome } = req.body;
    if (!bookingReference || !gatewayOrderId) {
      throw new AppError('bookingReference and gatewayOrderId are required.', 400);
    }

    if (outcome === 'failed') {
      const failed = await bookingService.recordFailedPaymentAndRelease({
        bookingReference,
        gatewayOrderId,
        reason: 'Simulated payment decline in Development Booking Mode',
      });
      return res.json({ success: false, status: 'FAILED', data: failed });
    }

    const paymentId = `pay_dev_${crypto.randomBytes(8).toString('hex')}`;
    const signature = paymentService.signSandboxAuthorization(gatewayOrderId, paymentId);

    const confirmed = await bookingService.confirmVerifiedPayment({
      bookingReference,
      gatewayOrderId,
      paymentId,
      signature,
    });

    res.json({ success: true, status: 'CONFIRMED', data: confirmed });
  })
);

router.post(
  '/booking/verify-payment',
  checkoutLimiter,
  asyncHandler(async (req, res) => {
    const { bookingReference, gatewayOrderId, paymentId, signature } = req.body;
    if (!bookingReference || !gatewayOrderId || !paymentId || !signature) {
      throw new AppError('Missing payment verification fields.', 400);
    }

    const confirmed = await bookingService.confirmVerifiedPayment({
      bookingReference,
      gatewayOrderId,
      paymentId,
      signature,
    });

    res.json({ success: true, data: confirmed });
  })
);

router.post(
  '/webhooks/payment',
  asyncHandler(async (req, res) => {
    const signatureHeader = String(
      req.headers['x-razorpay-signature'] || req.headers['x-webhook-signature'] || ''
    );
    const rawPayload = JSON.stringify(req.body);

    if (!paymentService.verifyWebhookSignature(rawPayload, signatureHeader)) {
      throw new AppError('Invalid webhook cryptographic signature.', 401, 'WEBHOOK_UNAUTHORIZED');
    }

    const event = req.body?.event;
    const entity = req.body?.payload?.payment?.entity;

    if (event === 'payment.captured' && entity?.order_id && entity?.id) {
      const paymentRow = await prisma.payment.findFirst({
        where: { gatewayOrderId: entity.order_id },
        include: { booking: true },
      });

      if (paymentRow && paymentRow.booking.bookingStatus !== 'CONFIRMED') {
        const sig = paymentService.signSandboxAuthorization(entity.order_id, entity.id);
        if (env.PAYMENT_GATEWAY === 'development_sandbox') {
          await bookingService.confirmVerifiedPayment({
            bookingReference: paymentRow.booking.bookingReference,
            gatewayOrderId: entity.order_id,
            paymentId: entity.id,
            signature: sig,
          });
        } else {
          await prisma.$transaction([
            prisma.payment.update({
              where: { id: paymentRow.id },
              data: {
                transactionId: entity.id,
                status: 'CAPTURED',
                webhookVerified: true,
                gatewayResponseReference: `WEBHOOK:${event}`,
              },
            }),
            prisma.booking.update({
              where: { id: paymentRow.bookingId },
              data: { paymentStatus: 'PAID', bookingStatus: 'CONFIRMED', expiresAt: null },
            }),
          ]);
        }
      }
    }

    res.json({ received: true });
  })
);

// Public Manage Booking Lookup & Guest Cancellation Request
router.post(
  '/booking/lookup',
  checkoutLimiter,
  asyncHandler(async (req, res) => {
    const bookingReference = String(req.body.bookingReference || '').trim().toUpperCase();
    const email = String(req.body.email || '').trim().toLowerCase();

    if (!bookingReference || !email) {
      throw new AppError('Booking reference and guest email are required.', 400);
    }

    const booking = await prisma.booking.findFirst({
      where: {
        bookingReference,
        guestEmail: email,
      },
      include: {
        hotel: {
          select: {
            name: true,
            slug: true,
            address: true,
            city: true,
            state: true,
            phone: true,
            email: true,
            checkInTime: true,
            checkOutTime: true,
          },
        },
        room: { select: { name: true, bedType: true, roomSize: true, cancellationPolicy: true } },
        payments: {
          select: {
            gateway: true,
            transactionId: true,
            amount: true,
            refundedAmount: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!booking) {
      throw new AppError('No reservation found matching that reference and email.', 404);
    }

    res.json({ success: true, data: serializeDecimals(booking) });
  })
);

router.post(
  '/booking/cancel-request',
  checkoutLimiter,
  asyncHandler(async (req, res) => {
    const bookingReference = String(req.body.bookingReference || '').trim().toUpperCase();
    const email = String(req.body.email || '').trim().toLowerCase();
    const reason = String(req.body.reason || 'Guest requested cancellation online').trim();

    const booking = await prisma.booking.findFirst({
      where: { bookingReference, guestEmail: email },
    });
    if (!booking) throw new AppError('Reservation not found.', 404);
    if (['CANCELLED', 'COMPLETED', 'EXPIRED'].includes(booking.bookingStatus)) {
      throw new AppError(`Booking cannot be cancelled in ${booking.bookingStatus} status.`, 400);
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        bookingStatus: 'CANCEL_REQUESTED',
        cancellationReason: reason,
      },
    });

    await notificationService.dispatch({
      eventKey: 'CANCELLATION_REQUEST',
      variables: {
        bookingReference: updated.bookingReference,
        status: updated.bookingStatus,
      },
    });

    res.json({ success: true, data: serializeDecimals(updated) });
  })
);

// ============================================================================
// ADMIN BOOKING MANAGEMENT (SECTION 15)
// ============================================================================

router.get(
  '/admin/bookings',
  requirePermission(PERMISSIONS.BOOKINGS_VIEW),
  asyncHandler(async (req, res) => {
    const hotelId = typeof req.query.hotelId === 'string' && req.query.hotelId ? req.query.hotelId : undefined;
    const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : undefined;
    const paymentStatus = typeof req.query.paymentStatus === 'string' && req.query.paymentStatus ? req.query.paymentStatus : undefined;
    const ref = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const startDate = typeof req.query.startDate === 'string' && req.query.startDate ? new Date(req.query.startDate) : undefined;
    const endDate = typeof req.query.endDate === 'string' && req.query.endDate ? new Date(req.query.endDate) : undefined;

    const where: Prisma.BookingWhereInput = {};
    if (hotelId) where.hotelId = hotelId;
    if (status) where.bookingStatus = status as any;
    if (paymentStatus) where.paymentStatus = paymentStatus as any;
    if (ref) {
      where.OR = [
        { bookingReference: { contains: ref } },
        { guestName: { contains: ref } },
        { guestEmail: { contains: ref } },
      ];
    }
    if (startDate || endDate) {
      where.checkIn = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }

    const bookings = await prisma.booking.findMany({
      where,
      include: {
        hotel: { select: { id: true, name: true, slug: true } },
        room: { select: { id: true, name: true } },
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    res.json({ success: true, data: serializeDecimals(bookings) });
  })
);

router.get(
  '/admin/bookings/export.csv',
  requirePermission(PERMISSIONS.BOOKINGS_VIEW),
  asyncHandler(async (_req, res) => {
    const bookings = await prisma.booking.findMany({
      include: { hotel: { select: { name: true } }, room: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'Booking Reference',
      'Guest Name',
      'Guest Email',
      'Guest Phone',
      'Hotel',
      'Room',
      'Check-In',
      'Check-Out',
      'Rooms',
      'Total Amount (INR)',
      'Payment Status',
      'Booking Status',
      'Source',
      'Created At',
    ].join(',');

    const lines = bookings.map((b) =>
      [
        b.bookingReference,
        b.guestName,
        b.guestEmail,
        b.guestPhone,
        b.hotel.name,
        b.room.name,
        b.checkIn.toISOString().slice(0, 10),
        b.checkOut.toISOString().slice(0, 10),
        b.roomCount,
        b.totalAmount.toFixed(2),
        b.paymentStatus,
        b.bookingStatus,
        b.bookingSource,
        b.createdAt.toISOString(),
      ]
        .map(esc)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="terraa-bookings.csv"');
    res.send([header, ...lines].join('\n'));
  })
);

router.patch(
  '/admin/bookings/:id/status',
  requirePermission(PERMISSIONS.BOOKINGS_MANAGE),
  asyncHandler(async (req, res) => {
    const nextStatus = String(req.body.bookingStatus || '');
    const reason = String(req.body.reason || 'Updated by administrator');

    if (nextStatus === 'CANCELLED') {
      const cancelled = await bookingService.cancelReservationAndReconcile({
        bookingId: req.params.id,
        reason,
      });
      await recordAuditLog({
        req,
        action: 'BOOKING_CANCELLED',
        entity: 'Booking',
        entityId: req.params.id,
        details: { reason },
      });
      return res.json({ success: true, data: cancelled });
    }

    if (!['CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCEL_REQUESTED'].includes(nextStatus)) {
      throw new AppError('Invalid reservation status transition.', 400);
    }

    const existing = await prisma.booking.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Booking not found.', 404);
    if (nextStatus === 'CONFIRMED' && existing.paymentStatus !== 'PAID') {
      throw new AppError('Cannot mark unpaid reservation as CONFIRMED without verified payment.', 422);
    }

    const updated = await prisma.booking.update({
      where: { id: req.params.id },
      data: { bookingStatus: nextStatus as any },
      include: {
        hotel: { select: { id: true, name: true } },
        room: { select: { id: true, name: true } },
        payments: true,
      },
    });

    await recordAuditLog({
      req,
      action: `BOOKING_STATUS_${nextStatus}`,
      entity: 'Booking',
      entityId: updated.id,
    });

    res.json({ success: true, data: serializeDecimals(updated) });
  })
);

router.post(
  '/admin/bookings/:id/refund',
  requirePermission(PERMISSIONS.BOOKINGS_REFUND),
  asyncHandler(async (req, res) => {
    const refundAmount = Number(req.body.refundAmount);
    const reason = String(req.body.reason || 'Authorized refund processed');
    if (!refundAmount || refundAmount <= 0) {
      throw new AppError('Valid refund amount greater than zero is required.', 400);
    }

    const updated = await bookingService.cancelReservationAndReconcile({
      bookingId: req.params.id,
      reason,
      refundAmount,
    });

    await recordAuditLog({
      req,
      action: 'BOOKING_REFUND_PROCESSED',
      entity: 'Booking',
      entityId: req.params.id,
      details: { refundAmount, reason },
    });

    res.json({ success: true, data: updated });
  })
);

export default router;
