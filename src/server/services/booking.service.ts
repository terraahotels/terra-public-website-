import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma, serializeDecimals } from '../config/db';
import { env } from '../config/env';
import { AppError } from '../middleware/error';
import { getPmsProvider, getStayDates } from './pms.service';
import { paymentService } from './payment.service';
import { notificationService } from './notification.service';

export async function calculateServerQuote(params: {
  hotelId: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  roomCount: number;
  mealPlan: string;
  promoCode?: string | null;
}) {
  const pms = getPmsProvider();
  await pms.expireStaleHolds();

  const stayDates = getStayDates(params.checkIn, params.checkOut);
  const nights = stayDates.length;

  const hotel = await prisma.hotel.findUnique({ where: { id: params.hotelId } });
  if (!hotel || hotel.status !== 'PUBLISHED') {
    throw new AppError('Selected hotel is not currently available for booking.', 404);
  }

  const room = await prisma.room.findUnique({
    where: { id: params.roomId },
    include: { images: { orderBy: { sortOrder: 'asc' } } },
  });

  if (!room || room.hotelId !== hotel.id || room.status !== 'ACTIVE') {
    throw new AppError('Selected room category is not available.', 404);
  }

  // Validate occupancy per room
  const totalGuests = params.adults + params.children;
  if (params.adults > room.maxAdults * params.roomCount) {
    throw new AppError(
      `Maximum ${room.maxAdults} adults per room (${room.maxAdults * params.roomCount} for ${params.roomCount} room(s)).`,
      422,
      'CAPACITY_EXCEEDED'
    );
  }
  if (totalGuests > room.maxOccupancy * params.roomCount) {
    throw new AppError(
      `Maximum total occupancy is ${room.maxOccupancy} guests per room.`,
      422,
      'CAPACITY_EXCEEDED'
    );
  }

  const availability = await pms.checkRoomAvailability({
    roomId: room.id,
    stayDates,
    roomCount: params.roomCount,
    mealPlan: params.mealPlan,
  });

  if (!availability) {
    throw new AppError(
      'Selected room category is sold out or unavailable for one or more nights in your date range.',
      409,
      'INSUFFICIENT_INVENTORY'
    );
  }

  let singleRoomSubtotal = new Prisma.Decimal('0.00');
  let singleRoomTaxes = new Prisma.Decimal('0.00');
  for (const n of availability.nightlyBreakdown) {
    singleRoomSubtotal = singleRoomSubtotal.add(n.basePrice);
    singleRoomTaxes = singleRoomTaxes.add(n.taxes);
  }

  const subtotal = singleRoomSubtotal.mul(params.roomCount).toDecimalPlaces(2);
  let discount = new Prisma.Decimal('0.00');
  let appliedOffer: { id: string; title: string; promoCode: string | null } | null = null;

  if (params.promoCode && params.promoCode.trim()) {
    const code = params.promoCode.trim().toUpperCase();
    const now = new Date();
    const offer = await prisma.offer.findFirst({
      where: {
        promoCode: code,
        status: 'PUBLISHED',
        startDate: { lte: now },
        endDate: { gte: now },
      },
    });

    if (!offer) {
      throw new AppError(`Promotional code "${code}" is invalid or expired.`, 422, 'INVALID_PROMO');
    }

    const applicableList = Array.isArray(offer.applicableHotels)
      ? (offer.applicableHotels as string[])
      : [];
    if (applicableList.length > 0 && !applicableList.includes(hotel.id) && !applicableList.includes('ALL')) {
      throw new AppError('This promotional code is not valid for the selected property.', 422);
    }
    if (nights < offer.minNights) {
      throw new AppError(`Promotional code "${code}" requires a minimum stay of ${offer.minNights} nights.`, 422);
    }
    if (offer.minAmount && subtotal.lt(offer.minAmount)) {
      throw new AppError(
        `Promotional code "${code}" requires a minimum room subtotal of ₹${offer.minAmount.toFixed(0)}.`,
        422
      );
    }

    if (offer.discountType === 'PERCENTAGE') {
      discount = subtotal.mul(offer.discountValue).div(100).toDecimalPlaces(2);
    } else if (offer.discountType === 'FIXED_AMOUNT') {
      discount = Prisma.Decimal.min(subtotal, offer.discountValue);
    }
    appliedOffer = { id: offer.id, title: offer.title, promoCode: offer.promoCode };
  }

  const discountedSubtotal = Prisma.Decimal.max(new Prisma.Decimal('0.00'), subtotal.sub(discount));
  const avgTaxPct =
    availability.nightlyBreakdown[0]?.taxPercent ?? room.defaultTaxPercent;
  const taxes = discountedSubtotal.mul(avgTaxPct).div(100).toDecimalPlaces(2);
  const additionalCharges = new Prisma.Decimal('0.00');
  const totalAmount = discountedSubtotal.add(taxes).add(additionalCharges).toDecimalPlaces(2);

  return {
    hotel,
    room,
    stayDates,
    nights,
    roomCount: params.roomCount,
    availableUnits: availability.availableUnits,
    cancellationPolicy: availability.cancellationPolicy,
    nightlyBreakdown: availability.nightlyBreakdown,
    subtotal,
    discount,
    taxes,
    additionalCharges,
    totalAmount,
    appliedOffer,
    inventoryMode: pms.mode,
    isLivePmsConnected: pms.isLivePmsConnected,
  };
}

export const bookingService = {
  async searchAvailability(params: {
    destination?: string;
    hotelId?: string;
    checkIn: string;
    checkOut: string;
    adults: number;
    children: number;
    rooms: number;
    mealPlan?: string;
  }) {
    const pms = getPmsProvider();
    await pms.expireStaleHolds();

    const stayDates = getStayDates(params.checkIn, params.checkOut);
    const mealPlan = params.mealPlan || 'CP';

    const hotelWhere: Prisma.HotelWhereInput = { status: 'PUBLISHED' };
    if (params.hotelId) {
      hotelWhere.OR = [{ id: params.hotelId }, { slug: params.hotelId }];
    } else if (params.destination) {
      const q = params.destination.trim();
      hotelWhere.OR = [
        { destination: { slug: q } },
        { destination: { name: { contains: q } } },
        { city: { contains: q } },
        { state: { contains: q } },
        { name: { contains: q } },
      ];
    }

    const hotels = await prisma.hotel.findMany({
      where: hotelWhere,
      include: {
        destination: { select: { name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' }, take: 2 },
        rooms: {
          where: { status: 'ACTIVE' },
          include: { images: { orderBy: { sortOrder: 'asc' } } },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: [{ featured: 'desc' }, { name: 'asc' }],
    });

    const results = [];
    for (const hotel of hotels) {
      const availableRoomOptions = [];

      for (const room of hotel.rooms) {
        const totalGuests = params.adults + params.children;
        if (
          params.adults > room.maxAdults * params.rooms ||
          totalGuests > room.maxOccupancy * params.rooms
        ) {
          continue;
        }

        const avail = await pms.checkRoomAvailability({
          roomId: room.id,
          stayDates,
          roomCount: params.rooms,
          mealPlan,
        });

        if (!avail) continue;

        let roomSubtotal = new Prisma.Decimal('0.00');
        let roomTaxes = new Prisma.Decimal('0.00');
        for (const n of avail.nightlyBreakdown) {
          roomSubtotal = roomSubtotal.add(n.basePrice);
          roomTaxes = roomTaxes.add(n.taxes);
        }

        const totalSubtotal = roomSubtotal.mul(params.rooms).toDecimalPlaces(2);
        const totalTaxes = roomTaxes.mul(params.rooms).toDecimalPlaces(2);
        const avgNightly = roomSubtotal.div(stayDates.length).toDecimalPlaces(2);

        availableRoomOptions.push(
          serializeDecimals({
            id: room.id,
            name: room.name,
            slug: room.slug,
            description: room.description,
            roomSize: room.roomSize,
            bedType: room.bedType,
            maxAdults: room.maxAdults,
            maxChildren: room.maxChildren,
            maxOccupancy: room.maxOccupancy,
            amenities: room.amenities,
            mealPlans: room.mealPlans,
            selectedMealPlan: mealPlan,
            images: room.images,
            availableUnits: avail.availableUnits,
            cancellationPolicy: avail.cancellationPolicy,
            avgNightlyPrice: avgNightly,
            subtotalForStay: totalSubtotal,
            taxesForStay: totalTaxes,
            totalForStay: totalSubtotal.add(totalTaxes),
          })
        );
      }

      if (availableRoomOptions.length > 0) {
        results.push(
          serializeDecimals({
            hotel: {
              id: hotel.id,
              name: hotel.name,
              slug: hotel.slug,
              city: hotel.city,
              state: hotel.state,
              category: hotel.category,
              shortDescription: hotel.shortDescription,
              heroImage: hotel.images[0]?.imageUrl || '/images/hero-udaipur-palace.jpg',
              checkInTime: hotel.checkInTime,
              checkOutTime: hotel.checkOutTime,
            },
            availableRooms: availableRoomOptions,
          })
        );
      }
    }

    return {
      nights: stayDates.length,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      inventoryMode: pms.mode,
      isLivePmsConnected: pms.isLivePmsConnected,
      results,
    };
  },

  async initiateReservation(input: {
    hotelId: string;
    roomId: string;
    checkIn: string;
    checkOut: string;
    adults: number;
    children: number;
    roomCount: number;
    mealPlan: string;
    ratePlan: string;
    promoCode?: string | null;
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    guestCity?: string | null;
    guestCountry?: string;
    specialRequests?: string | null;
    bookingSource?: string;
    utmSource?: string | null;
    utmMedium?: string | null;
    utmCampaign?: string | null;
  }) {
    const quote = await calculateServerQuote(input);
    const holdMinutes = env.RESERVATION_HOLD_MINUTES;
    const expiresAt = new Date(Date.now() + holdMinutes * 60 * 1000);
    const year = new Date().getUTCFullYear();
    const randCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    const bookingReference = `TR-BK-${year}-${randCode}`;

    // Atomic DB transaction: lock & decrement available inventory for every night, create Guest & Booking
    const createdBooking = await prisma.$transaction(async (tx) => {
      for (const night of quote.stayDates) {
        const updated = await tx.roomInventory.updateMany({
          where: {
            roomId: quote.room.id,
            inventoryDate: night,
            stopSell: false,
            availableRooms: { gte: input.roomCount },
          },
          data: {
            availableRooms: { decrement: input.roomCount },
            reservedRooms: { increment: input.roomCount },
          },
        });

        if (updated.count !== 1) {
          throw new AppError(
            `Inventory changed during checkout for ${night.toISOString().slice(0, 10)}. Please re-check availability.`,
            409,
            'INVENTORY_CONFLICT'
          );
        }
      }

      const guest = await tx.guest.create({
        data: {
          name: input.guestName,
          email: input.guestEmail.toLowerCase(),
          phone: input.guestPhone,
          city: input.guestCity ?? null,
          country: input.guestCountry || 'India',
        },
      });

      const bk = await tx.booking.create({
        data: {
          bookingReference,
          guestId: guest.id,
          hotelId: quote.hotel.id,
          roomId: quote.room.id,
          offerId: quote.appliedOffer?.id ?? null,
          promoCode: quote.appliedOffer?.promoCode ?? null,
          guestName: input.guestName,
          guestEmail: input.guestEmail.toLowerCase(),
          guestPhone: input.guestPhone,
          specialRequests: input.specialRequests ?? null,
          mealPlan: input.mealPlan,
          ratePlan: input.ratePlan,
          checkIn: quote.stayDates[0],
          checkOut: new Date(
            Date.UTC(
              quote.stayDates[quote.stayDates.length - 1].getUTCFullYear(),
              quote.stayDates[quote.stayDates.length - 1].getUTCMonth(),
              quote.stayDates[quote.stayDates.length - 1].getUTCDate() + 1
            )
          ),
          nights: quote.nights,
          adults: input.adults,
          children: input.children,
          roomCount: input.roomCount,
          subtotal: quote.subtotal,
          taxes: quote.taxes,
          discount: quote.discount,
          additionalCharges: quote.additionalCharges,
          totalAmount: quote.totalAmount,
          currency: env.PAYMENT_CURRENCY,
          paymentStatus: 'PENDING',
          bookingStatus: 'PENDING_PAYMENT',
          inventoryMode: quote.inventoryMode,
          bookingSource: input.bookingSource || 'WEBSITE',
          utmSource: input.utmSource ?? null,
          utmMedium: input.utmMedium ?? null,
          utmCampaign: input.utmCampaign ?? null,
          expiresAt,
        },
        include: {
          hotel: { select: { id: true, name: true, slug: true, city: true, state: true, phone: true } },
          room: { select: { id: true, name: true, bedType: true, roomSize: true } },
        },
      });

      return bk;
    });

    const gatewayOrder = await paymentService.createPaymentOrder({
      bookingReference: createdBooking.bookingReference,
      amountInRupees: Number(createdBooking.totalAmount),
      currency: createdBooking.currency,
    });

    await prisma.payment.create({
      data: {
        bookingId: createdBooking.id,
        gateway: gatewayOrder.gateway,
        gatewayOrderId: gatewayOrder.gatewayOrderId,
        amount: createdBooking.totalAmount,
        currency: createdBooking.currency,
        status: 'INITIATED',
      },
    });

    await notificationService.dispatch({
      eventKey: 'NEW_BOOKING',
      recipientEmail: createdBooking.guestEmail,
      variables: {
        bookingReference: createdBooking.bookingReference,
        guestName: createdBooking.guestName,
        hotelName: createdBooking.hotel.name,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        totalAmount: createdBooking.totalAmount.toFixed(2),
      },
    });

    return serializeDecimals({
      booking: createdBooking,
      paymentOrder: gatewayOrder,
    });
  },

  async confirmVerifiedPayment(params: {
    bookingReference: string;
    gatewayOrderId: string;
    paymentId: string;
    signature: string;
  }) {
    const verification = paymentService.verifyCheckoutSignature({
      gatewayOrderId: params.gatewayOrderId,
      paymentId: params.paymentId,
      signature: params.signature,
    });

    const confirmed = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { bookingReference: params.bookingReference },
        include: {
          hotel: { select: { id: true, name: true, slug: true, address: true, city: true, state: true, phone: true, checkInTime: true, checkOutTime: true } },
          room: { select: { id: true, name: true, bedType: true, roomSize: true } },
          payments: true,
        },
      });

      if (!booking) throw new AppError('Booking record not found.', 404);
      if (booking.bookingStatus === 'CONFIRMED' && booking.paymentStatus === 'PAID') {
        return booking; // Idempotent guard against duplicate conversions
      }
      if (booking.bookingStatus === 'EXPIRED' || booking.bookingStatus === 'CANCELLED') {
        throw new AppError(
          'This reservation hold has expired or been cancelled prior to payment confirmation.',
          409,
          'BOOKING_EXPIRED'
        );
      }

      const matchingPayment = booking.payments.find(
        (p) => p.gatewayOrderId === params.gatewayOrderId
      );
      if (!matchingPayment) {
        throw new AppError('Gateway order ID does not match this reservation.', 400);
      }

      await tx.payment.update({
        where: { id: matchingPayment.id },
        data: {
          transactionId: verification.transactionId,
          status: 'CAPTURED',
          webhookVerified: true,
          gatewayResponseReference: verification.gatewayResponseReference,
        },
      });

      return tx.booking.update({
        where: { id: booking.id },
        data: {
          paymentStatus: 'PAID',
          bookingStatus: 'CONFIRMED',
          expiresAt: null,
        },
        include: {
          hotel: { select: { id: true, name: true, slug: true, address: true, city: true, state: true, phone: true, checkInTime: true, checkOutTime: true } },
          room: { select: { id: true, name: true, bedType: true, roomSize: true } },
          payments: true,
        },
      });
    });

    await notificationService.dispatch({
      eventKey: 'PAYMENT_SUCCESS',
      recipientEmail: confirmed.guestEmail,
      variables: {
        bookingReference: confirmed.bookingReference,
        guestName: confirmed.guestName,
        hotelName: confirmed.hotel.name,
        totalAmount: confirmed.totalAmount.toFixed(2),
      },
    });

    return serializeDecimals(confirmed);
  },

  async recordFailedPaymentAndRelease(params: {
    bookingReference: string;
    gatewayOrderId: string;
    reason?: string;
  }) {
    const released = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { bookingReference: params.bookingReference },
        include: { payments: true, hotel: true },
      });
      if (!booking) throw new AppError('Booking not found.', 404);
      if (booking.bookingStatus !== 'PENDING_PAYMENT') return booking;

      const cur = new Date(booking.checkIn);
      while (cur < booking.checkOut) {
        await tx.roomInventory.updateMany({
          where: {
            roomId: booking.roomId,
            inventoryDate: new Date(cur),
            reservedRooms: { gte: booking.roomCount },
          },
          data: {
            availableRooms: { increment: booking.roomCount },
            reservedRooms: { decrement: booking.roomCount },
          },
        });
        cur.setUTCDate(cur.getUTCDate() + 1);
      }

      await tx.payment.updateMany({
        where: { bookingId: booking.id, gatewayOrderId: params.gatewayOrderId },
        data: {
          status: 'FAILED',
          gatewayResponseReference: params.reason || 'Payment failed',
        },
      });

      return tx.booking.update({
        where: { id: booking.id },
        data: {
          paymentStatus: 'FAILED',
          bookingStatus: 'CANCELLED',
          cancellationReason: params.reason || 'Payment failed',
          cancelledAt: new Date(),
        },
      });
    });

    await notificationService.dispatch({
      eventKey: 'PAYMENT_FAILURE',
      recipientEmail: released.guestEmail,
      variables: { bookingReference: released.bookingReference },
    });

    return serializeDecimals(released);
  },

  async cancelReservationAndReconcile(params: {
    bookingId: string;
    reason: string;
    refundAmount?: number;
  }) {
    return prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: params.bookingId },
        include: { payments: true },
      });
      if (!booking) throw new AppError('Booking not found.', 404);
      if (booking.bookingStatus === 'CANCELLED') return serializeDecimals(booking);

      // Reconcile inventory if booking held rooms
      if (
        booking.bookingStatus === 'CONFIRMED' ||
        booking.bookingStatus === 'PENDING_PAYMENT' ||
        booking.bookingStatus === 'CANCEL_REQUESTED'
      ) {
        const cur = new Date(booking.checkIn);
        while (cur < booking.checkOut) {
          await tx.roomInventory.updateMany({
            where: {
              roomId: booking.roomId,
              inventoryDate: new Date(cur),
              reservedRooms: { gte: booking.roomCount },
            },
            data: {
              availableRooms: { increment: booking.roomCount },
              reservedRooms: { decrement: booking.roomCount },
            },
          });
          cur.setUTCDate(cur.getUTCDate() + 1);
        }
      }

      let nextPaymentStatus = booking.paymentStatus;
      if (params.refundAmount && params.refundAmount > 0 && booking.paymentStatus === 'PAID') {
        const refundDec = new Prisma.Decimal(params.refundAmount.toFixed(2));
        if (refundDec.gt(booking.totalAmount)) {
          throw new AppError('Refund amount cannot exceed total paid amount.', 422);
        }
        nextPaymentStatus = refundDec.eq(booking.totalAmount)
          ? 'REFUNDED'
          : 'PARTIALLY_REFUNDED';

        const capturedPayment = booking.payments.find((p) => p.status === 'CAPTURED');
        if (capturedPayment) {
          await tx.payment.update({
            where: { id: capturedPayment.id },
            data: {
              refundedAmount: refundDec,
              status: 'REFUNDED',
            },
          });
        }
      }

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: {
          bookingStatus: 'CANCELLED',
          paymentStatus: nextPaymentStatus,
          cancelledAt: new Date(),
          cancellationReason: params.reason,
        },
        include: {
          hotel: { select: { id: true, name: true } },
          room: { select: { id: true, name: true } },
          payments: true,
        },
      });

      return serializeDecimals(updated);
    });
  },
};
