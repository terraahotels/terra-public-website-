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

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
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

  console.error('[server-error]', req.method, req.originalUrl, err);
  // Visitors opening a page get a readable page rather than raw JSON.
  if (req.method === 'GET' && !req.path.startsWith('/api/') && req.accepts(['html', 'json']) === 'html') {
    return res
      .status(500)
      .setHeader('Content-Type', 'text/html; charset=utf-8')
      .send(
        '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<meta name="robots" content="noindex"><title>Terraa Hotels</title></head>' +
          '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0E1A22;color:#F4F0E8;font-family:Georgia,serif;text-align:center;padding:24px">' +
          '<div><p style="letter-spacing:.3em;font:600 11px sans-serif;color:#E6BE55">TERRAA HOTELS</p>' +
          '<h1 style="font-weight:400;font-size:34px;margin:12px 0">We’ll be right back</h1>' +
          '<p style="font:15px sans-serif;opacity:.8">The website is temporarily unavailable. Please try again in a few minutes.</p></div></body></html>'
      );
  }
  return res.status(500).json({
    success: false,
    error: 'An unexpected server error occurred.',
  });
}
