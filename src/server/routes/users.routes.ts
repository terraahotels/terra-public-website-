import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/db';
import { PERMISSIONS, ALL_PERMISSIONS } from '../../shared/constants/index';
import { userCreateSchema, userUpdateSchema, roleSchema } from '../../shared/validation/index';
import { requirePermission } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/error';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get(
  '/users',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      include: { role: true },
      orderBy: { createdAt: 'asc' },
    });

    res.json({
      success: true,
      data: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        roleId: u.roleId,
        roleName: u.role.name,
        status: u.status,
        lastLogin: u.lastLogin,
        createdAt: u.createdAt,
      })),
    });
  })
);

router.get(
  '/users/assignable',
  requirePermission(PERMISSIONS.LEADS_VIEW),
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      where: { status: 'ACTIVE' },
      include: { role: true },
      orderBy: { name: 'asc' },
    });
    res.json({
      success: true,
      data: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        roleName: u.role.name,
      })),
    });
  })
);

router.post(
  '/users',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const data = userCreateSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(data.password, 12);

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        phone: data.phone ?? null,
        passwordHash,
        roleId: data.roleId,
        status: data.status,
      },
      include: { role: true },
    });

    await recordAuditLog({
      req,
      action: 'USER_CREATED',
      entity: 'User',
      entityId: user.id,
      details: { email: user.email, role: user.role.name },
    });

    res.status(201).json({
      success: true,
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        roleId: user.roleId,
        roleName: user.role.name,
        status: user.status,
      },
    });
  })
);

router.patch(
  '/users/:id',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const data = userUpdateSchema.parse(req.body);

    if (userId === req.authUser?.id && data.status && data.status !== 'ACTIVE') {
      throw new AppError('You cannot deactivate your own active administrator account.', 400);
    }

    const updatePayload: Record<string, unknown> = {};
    if (data.name !== undefined) updatePayload.name = data.name;
    if (data.phone !== undefined) updatePayload.phone = data.phone;
    if (data.roleId !== undefined) updatePayload.roleId = data.roleId;
    if (data.status !== undefined) updatePayload.status = data.status;
    if (data.password) {
      updatePayload.passwordHash = await bcrypt.hash(data.password, 12);
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: updatePayload,
      include: { role: true },
    });

    await recordAuditLog({
      req,
      action: 'USER_UPDATED',
      entity: 'User',
      entityId: updated.id,
      details: { status: updated.status, role: updated.role.name },
    });

    res.json({
      success: true,
      data: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        roleId: updated.roleId,
        roleName: updated.role.name,
        status: updated.status,
      },
    });
  })
);

router.get(
  '/roles',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (_req, res) => {
    const roles = await prisma.role.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { createdAt: 'asc' },
    });
    res.json({
      success: true,
      allPermissions: ALL_PERMISSIONS,
      data: roles,
    });
  })
);

router.post(
  '/roles',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const data = roleSchema.parse(req.body);
    const role = await prisma.role.create({
      data: {
        name: data.name,
        description: data.description ?? null,
        permissions: data.permissions,
      },
    });
    await recordAuditLog({
      req,
      action: 'ROLE_CREATED',
      entity: 'Role',
      entityId: role.id,
      details: { name: role.name },
    });
    res.status(201).json({ success: true, data: role });
  })
);

router.patch(
  '/roles/:id',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const data = roleSchema.partial().parse(req.body);
    const existing = await prisma.role.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Role not found.', 404);
    if (existing.name === 'Super Admin' && data.permissions) {
      data.permissions = ALL_PERMISSIONS;
    }

    const updated = await prisma.role.update({
      where: { id: req.params.id },
      data,
    });
    await recordAuditLog({
      req,
      action: 'ROLE_UPDATED',
      entity: 'Role',
      entityId: updated.id,
    });
    res.json({ success: true, data: updated });
  })
);

export default router;
