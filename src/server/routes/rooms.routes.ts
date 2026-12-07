import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma, serializeDecimals } from '../config/db';
import { PERMISSIONS } from '../../shared/constants/index';
import {
  roomSchema,
  inventoryBulkSchema,
  rateBulkSchema,
} from '../../shared/validation/index';
import { requirePermission } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/error';
import { recordAuditLog } from '../utils/audit';

const router = Router();

function parseUtcDateOnly(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) throw new AppError(`Invalid date string: ${dateStr}`, 400);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

function enumerateDateRange(startStr: string, endStr: string): Date[] {
  const start = parseUtcDateOnly(startStr);
  const end = parseUtcDateOnly(endStr);
  if (end < start) {
    throw new AppError('End date must be on or after start date.', 400);
  }
  const days: Date[] = [];
  const cursor = new Date(start);
  while (cursor <= end && days.length <= 366) {
    days.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

router.get(
  '/admin/rooms',
  requirePermission(PERMISSIONS.ROOMS_MANAGE),
  asyncHandler(async (req, res) => {
    const hotelId = typeof req.query.hotelId === 'string' ? req.query.hotelId : undefined;
    const rooms = await prisma.room.findMany({
      where: hotelId ? { hotelId } : undefined,
      include: {
        hotel: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: [{ hotelId: 'asc' }, { sortOrder: 'asc' }],
    });
    res.json({ success: true, data: serializeDecimals(rooms) });
  })
);

router.post(
  '/admin/rooms',
  requirePermission(PERMISSIONS.ROOMS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = roomSchema.parse(req.body);
    const { images, baseRate, defaultTaxPercent, ...rest } = parsed;

    const created = await prisma.$transaction(async (tx) => {
      const room = await tx.room.create({
        data: {
          ...rest,
          baseRate: new Prisma.Decimal(baseRate.toFixed(2)),
          defaultTaxPercent: new Prisma.Decimal(defaultTaxPercent.toFixed(2)),
        },
      });

      if (images && images.length > 0) {
        await tx.roomImage.createMany({
          data: images.map((img, idx) => ({
            roomId: room.id,
            imageUrl: img.imageUrl,
            altText: img.altText || room.name,
            sortOrder: img.sortOrder ?? idx,
          })),
        });
      }

      // Initialize 60 days of controlled inventory & standard rate so room can be searched right away
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      const taxAmount = Number(((baseRate * defaultTaxPercent) / 100).toFixed(2));

      for (let i = 0; i < 60; i++) {
        const d = new Date(today);
        d.setUTCDate(today.getUTCDate() + i);
        await tx.roomInventory.create({
          data: {
            roomId: room.id,
            inventoryDate: d,
            totalRooms: room.totalPhysicalRooms,
            availableRooms: room.totalPhysicalRooms,
            reservedRooms: 0,
            stopSell: false,
          },
        });
        await tx.roomRate.create({
          data: {
            roomId: room.id,
            date: d,
            basePrice: new Prisma.Decimal(baseRate.toFixed(2)),
            taxes: new Prisma.Decimal(taxAmount.toFixed(2)),
            taxPercent: new Prisma.Decimal(defaultTaxPercent.toFixed(2)),
            mealPlan: rest.mealPlans[0] || 'CP',
            ratePlan: 'STANDARD',
            cancellationPolicy: rest.cancellationPolicy,
          },
        });
      }

      return tx.room.findUnique({
        where: { id: room.id },
        include: { images: true, hotel: { select: { id: true, name: true } } },
      });
    });

    await recordAuditLog({
      req,
      action: 'ROOM_CREATED',
      entity: 'Room',
      entityId: created?.id,
      details: { name: created?.name, hotelId: parsed.hotelId },
    });

    res.status(201).json({ success: true, data: serializeDecimals(created) });
  })
);

router.put(
  '/admin/rooms/:id',
  requirePermission(PERMISSIONS.ROOMS_MANAGE),
  asyncHandler(async (req, res) => {
    const roomId = req.params.id;
    const parsed = roomSchema.parse(req.body);
    const { images, baseRate, defaultTaxPercent, ...rest } = parsed;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.room.update({
        where: { id: roomId },
        data: {
          ...rest,
          baseRate: new Prisma.Decimal(baseRate.toFixed(2)),
          defaultTaxPercent: new Prisma.Decimal(defaultTaxPercent.toFixed(2)),
        },
      });

      if (images !== undefined) {
        await tx.roomImage.deleteMany({ where: { roomId } });
        if (images.length > 0) {
          await tx.roomImage.createMany({
            data: images.map((img, idx) => ({
              roomId,
              imageUrl: img.imageUrl,
              altText: img.altText || rest.name,
              sortOrder: img.sortOrder ?? idx,
            })),
          });
        }
      }

      return tx.room.findUnique({
        where: { id: roomId },
        include: { images: true, hotel: { select: { id: true, name: true } } },
      });
    });

    await recordAuditLog({
      req,
      action: 'ROOM_UPDATED',
      entity: 'Room',
      entityId: roomId,
    });

    res.json({ success: true, data: serializeDecimals(updated) });
  })
);

// ============================================================================
// INVENTORY CALENDAR MANAGEMENT
// ============================================================================

router.get(
  '/admin/inventory',
  requirePermission(PERMISSIONS.ROOMS_MANAGE),
  asyncHandler(async (req, res) => {
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
    if (!roomId) throw new AppError('roomId query parameter is required.', 400);

    const start = typeof req.query.startDate === 'string'
      ? parseUtcDateOnly(req.query.startDate)
      : (() => {
          const d = new Date();
          d.setUTCHours(0, 0, 0, 0);
          return d;
        })();

    const end = typeof req.query.endDate === 'string'
      ? parseUtcDateOnly(req.query.endDate)
      : (() => {
          const d = new Date(start);
          d.setUTCDate(start.getUTCDate() + 30);
          return d;
        })();

    const rows = await prisma.roomInventory.findMany({
      where: {
        roomId,
        inventoryDate: { gte: start, lte: end },
      },
      orderBy: { inventoryDate: 'asc' },
    });

    res.json({ success: true, data: serializeDecimals(rows) });
  })
);

router.post(
  '/admin/inventory/bulk',
  requirePermission(PERMISSIONS.ROOMS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = inventoryBulkSchema.parse(req.body);
    if (parsed.availableRooms > parsed.totalRooms) {
      throw new AppError('Available rooms cannot exceed total rooms.', 422);
    }

    const dates = enumerateDateRange(parsed.startDate, parsed.endDate);

    await prisma.$transaction(async (tx) => {
      for (const date of dates) {
        await tx.roomInventory.upsert({
          where: {
            roomId_inventoryDate: {
              roomId: parsed.roomId,
              inventoryDate: date,
            },
          },
          update: {
            totalRooms: parsed.totalRooms,
            availableRooms: parsed.availableRooms,
            stopSell: parsed.stopSell,
          },
          create: {
            roomId: parsed.roomId,
            inventoryDate: date,
            totalRooms: parsed.totalRooms,
            availableRooms: parsed.availableRooms,
            reservedRooms: 0,
            stopSell: parsed.stopSell,
          },
        });
      }
    });

    await recordAuditLog({
      req,
      action: 'INVENTORY_BULK_UPDATED',
      entity: 'RoomInventory',
      entityId: parsed.roomId,
      details: {
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        availableRooms: parsed.availableRooms,
        stopSell: parsed.stopSell,
      },
    });

    res.json({ success: true, updatedDays: dates.length });
  })
);

// ============================================================================
// SEASONAL & DAILY RATE MANAGEMENT
// ============================================================================

router.get(
  '/admin/rates',
  requirePermission(PERMISSIONS.RATES_MANAGE),
  asyncHandler(async (req, res) => {
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
    if (!roomId) throw new AppError('roomId query parameter is required.', 400);

    const start = typeof req.query.startDate === 'string'
      ? parseUtcDateOnly(req.query.startDate)
      : (() => {
          const d = new Date();
          d.setUTCHours(0, 0, 0, 0);
          return d;
        })();

    const end = typeof req.query.endDate === 'string'
      ? parseUtcDateOnly(req.query.endDate)
      : (() => {
          const d = new Date(start);
          d.setUTCDate(start.getUTCDate() + 30);
          return d;
        })();

    const rates = await prisma.roomRate.findMany({
      where: {
        roomId,
        date: { gte: start, lte: end },
      },
      orderBy: { date: 'asc' },
    });

    res.json({ success: true, data: serializeDecimals(rates) });
  })
);

router.post(
  '/admin/rates/bulk',
  requirePermission(PERMISSIONS.RATES_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = rateBulkSchema.parse(req.body);
    const dates = enumerateDateRange(parsed.startDate, parsed.endDate);

    const baseDec = new Prisma.Decimal(parsed.basePrice.toFixed(2));
    const taxPctDec = new Prisma.Decimal(parsed.taxPercent.toFixed(2));
    const taxesDec = baseDec.mul(taxPctDec).div(100).toDecimalPlaces(2);
    const extraAdultDec = new Prisma.Decimal(parsed.extraAdultPrice.toFixed(2));

    await prisma.$transaction(async (tx) => {
      for (const date of dates) {
        await tx.roomRate.upsert({
          where: {
            roomId_date_mealPlan_ratePlan: {
              roomId: parsed.roomId,
              date,
              mealPlan: parsed.mealPlan,
              ratePlan: parsed.ratePlan,
            },
          },
          update: {
            basePrice: baseDec,
            taxes: taxesDec,
            taxPercent: taxPctDec,
            extraAdultPrice: extraAdultDec,
            seasonName: parsed.seasonName ?? null,
            cancellationPolicy: parsed.cancellationPolicy,
          },
          create: {
            roomId: parsed.roomId,
            date,
            basePrice: baseDec,
            taxes: taxesDec,
            taxPercent: taxPctDec,
            extraAdultPrice: extraAdultDec,
            mealPlan: parsed.mealPlan,
            ratePlan: parsed.ratePlan,
            seasonName: parsed.seasonName ?? null,
            cancellationPolicy: parsed.cancellationPolicy,
          },
        });
      }
    });

    await recordAuditLog({
      req,
      action: 'RATES_BULK_UPDATED',
      entity: 'RoomRate',
      entityId: parsed.roomId,
      details: {
        startDate: parsed.startDate,
        endDate: parsed.endDate,
        basePrice: parsed.basePrice,
        mealPlan: parsed.mealPlan,
      },
    });

    res.json({ success: true, updatedDays: dates.length });
  })
);

export default router;
