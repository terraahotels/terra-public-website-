import type { Request } from 'express';
import { prisma } from '../config/db';
import type { Prisma } from '@prisma/client';

export async function recordAuditLog(params: {
  req?: Request;
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}) {
  try {
    const ipAddress =
      (params.req?.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      params.req?.ip ||
      null;
    const userAgent = (params.req?.headers['user-agent'] || '').slice(0, 250) || null;

    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? params.req?.authUser?.id ?? null,
        action: params.action,
        entity: params.entity,
        entityId: params.entityId ?? null,
        ipAddress,
        userAgent,
        details: (params.details ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    console.error('[audit] Failed to write audit log:', err);
  }
}
