import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma, serializeDecimals } from '../config/db';
import { PERMISSIONS } from '../../shared/constants/index';
import {
  blogPostSchema,
  offerSchema,
  experienceSchema,
  contactSettingsSchema,
  reviewSchema,
  redirectSchema,
} from '../../shared/validation/index';
import { requirePermission, resolveAuthUser } from '../middleware/auth';
import { AppError, asyncHandler } from '../middleware/error';
import { recordAuditLog } from '../utils/audit';
import { settingsService } from '../services/settings.service';

const router = Router();

/**
 * Automatically promotes SCHEDULED blog posts whose publishAt time has arrived.
 */
export async function promoteDueScheduledBlogs() {
  await prisma.blogPost.updateMany({
    where: {
      status: 'SCHEDULED',
      publishAt: { lte: new Date() },
    },
    data: { status: 'PUBLISHED' },
  });
}

// ============================================================================
// PUBLIC BOOTSTRAP / SITE SETTINGS / PAGES / CONTACTS / BLOGS / OFFERS
// ============================================================================

router.get(
  '/site-bootstrap',
  asyncHandler(async (req, res) => {
    const wantDraft = req.query.draft === 'true';
    let canPreviewDraft = false;
    if (wantDraft) {
      const user = await resolveAuthUser(req);
      if (user && user.permissions.includes(PERMISSIONS.CMS_MANAGE)) {
        canPreviewDraft = true;
      }
    }

    const [contact, navSetting, analyticsSetting, homePage, hotels, destinations, bookingForm, whatsapp, reviews, notify] =
      await Promise.all([
        prisma.contactSetting.findFirst(),
        prisma.websiteSetting.findUnique({ where: { settingKey: 'navigation' } }),
        prisma.websiteSetting.findUnique({ where: { settingKey: 'analytics_marketing' } }),
        prisma.cmsPage.findUnique({ where: { slug: 'home' } }),
        prisma.hotel.findMany({
          where: { status: { in: ['PUBLISHED', 'COMING_SOON'] } },
          select: {
            id: true,
            name: true,
            slug: true,
            city: true,
            state: true,
            category: true,
            status: true,
            sortOrder: true,
            destination: { select: { id: true, name: true, slug: true, state: true } },
            images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { imageUrl: true, altText: true } },
          },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        }),
        prisma.destination.findMany({
          where: { status: 'PUBLISHED' },
          select: { id: true, name: true, slug: true, state: true, shortDescription: true, heroImage: true },
          orderBy: [{ featured: 'desc' }, { name: 'asc' }],
        }),
        settingsService.getBookingFormConfig(),
        settingsService.getWhatsAppConfig(),
        settingsService.getReviewsConfig(),
        settingsService.getNotifyConfig(),
      ]);

    const navVal =
      canPreviewDraft && navSetting?.draftValue
        ? navSetting.draftValue
        : navSetting?.settingValue;

    const homeVal =
      canPreviewDraft && homePage?.draftContent
        ? homePage.draftContent
        : homePage?.content;

    res.json({
      success: true,
      data: {
        contact,
        navigation: navVal,
        analytics: analyticsSetting?.settingValue || {},
        homeCms: homeVal,
        hotels: hotels.map((h) => ({
          ...h,
          heroImage: h.images?.[0]?.imageUrl || '/images/hotel-tree-valley.jpg',
        })),
        destinations,
        bookingConfig: {
          bookingForm,
          whatsapp: {
            afterSubmit: whatsapp.afterSubmit,
            desktopMode: whatsapp.desktopMode,
            enabled: notify.whatsappRedirectEnabled,
            hasNumber: Boolean(whatsapp.defaultNumber),
          },
          reviews,
        },
      },
    });
  })
);

router.get(
  '/pages/:slug',
  asyncHandler(async (req, res) => {
    const wantDraft = req.query.draft === 'true';
    let canPreviewDraft = false;
    if (wantDraft) {
      const user = await resolveAuthUser(req);
      if (user && user.permissions.includes(PERMISSIONS.CMS_MANAGE)) {
        canPreviewDraft = true;
      }
    }

    const page = await prisma.cmsPage.findUnique({ where: { slug: req.params.slug } });
    if (!page || (page.status !== 'PUBLISHED' && !canPreviewDraft)) {
      throw new AppError('Page not found.', 404);
    }

    res.json({
      success: true,
      data: {
        ...page,
        content: canPreviewDraft && page.draftContent ? page.draftContent : page.content,
      },
    });
  })
);

router.get(
  '/contact-settings',
  asyncHandler(async (_req, res) => {
    const corporate = await prisma.contactSetting.findFirst();
    const properties = await prisma.hotel.findMany({
      where: { status: 'PUBLISHED' },
      select: {
        id: true,
        name: true,
        slug: true,
        address: true,
        city: true,
        state: true,
        postalCode: true,
        phone: true,
        receptionPhone: true,
        whatsapp: true,
        email: true,
        reservationEmail: true,
        latitude: true,
        longitude: true,
        destination: { select: { name: true } },
      },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ success: true, data: { corporate, properties: properties.map((p) => ({ ...p, latitude: p.latitude ? Number(p.latitude) : null, longitude: p.longitude ? Number(p.longitude) : null })) } });
  })
);

router.get(
  '/blogs',
  asyncHandler(async (req, res) => {
    await promoteDueScheduledBlogs();

    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 9));

    const where: Prisma.BlogPostWhereInput = { status: 'PUBLISHED' };
    if (category && category.toLowerCase() !== 'all') {
      where.OR = [
        { category: { slug: category } },
        { category: { name: category } },
      ];
    }

    const [categories, featuredPost, total, posts] = await Promise.all([
      // Only categories with at least one published post become tabs on the public listing.
      prisma.blogCategory.findMany({ where: { posts: { some: { status: 'PUBLISHED' } } }, orderBy: { sortOrder: 'asc' } }),
      prisma.blogPost.findFirst({
        where: { status: 'PUBLISHED', featured: true },
        include: { category: true },
        orderBy: { publishAt: 'desc' },
      }),
      prisma.blogPost.count({ where }),
      prisma.blogPost.findMany({
        where,
        include: { category: true, destination: { select: { name: true, slug: true } } },
        orderBy: [{ publishAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      categories,
      featuredPost,
      data: posts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  })
);

router.get(
  '/blogs/:slug',
  asyncHandler(async (req, res) => {
    await promoteDueScheduledBlogs();
    const wantPreview = req.query.preview === 'true';
    let allowPreview = false;
    if (wantPreview) {
      const user = await resolveAuthUser(req);
      if (user && user.permissions.includes(PERMISSIONS.BLOGS_MANAGE)) {
        allowPreview = true;
      }
    }

    const post = await prisma.blogPost.findUnique({
      where: { slug: req.params.slug },
      include: {
        category: true,
        destination: { select: { id: true, name: true, slug: true } },
      },
    });

    if (!post || (post.status !== 'PUBLISHED' && !allowPreview)) {
      throw new AppError('Article not found.', 404);
    }

    if (post.status === 'PUBLISHED' && !allowPreview) {
      await prisma.blogPost.update({
        where: { id: post.id },
        data: { viewCount: { increment: 1 } },
      });
    }

    const relatedPosts = await prisma.blogPost.findMany({
      where: {
        status: 'PUBLISHED',
        id: { not: post.id },
        ...(post.categoryId ? { categoryId: post.categoryId } : {}),
      },
      include: { category: true },
      orderBy: { publishAt: 'desc' },
      take: 3,
    });

    res.json({
      success: true,
      isPreview: post.status !== 'PUBLISHED',
      data: { ...post, relatedPosts },
    });
  })
);

router.get(
  '/offers',
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const offers = await prisma.offer.findMany({
      where: {
        status: 'PUBLISHED',
        endDate: { gte: now },
      },
      orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: serializeDecimals(offers) });
  })
);

router.get(
  '/experiences',
  asyncHandler(async (_req, res) => {
    const experiences = await prisma.experience.findMany({
      where: { status: 'PUBLISHED' },
      include: {
        hotel: { select: { id: true, name: true, slug: true, city: true, state: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: experiences });
  })
);

router.get(
  '/reviews',
  asyncHandler(async (req, res) => {
    const featuredOnly = req.query.featured === 'true';
    const reviews = await prisma.review.findMany({
      where: {
        verified: true,
        status: 'PUBLISHED',
        ...(featuredOnly ? { featuredOnHome: true } : {}),
      },
      include: {
        hotel: { select: { id: true, name: true, slug: true, city: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 12,
    });
    res.json({ success: true, data: reviews });
  })
);

// ============================================================================
// ADMIN BLOG, OFFERS, EXPERIENCES, CMS, CONTACTS, REVIEWS & SEO ROUTES
// ============================================================================

router.get(
  '/admin/blogs',
  requirePermission(PERMISSIONS.BLOGS_MANAGE),
  asyncHandler(async (_req, res) => {
    await promoteDueScheduledBlogs();
    const [posts, categories] = await Promise.all([
      prisma.blogPost.findMany({
        include: { category: true, destination: { select: { id: true, name: true } } },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.blogCategory.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    res.json({ success: true, data: posts, categories });
  })
);

router.post(
  '/admin/blog-categories',
  requirePermission(PERMISSIONS.BLOGS_MANAGE),
  asyncHandler(async (req, res) => {
    const name = String(req.body.name || '').trim();
    const slug = String(req.body.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).replace(/^-|-$/g, '');
    if (!name || !slug) throw new AppError('Category name and slug are required.', 400);
    const cat = await prisma.blogCategory.create({ data: { name, slug } });
    res.status(201).json({ success: true, data: cat });
  })
);

router.post(
  '/admin/blogs',
  requirePermission(PERMISSIONS.BLOGS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = blogPostSchema.parse(req.body);
    if (
      (parsed.status === 'PUBLISHED' || parsed.status === 'SCHEDULED') &&
      !req.authUser?.permissions.includes(PERMISSIONS.BLOGS_PUBLISH)
    ) {
      throw new AppError('Insufficient permission to publish blog posts.', 403);
    }

    const publishAtDate = parsed.publishAt
      ? new Date(parsed.publishAt)
      : parsed.status === 'PUBLISHED'
      ? new Date()
      : null;

    const created = await prisma.blogPost.create({
      data: {
        ...parsed,
        categoryId: parsed.categoryId || null,
        destinationId: parsed.destinationId || null,
        authorId: req.authUser?.id ?? null,
        publishAt: publishAtDate,
      },
      include: { category: true },
    });

    await recordAuditLog({
      req,
      action: 'BLOG_CREATED',
      entity: 'BlogPost',
      entityId: created.id,
      details: { title: created.title, slug: created.slug, status: created.status },
    });

    res.status(201).json({ success: true, data: created });
  })
);

router.put(
  '/admin/blogs/:id',
  requirePermission(PERMISSIONS.BLOGS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = blogPostSchema.parse(req.body);
    if (
      (parsed.status === 'PUBLISHED' || parsed.status === 'SCHEDULED') &&
      !req.authUser?.permissions.includes(PERMISSIONS.BLOGS_PUBLISH)
    ) {
      throw new AppError('Insufficient permission to publish blog posts.', 403);
    }

    const publishAtDate = parsed.publishAt
      ? new Date(parsed.publishAt)
      : parsed.status === 'PUBLISHED'
      ? new Date()
      : null;

    const updated = await prisma.blogPost.update({
      where: { id: req.params.id },
      data: {
        ...parsed,
        categoryId: parsed.categoryId || null,
        destinationId: parsed.destinationId || null,
        publishAt: publishAtDate,
      },
      include: { category: true },
    });

    await recordAuditLog({
      req,
      action: 'BLOG_UPDATED',
      entity: 'BlogPost',
      entityId: updated.id,
      details: { title: updated.title, status: updated.status },
    });

    res.json({ success: true, data: updated });
  })
);

router.delete(
  '/admin/blogs/:id',
  requirePermission(PERMISSIONS.BLOGS_MANAGE),
  asyncHandler(async (req, res) => {
    const existing = await prisma.blogPost.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError('Blog post not found.', 404);
    if (existing.status === 'PUBLISHED') {
      throw new AppError('Published articles should be unpublished or archived before deleting.', 400);
    }
    await prisma.blogPost.delete({ where: { id: req.params.id } });
    await recordAuditLog({
      req,
      action: 'BLOG_DRAFT_DELETED',
      entity: 'BlogPost',
      entityId: req.params.id,
      details: { title: existing.title },
    });
    res.json({ success: true });
  })
);

// Offers Admin
router.get(
  '/admin/offers',
  requirePermission(PERMISSIONS.OFFERS_MANAGE),
  asyncHandler(async (_req, res) => {
    const list = await prisma.offer.findMany({ orderBy: { updatedAt: 'desc' } });
    res.json({ success: true, data: serializeDecimals(list) });
  })
);

router.post(
  '/admin/offers',
  requirePermission(PERMISSIONS.OFFERS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = offerSchema.parse(req.body);
    const created = await prisma.offer.create({
      data: {
        ...parsed,
        promoCode: parsed.promoCode || null,
        discountValue: new Prisma.Decimal(parsed.discountValue.toFixed(2)),
        minAmount: parsed.minAmount ? new Prisma.Decimal(parsed.minAmount.toFixed(2)) : null,
        startDate: new Date(parsed.startDate),
        endDate: new Date(parsed.endDate),
      },
    });
    await recordAuditLog({
      req,
      action: 'OFFER_CREATED',
      entity: 'Offer',
      entityId: created.id,
      details: { title: created.title, promoCode: created.promoCode },
    });
    res.status(201).json({ success: true, data: serializeDecimals(created) });
  })
);

router.put(
  '/admin/offers/:id',
  requirePermission(PERMISSIONS.OFFERS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = offerSchema.parse(req.body);
    const updated = await prisma.offer.update({
      where: { id: req.params.id },
      data: {
        ...parsed,
        promoCode: parsed.promoCode || null,
        discountValue: new Prisma.Decimal(parsed.discountValue.toFixed(2)),
        minAmount: parsed.minAmount ? new Prisma.Decimal(parsed.minAmount.toFixed(2)) : null,
        startDate: new Date(parsed.startDate),
        endDate: new Date(parsed.endDate),
      },
    });
    await recordAuditLog({
      req,
      action: 'OFFER_UPDATED',
      entity: 'Offer',
      entityId: updated.id,
    });
    res.json({ success: true, data: serializeDecimals(updated) });
  })
);

// Experiences Admin
router.get(
  '/admin/experiences',
  requirePermission(PERMISSIONS.OFFERS_MANAGE),
  asyncHandler(async (_req, res) => {
    const list = await prisma.experience.findMany({
      include: { hotel: { select: { id: true, name: true } } },
      orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
    });
    res.json({ success: true, data: list });
  })
);

router.post(
  '/admin/experiences',
  requirePermission(PERMISSIONS.OFFERS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = experienceSchema.parse(req.body);
    const created = await prisma.experience.create({
      data: { ...parsed, hotelId: parsed.hotelId || null },
    });
    await recordAuditLog({
      req,
      action: 'EXPERIENCE_CREATED',
      entity: 'Experience',
      entityId: created.id,
    });
    res.status(201).json({ success: true, data: created });
  })
);

router.put(
  '/admin/experiences/:id',
  requirePermission(PERMISSIONS.OFFERS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = experienceSchema.parse(req.body);
    const updated = await prisma.experience.update({
      where: { id: req.params.id },
      data: { ...parsed, hotelId: parsed.hotelId || null },
    });
    await recordAuditLog({
      req,
      action: 'EXPERIENCE_UPDATED',
      entity: 'Experience',
      entityId: updated.id,
    });
    res.json({ success: true, data: updated });
  })
);

// CMS Pages & Website Settings (Supports Draft & Publish!)
router.get(
  '/admin/cms-pages',
  requirePermission(PERMISSIONS.CMS_MANAGE),
  asyncHandler(async (_req, res) => {
    const [pages, settings] = await Promise.all([
      prisma.cmsPage.findMany({ orderBy: { slug: 'asc' } }),
      prisma.websiteSetting.findMany({
        where: { settingKey: { notIn: ['smtp.passwordEnc', 'smtp.password'] } },
        orderBy: { settingKey: 'asc' },
      }),
    ]);
    res.json({ success: true, pages, settings });
  })
);

router.put(
  '/admin/cms-pages/:slug',
  requirePermission(PERMISSIONS.CMS_MANAGE),
  asyncHandler(async (req, res) => {
    const { title, content, seoTitle, seoDescription, canonicalUrl, action } = req.body;
    const isDraftSave = action === 'save_draft';

    const existing = await prisma.cmsPage.findUnique({ where: { slug: req.params.slug } });
    const updated = await prisma.cmsPage.upsert({
      where: { slug: req.params.slug },
      update: isDraftSave
        ? {
            title: title || existing?.title || req.params.slug,
            draftContent: content,
            seoTitle: seoTitle ?? existing?.seoTitle,
            seoDescription: seoDescription ?? existing?.seoDescription,
            canonicalUrl: canonicalUrl ?? existing?.canonicalUrl,
          }
        : {
            title: title || existing?.title || req.params.slug,
            content,
            draftContent: Prisma.DbNull,
            seoTitle: seoTitle ?? null,
            seoDescription: seoDescription ?? null,
            canonicalUrl: canonicalUrl ?? null,
            status: 'PUBLISHED',
            publishedAt: new Date(),
          },
      create: {
        slug: req.params.slug,
        title: title || req.params.slug,
        content: content || {},
        seoTitle: seoTitle ?? null,
        seoDescription: seoDescription ?? null,
        canonicalUrl: canonicalUrl ?? null,
        status: isDraftSave ? 'DRAFT' : 'PUBLISHED',
        publishedAt: isDraftSave ? null : new Date(),
      },
    });

    await recordAuditLog({
      req,
      action: isDraftSave ? 'CMS_PAGE_DRAFT_SAVED' : 'CMS_PAGE_PUBLISHED',
      entity: 'CmsPage',
      entityId: updated.id,
      details: { slug: updated.slug },
    });

    res.json({ success: true, data: updated });
  })
);

router.put(
  '/admin/settings/:key',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  asyncHandler(async (req, res) => {
    const settingKey = req.params.key;
    if (settingKey === 'smtp.passwordEnc' || settingKey === 'smtp.password') {
      throw new AppError('Use /admin/settings/smtp to update encrypted SMTP credentials.', 400);
    }
    const { settingValue, settingGroup } = req.body;

    const updated = await prisma.websiteSetting.upsert({
      where: { settingKey },
      update: {
        settingValue: settingValue ?? {},
        settingGroup: settingGroup || 'GENERAL',
        updatedBy: req.authUser?.email ?? null,
      },
      create: {
        settingKey,
        settingGroup: settingGroup || 'GENERAL',
        settingValue: settingValue ?? {},
        updatedBy: req.authUser?.email ?? null,
      },
    });

    await recordAuditLog({
      req,
      action: 'SETTING_UPDATED',
      entity: 'WebsiteSetting',
      entityId: settingKey,
    });

    res.json({ success: true, data: updated });
  })
);

// Corporate Contact Details Admin (Section 18)
router.put(
  '/admin/contact-settings',
  requirePermission(PERMISSIONS.CONTACTS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = contactSettingsSchema.parse(req.body);
    const existing = await prisma.contactSetting.findFirst();

    const updated = existing
      ? await prisma.contactSetting.update({
          where: { id: existing.id },
          data: parsed,
        })
      : await prisma.contactSetting.create({ data: parsed });

    await recordAuditLog({
      req,
      action: 'CORPORATE_CONTACT_UPDATED',
      entity: 'ContactSetting',
      entityId: updated.id,
      details: { corporatePhone: updated.corporatePhone, email: updated.email },
    });

    res.json({ success: true, data: updated });
  })
);

// Reviews Moderation Admin
router.get(
  '/admin/reviews',
  requirePermission(PERMISSIONS.REVIEWS_MANAGE),
  asyncHandler(async (_req, res) => {
    const reviews = await prisma.review.findMany({
      include: { hotel: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: reviews });
  })
);

router.post(
  '/admin/reviews',
  requirePermission(PERMISSIONS.REVIEWS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = reviewSchema.parse(req.body);
    const created = await prisma.review.create({
      data: { ...parsed, hotelId: parsed.hotelId || null },
    });
    await recordAuditLog({
      req,
      action: 'REVIEW_CREATED',
      entity: 'Review',
      entityId: created.id,
    });
    res.status(201).json({ success: true, data: created });
  })
);

router.patch(
  '/admin/reviews/:id',
  requirePermission(PERMISSIONS.REVIEWS_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = reviewSchema.partial().parse(req.body);
    const updated = await prisma.review.update({
      where: { id: req.params.id },
      data: parsed,
    });
    await recordAuditLog({
      req,
      action: 'REVIEW_MODERATED',
      entity: 'Review',
      entityId: updated.id,
      details: { status: updated.status, verified: updated.verified },
    });
    res.json({ success: true, data: updated });
  })
);

// SEO Redirects & Notification Templates Admin
router.get(
  '/admin/seo/redirects',
  requirePermission(PERMISSIONS.SEO_MANAGE),
  asyncHandler(async (_req, res) => {
    const redirects = await prisma.seoRedirect.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ success: true, data: redirects });
  })
);

router.post(
  '/admin/seo/redirects',
  requirePermission(PERMISSIONS.SEO_MANAGE),
  asyncHandler(async (req, res) => {
    const parsed = redirectSchema.parse(req.body);
    if (parsed.fromPath === parsed.toPath) {
      throw new AppError('Redirect source and destination paths must differ.', 400);
    }
    const created = await prisma.seoRedirect.create({ data: parsed });
    await recordAuditLog({
      req,
      action: 'SEO_REDIRECT_CREATED',
      entity: 'SeoRedirect',
      entityId: created.id,
      details: parsed,
    });
    res.status(201).json({ success: true, data: created });
  })
);

router.delete(
  '/admin/seo/redirects/:id',
  requirePermission(PERMISSIONS.SEO_MANAGE),
  asyncHandler(async (req, res) => {
    await prisma.seoRedirect.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  })
);

router.get(
  '/admin/notification-templates',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  asyncHandler(async (_req, res) => {
    const [templates, recentNotifications] = await Promise.all([
      prisma.notificationTemplate.findMany({ orderBy: { eventKey: 'asc' } }),
      prisma.notification.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
    ]);
    res.json({ success: true, templates, recentNotifications });
  })
);

router.put(
  '/admin/notification-templates/:id',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  asyncHandler(async (req, res) => {
    const { subject, bodyHtml, enabled } = req.body;
    const updated = await prisma.notificationTemplate.update({
      where: { id: req.params.id },
      data: {
        subject: String(subject || '').trim(),
        bodyHtml: String(bodyHtml || ''),
        enabled: Boolean(enabled),
      },
    });
    res.json({ success: true, data: updated });
  })
);

export default router;
