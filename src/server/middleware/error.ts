import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

export class AppError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: err.message,
      code: err.code,
    });
  }

  if (err instanceof ZodError) {
    return res.status(422).json({
      success: false,
      error: 'Validation failed. Please check the highlighted fields.',
      details: err.flatten().fieldErrors,
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = Array.isArray(err.meta?.target) ? err.meta?.target.join(', ') : 'unique field';
      return res.status(409).json({
        success: false,
        error: `A record with this ${target} already exists.`,
        code: 'DUPLICATE_RECORD',
      });
    }
    if (err.code === 'P2003') {
      return res.status(409).json({
        success: false,
        error: 'This record is linked to historical bookings or related records and cannot be deleted. Archive it instead.',
        code: 'REFERENTIAL_INTEGRITY',
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        success: false,
        error: 'Requested record was not found.',
      });
    }
  }

  console.error('[server-error]', err);
  return res.status(500).json({
    success: false,
    error: 'An unexpected server error occurred.',
  });
}
