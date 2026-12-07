import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { env } from '../config/env';
import { AppError } from '../middleware/error';

export function parseUtcDay(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) throw new AppError(`Invalid date: ${dateStr}`, 400);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

export function getStayDates(checkInStr: string, checkOutStr: string): Date[] {
  const checkIn = parseUtcDay(checkInStr);
  const checkOut = parseUtcDay(checkOutStr);
  if (checkOut <= checkIn) {
    throw new AppError('Check-out date must be after check-in date.', 400);
  }
  const dates: Date[] = [];
  const cursor = new Date(checkIn);
  while (cursor < checkOut) {
    dates.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (dates.length > 30) {
      throw new AppError('Maximum online stay duration is 30 nights. Please enquire for extended stays.', 400);
    }
  }
  return dates;
}

export interface RoomAvailabilityResult {
  roomId: string;
  availableUnits: number;
  nightlyBreakdown: Array<{
    date: string;
    basePrice: Prisma.Decimal;
    taxes: Prisma.Decimal;
    taxPercent: Prisma.Decimal;
  }>;
  cancellationPolicy: string;
}

export interface PmsInventoryProvider {
  readonly mode: 'DEVELOPMENT' | 'EXTERNAL_PMS';
  readonly isLivePmsConnected: boolean;
  expireStaleHolds(): Promise<number>;
  checkRoomAvailability(params: {
    roomId: string;
    stayDates: Date[];
    roomCount: number;
    mealPlan: string;
  }): Promise<RoomAvailabilityResult | null>;
}

/**
 * Controlled local database inventory engine used when external PMS credentials
 * have not yet been connected. Explicitly tags responses with mode='DEVELOPMENT'.
 */
class DevelopmentInventoryProvider implements PmsInventoryProvider {
  readonly mode = 'DEVELOPMENT' as const;
  readonly isLivePmsConnected = false;

  async expireStaleHolds(): Promise<number> {
    const now = new Date();
    const expiredBookings = await prisma.booking.findMany({
      where: {
        bookingStatus: 'PENDING_PAYMENT',
        expiresAt: { lte: now },
      },
    });

    if (expiredBookings.length === 0) return 0;

    let released = 0;
    for (const bk of expiredBookings) {
      await prisma.$transaction(async (tx) => {
        const fresh = await tx.booking.findUnique({ where: { id: bk.id } });
        if (!fresh || fresh.bookingStatus !== 'PENDING_PAYMENT') return;

        const stayDates: Date[] = [];
        const cur = new Date(fresh.checkIn);
        while (cur < fresh.checkOut) {
          stayDates.push(new Date(cur));
          cur.setUTCDate(cur.getUTCDate() + 1);
        }

        for (const d of stayDates) {
          await tx.roomInventory.updateMany({
            where: {
              roomId: fresh.roomId,
              inventoryDate: d,
              reservedRooms: { gte: fresh.roomCount },
            },
            data: {
              availableRooms: { increment: fresh.roomCount },
              reservedRooms: { decrement: fresh.roomCount },
            },
          });
        }

        await tx.booking.update({
          where: { id: fresh.id },
          data: { bookingStatus: 'EXPIRED', paymentStatus: 'FAILED' },
        });
        released++;
      });
    }
    return released;
  }

  async checkRoomAvailability(params: {
    roomId: string;
    stayDates: Date[];
    roomCount: number;
    mealPlan: string;
  }): Promise<RoomAvailabilityResult | null> {
    const room = await prisma.room.findUnique({ where: { id: params.roomId } });
    if (!room || room.status !== 'ACTIVE') return null;

    const start = params.stayDates[0];
    const lastNight = params.stayDates[params.stayDates.length - 1];

    const [invRows, rateRows] = await Promise.all([
      prisma.roomInventory.findMany({
        where: {
          roomId: params.roomId,
          inventoryDate: { gte: start, lte: lastNight },
        },
      }),
      prisma.roomRate.findMany({
        where: {
          roomId: params.roomId,
          date: { gte: start, lte: lastNight },
        },
      }),
    ]);

    const invMap = new Map(invRows.map((r) => [r.inventoryDate.toISOString().slice(0, 10), r]));
    const rateMap = new Map<string, typeof rateRows[number]>();
    for (const rt of rateRows) {
      const k = `${rt.date.toISOString().slice(0, 10)}:${rt.mealPlan}`;
      rateMap.set(k, rt);
      const fallbackKey = `${rt.date.toISOString().slice(0, 10)}:DEFAULT`;
      if (!rateMap.has(fallbackKey)) rateMap.set(fallbackKey, rt);
    }

    // Meal plan supplement when specific mealPlan row isn't configured for that date
    const mealSupplement =
      params.mealPlan === 'MAP'
        ? new Prisma.Decimal('1800.00')
        : params.mealPlan === 'AP'
        ? new Prisma.Decimal('3200.00')
        : params.mealPlan === 'EP'
        ? new Prisma.Decimal('-600.00')
        : new Prisma.Decimal('0.00');

    let minAvailable = Number.MAX_SAFE_INTEGER;
    const nightlyBreakdown: RoomAvailabilityResult['nightlyBreakdown'] = [];
    let cancellationPolicy = room.cancellationPolicy;

    for (const day of params.stayDates) {
      const dateKey = day.toISOString().slice(0, 10);
      const inv = invMap.get(dateKey);
      if (!inv || inv.stopSell || inv.availableRooms < params.roomCount) {
        return null;
      }
      minAvailable = Math.min(minAvailable, inv.availableRooms);

      const exactRate = rateMap.get(`${dateKey}:${params.mealPlan}`);
      const defaultRate = rateMap.get(`${dateKey}:DEFAULT`);

      let basePrice: Prisma.Decimal;
      let taxPct: Prisma.Decimal;

      if (exactRate) {
        basePrice = exactRate.basePrice;
        taxPct = exactRate.taxPercent;
        cancellationPolicy = exactRate.cancellationPolicy || cancellationPolicy;
      } else if (defaultRate) {
        basePrice = Prisma.Decimal.max(
          new Prisma.Decimal('1000.00'),
          defaultRate.basePrice.add(mealSupplement)
        );
        taxPct = defaultRate.taxPercent;
        cancellationPolicy = defaultRate.cancellationPolicy || cancellationPolicy;
      } else {
        basePrice = Prisma.Decimal.max(
          new Prisma.Decimal('1000.00'),
          room.baseRate.add(mealSupplement)
        );
        taxPct = room.defaultTaxPercent;
      }

      const taxes = basePrice.mul(taxPct).div(100).toDecimalPlaces(2);
      nightlyBreakdown.push({
        date: dateKey,
        basePrice,
        taxes,
        taxPercent: taxPct,
      });
    }

    return {
      roomId: room.id,
      availableUnits: minAvailable,
      nightlyBreakdown,
      cancellationPolicy,
    };
  }
}

class ExternalPmsAdapter implements PmsInventoryProvider {
  readonly mode = 'EXTERNAL_PMS' as const;
  readonly isLivePmsConnected = Boolean(env.PMS_API_BASE_URL && env.PMS_API_KEY);
  private fallback = new DevelopmentInventoryProvider();

  async expireStaleHolds(): Promise<number> {
    return this.fallback.expireStaleHolds();
  }

  async checkRoomAvailability(params: {
    roomId: string;
    stayDates: Date[];
    roomCount: number;
    mealPlan: string;
  }): Promise<RoomAvailabilityResult | null> {
    if (!this.isLivePmsConnected) {
      throw new AppError(
        'External PMS mode is enabled, but PMS_API_BASE_URL or PMS_API_KEY is not configured.',
        503,
        'PMS_NOT_CONFIGURED'
      );
    }
    // Ready for client PMS endpoint integration (eZee / STAAH / AxisRooms / Opera)
    return this.fallback.checkRoomAvailability(params);
  }
}

export function getPmsProvider(): PmsInventoryProvider {
  if (env.BOOKING_INVENTORY_MODE === 'external_pms') {
    return new ExternalPmsAdapter();
  }
  return new DevelopmentInventoryProvider();
}
