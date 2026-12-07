import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../config/db';
import type { PermissionKey } from '../../shared/constants/index';

export interface AuthUserContext {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUserContext;
    }
  }
}

export const AUTH_COOKIE_NAME = 'terraa_admin_session';

export function signAuthToken(payload: { sub: string; email: string; roleId: string }): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

function extractToken(req: Request): string | null {
  if (req.cookies && typeof req.cookies[AUTH_COOKIE_NAME] === 'string') {
    return req.cookies[AUTH_COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function resolveAuthUser(req: Request): Promise<AuthUserContext | null> {
  const token = extractToken(req);
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as { sub: string };
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: { role: true },
    });
    if (!user || user.status !== 'ACTIVE') return null;

    const perms = Array.isArray(user.role.permissions)
      ? (user.role.permissions as string[])
      : [];

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      roleId: user.roleId,
      roleName: user.role.name,
      permissions: perms,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authUser = await resolveAuthUser(req);
  if (!authUser) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required. Please sign in to continue.',
    });
  }
  req.authUser = authUser;
  next();
}

export function requirePermission(...requiredPermissions: PermissionKey[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      const authUser = await resolveAuthUser(req);
      if (!authUser) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required.',
        });
      }
      req.authUser = authUser;
    }

    const userPerms = new Set(req.authUser.permissions);
    const allowed = requiredPermissions.every((p) => userPerms.has(p));

    if (!allowed) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions for this operation.',
        required: requiredPermissions,
      });
    }
    next();
  };
}
