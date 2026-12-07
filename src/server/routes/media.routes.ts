import { Router } from 'express';
import multer from 'multer';
import { prisma } from '../config/db';
import { env } from '../config/env';
import { PERMISSIONS } from '../../shared/constants/index';
import { requirePermission } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/error';
import { storageService } from '../services/storage.service';
import { recordAuditLog } from '../utils/audit';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(env.STORAGE_MAX_FILE_SIZE_MB, 50) * 1024 * 1024,
  },
});

router.get(
  '/',
  requirePermission(PERMISSIONS.MEDIA_MANAGE),
  asyncHandler(async (req, res) => {
    const folder = typeof req.query.folder === 'string' ? req.query.folder : undefined;
    const items = await prisma.media.findMany({
      where: folder ? { folder } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({ success: true, data: items });
  })
);

router.post(
  '/upload',
  requirePermission(PERMISSIONS.MEDIA_MANAGE),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError('No file provided in upload request.', 400);
    }

    const media = await storageService.uploadMedia({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      altText: typeof req.body.altText === 'string' ? req.body.altText : undefined,
      folder: typeof req.body.folder === 'string' ? req.body.folder : 'hotels',
      uploadedBy: req.authUser?.id,
    });

    await recordAuditLog({
      req,
      action: 'MEDIA_UPLOADED',
      entity: 'Media',
      entityId: media.id,
      details: { fileUrl: media.fileUrl, mimeType: media.mimeType, size: media.size },
    });

    res.status(201).json({ success: true, data: media });
  })
);

router.patch(
  '/:id',
  requirePermission(PERMISSIONS.MEDIA_MANAGE),
  asyncHandler(async (req, res) => {
    const altText = typeof req.body.altText === 'string' ? req.body.altText.trim() : '';
    const folder = typeof req.body.folder === 'string' ? req.body.folder.trim() : undefined;

    const updated = await prisma.media.update({
      where: { id: req.params.id },
      data: {
        altText,
        ...(folder ? { folder } : {}),
      },
    });
    res.json({ success: true, data: updated });
  })
);

router.delete(
  '/:id',
  requirePermission(PERMISSIONS.MEDIA_MANAGE),
  asyncHandler(async (req, res) => {
    const result = await storageService.deleteMediaSafely(req.params.id);
    await recordAuditLog({
      req,
      action: 'MEDIA_DELETED',
      entity: 'Media',
      entityId: req.params.id,
    });
    res.json({ success: true, ...result });
  })
);

export default router;
