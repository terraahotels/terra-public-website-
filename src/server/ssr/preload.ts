import { prisma, serializeDecimals } from '../config/db';
import { enrichHotelCardMetrics } from '../routes/hotels.routes';
import { promoteDueScheduledBlogs } from '../routes/cms.routes';
import { absoluteUrl, type SeoHeadPayload } from '../services/seo.service';
import { settingsService } from '../services/settings.service';
import type { AuthUserContext } from '../middleware/auth';
import { PERMISSIONS } from '../../shared/constants/index';

export interface SsrPreloadResult {
  statusCode: number;
  seo: SeoHeadPayload;
  initialData: Record<string, any>;
}

export async function preloadPublicRouteData(
  urlPath: string,
  query: Record<string, any>,
  authUser?: AuthUserContext | null
): Promise<SsrPreloadResult> {
  await promoteDueScheduledBlogs();

  const [
    contact,
    navSetting,
    seoDefaultsSetting,
    analyticsSetting,
    homePage,
    allPortfolioHotels,
    allDestinations,
    bookingFormCfg,
    whatsappCfg,
    reviewsCfg,
    notifyCfg,
  ] = await Promise.all([
    prisma.contactSetting.findFirst(),
    prisma.websiteSetting.findUnique({ where: { settingKey: 'navigation' } }),
    prisma.websiteSetting.findUnique({ where: { settingKey: 'seo_defaults' } }),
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
      include: { _count: { select: { hotels: { where: { status: 'PUBLISHED' } } } } },
      orderBy: [{ featured: 'desc' }, { name: 'asc' }],
    }),
    settingsService.getBookingFormConfig(),
    settingsService.getWhatsAppConfig(),
    settingsService.getReviewsConfig(),
    settingsService.getNotifyConfig(),
  ]);

  const seoDefaults = (seoDefaultsSetting?.settingValue as any) || {};
  const defaultTitle =
    seoDefaults.defaultTitle ||
    'Terraa Hotels — Himalayan Stays Across Manali, Tirthan Valley, Kasol, Dharamshala & Dalhousie';
  const defaultDesc =
    seoDefaults.defaultDescription ||
    'Explore eight welcoming mountain hotels, riverside stays, and pine-forest camps across five destinations in Himachal Pradesh with Terraa Hotels.';
  const defaultOg = seoDefaults.defaultOgImage || '/images/mood-hero-manali-peaks.jpg';

  const orgSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: contact?.companyName || 'Terraa Hotels',
    url: absoluteUrl('/'),
    logo: absoluteUrl('/images/logo-mark.png'),
    ...(contact?.corporatePhone ? { telephone: contact.corporatePhone } : {}),
    ...(contact?.email ? { email: contact.email } : {}),
  };

  const baseInitialData: Record<string, any> = {
    routePath: urlPath,
    bootstrap: serializeDecimals({
      contact,
      navigation: navSetting?.settingValue || {},
      analytics: analyticsSetting?.settingValue || {},
      homeCms: homePage?.content || {},
      hotels: allPortfolioHotels.map((h) => ({
        ...h,
        heroImage: h.images?.[0]?.imageUrl || '/images/hotel-tree-valley.jpg',
      })),
      destinations: allDestinations.map((d) => ({
        ...d,
        hotelCount: d._count.hotels,
      })),
      bookingConfig: {
        hotels: allPortfolioHotels.map((h) => ({
          ...h,
          heroImage: h.images?.[0]?.imageUrl || '/images/hotel-tree-valley.jpg',
        })),
        bookingForm: bookingFormCfg,
        whatsapp: {
          afterSubmit: whatsappCfg.afterSubmit,
          desktopMode: whatsappCfg.desktopMode,
          enabled: notifyCfg.whatsappRedirectEnabled,
          configured: Boolean(whatsappCfg.defaultNumber),
          hasNumber: Boolean(whatsappCfg.defaultNumber),
        },
        reviews: reviewsCfg,
      },
    }),
  };

  let statusCode = 200;
  let seo: SeoHeadPayload = {
    title: defaultTitle,
    description: defaultDesc,
    canonicalUrl: absoluteUrl(urlPath),
    ogImage: defaultOg,
    ogType: 'website',
    jsonLd: [orgSchema],
  };

  // 1. Homepage (/)
  if (urlPath === '/' || urlPath === '') {
    const canDraft =
      query.draft === 'true' && Boolean(authUser?.permissions.includes(PERMISSIONS.CMS_MANAGE));
    const activeHomeCms =
      canDraft && homePage?.draftContent ? homePage.draftContent : homePage?.content;
    baseInitialData.bootstrap.homeCms = activeHomeCms;

    const [hotelsRaw, comingSoonRaw, offers, experiences, reviews, videoReviews, blogs] =
      await Promise.all([
        prisma.hotel.findMany({
          where: { status: 'PUBLISHED' },
          include: {
            destination: { select: { id: true, name: true, slug: true, state: true } },
            images: { orderBy: { sortOrder: 'asc' }, take: 3 },
            rooms: { where: { status: 'ACTIVE' }, select: { id: true, baseRate: true } },
          },
          orderBy: [{ sortOrder: 'asc' }, { featured: 'desc' }, { createdAt: 'asc' }],
        }),
        prisma.hotel.findMany({
          where: { status: 'COMING_SOON' },
          include: {
            destination: { select: { id: true, name: true, slug: true } },
            images: { orderBy: { sortOrder: 'asc' }, take: 1 },
          },
          orderBy: { sortOrder: 'asc' },
        }),
        prisma.offer.findMany({
          where: { status: 'PUBLISHED', endDate: { gte: new Date() } },
          orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }],
          take: 4,
        }),
        prisma.experience.findMany({
          where: { status: 'PUBLISHED' },
          include: { hotel: { select: { id: true, name: true, slug: true, city: true } } },
          orderBy: { sortOrder: 'asc' },
          take: 6,
        }),
        prisma.review.findMany({
          where: { status: 'PUBLISHED' },
          include: {
            hotel: {
              select: {
                id: true,
                name: true,
                slug: true,
                city: true,
                destination: { select: { name: true, slug: true } },
              },
            },
          },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
          take: 12,
        }),
        prisma.videoReview.findMany({
          where: { status: 'PUBLISHED', consentConfirmed: true },
          include: {
            hotel: {
              select: {
                id: true,
                name: true,
                slug: true,
                city: true,
                destination: { select: { name: true, slug: true } },
              },
            },
          },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
          take: 16,
        }),
        prisma.blogPost.findMany({
          where: { status: 'PUBLISHED' },
          include: { category: true, destination: { select: { name: true, slug: true } } },
          orderBy: [{ featured: 'desc' }, { publishAt: 'desc' }],
          take: 3,
        }),
      ]);

    const enrichedHotels = await enrichHotelCardMetrics(hotelsRaw);
    baseInitialData.homeData = serializeDecimals({
      hotels: enrichedHotels,
      comingSoonHotels: comingSoonRaw,
      destinations: allDestinations.map((d) => ({ ...d, hotelCount: d._count.hotels })),
      offers,
      experiences,
      reviews,
      videoReviews,
      blogs,
    });

    seo = {
      title: homePage?.seoTitle || defaultTitle,
      description: homePage?.seoDescription || defaultDesc,
      canonicalUrl: homePage?.canonicalUrl || absoluteUrl('/'),
      ogImage: defaultOg,
      ogType: 'website',
      noIndex: canDraft,
      jsonLd: [orgSchema],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  // 2. Hotel Listing (/hotels)
  if (urlPath === '/hotels') {
    const [hotelsRaw, comingSoonRaw] = await Promise.all([
      prisma.hotel.findMany({
        where: { status: 'PUBLISHED' },
        include: {
          destination: { select: { id: true, name: true, slug: true, state: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 3 },
          rooms: { where: { status: 'ACTIVE' }, select: { id: true, baseRate: true } },
        },
        orderBy: [{ sortOrder: 'asc' }, { featured: 'desc' }, { createdAt: 'asc' }],
      }),
      prisma.hotel.findMany({
        where: { status: 'COMING_SOON' },
        include: {
          destination: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);
    const enriched = await enrichHotelCardMetrics(hotelsRaw);

    const categories = Array.from(new Set(enriched.map((h: any) => h.category).filter(Boolean)));
    const amenities = Array.from(
      new Set(enriched.flatMap((h: any) => (Array.isArray(h.amenities) ? h.amenities : [])))
    ).slice(0, 16);

    baseInitialData.hotelsListing = serializeDecimals({
      data: enriched,
      comingSoonHotels: comingSoonRaw,
      pagination: { page: 1, limit: 24, total: enriched.length, totalPages: 1 },
      facets: {
        categories,
        amenities,
        destinations: allDestinations.map((d) => ({
          slug: d.slug,
          name: d.name,
          count: d._count.hotels,
        })),
        totalStays: enriched.length,
      },
    });

    seo = {
      title: 'Our Hotels Across Himachal Pradesh | Terraa Hotels',
      description:
        'Explore all eight Terraa Hotels across Manali, Tirthan Valley, Kasol, Dharamshala, and Dalhousie. Request your stay directly with our reservations team.',
      canonicalUrl: absoluteUrl('/hotels'),
      ogImage: defaultOg,
      ogType: 'website',
      jsonLd: [
        orgSchema,
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: absoluteUrl('/') },
            { '@type': 'ListItem', position: 2, name: 'Hotels', item: absoluteUrl('/hotels') },
          ],
        },
      ],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  // 3. Individual Hotel Detail (/hotels/:slug)
  const hotelMatch = urlPath.match(/^\/hotels\/([^/]+)$/);
  if (hotelMatch) {
    const slug = decodeURIComponent(hotelMatch[1]);
    const allowPreview =
      query.preview === 'true' &&
      Boolean(
        authUser &&
          (authUser.permissions.includes(PERMISSIONS.HOTELS_VIEW) ||
            authUser.permissions.includes(PERMISSIONS.HOTELS_MANAGE))
      );

    const hotel = await prisma.hotel.findUnique({
      where: { slug },
      include: {
        destination: true,
        images: { orderBy: { sortOrder: 'asc' } },
        rooms: {
          where: { status: 'ACTIVE' },
          include: { images: { orderBy: { sortOrder: 'asc' } } },
          orderBy: { sortOrder: 'asc' },
        },
        reviews: {
          where: { status: 'PUBLISHED' },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
          take: 12,
        },
        experiences: {
          where: { status: 'PUBLISHED' },
          orderBy: { sortOrder: 'asc' },
        },
        downloads: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: { id: true, title: true, description: true, fileUrl: true, fileSize: true },
        },
      },
    });

    if (!hotel || (hotel.status !== 'PUBLISHED' && !allowPreview)) {
      return {
        statusCode: 404,
        seo: { ...seo, title: 'Property Not Found | Terraa Hotels', noIndex: true },
        initialData: { ...baseInitialData, notFound: true },
      };
    }

    const now = new Date();
    const [allOffers, allPublishedVideos, sameDestHotelsRaw, fallbackHotelsRaw] = await Promise.all([
      prisma.offer.findMany({
        where: { status: 'PUBLISHED', startDate: { lte: now }, endDate: { gte: now } },
      }),
      prisma.videoReview.findMany({
        where: { status: 'PUBLISHED', consentConfirmed: true },
        include: {
          hotel: {
            select: {
              id: true,
              name: true,
              slug: true,
              city: true,
              destination: { select: { name: true, slug: true } },
            },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
        take: 16,
      }),
      prisma.hotel.findMany({
        where: {
          status: 'PUBLISHED',
          id: { not: hotel.id },
          ...(hotel.destinationId ? { destinationId: hotel.destinationId } : {}),
        },
        include: {
          destination: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 2 },
          rooms: { where: { status: 'ACTIVE' }, select: { id: true, baseRate: true } },
        },
        orderBy: { sortOrder: 'asc' },
        take: 3,
      }),
      prisma.hotel.findMany({
        where: { status: 'PUBLISHED', id: { not: hotel.id } },
        include: {
          destination: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 2 },
          rooms: { where: { status: 'ACTIVE' }, select: { id: true, baseRate: true } },
        },
        orderBy: { sortOrder: 'asc' },
        take: 3,
      }),
    ]);

    const applicableOffers = allOffers.filter((o) => {
      const list = Array.isArray(o.applicableHotels) ? (o.applicableHotels as string[]) : [];
      return list.length === 0 || list.includes(hotel.id) || list.includes('ALL');
    });

    const hotelSpecificVideos = allPublishedVideos.filter((v) => v.hotelId === hotel.id);
    const effectiveVideoReviews =
      hotelSpecificVideos.length >= 3 ? hotelSpecificVideos : allPublishedVideos;

    const similarRaw = sameDestHotelsRaw.length > 0 ? sameDestHotelsRaw : fallbackHotelsRaw;
    const [enrichedSelf] = await enrichHotelCardMetrics([hotel]);
    const similarHotels = await enrichHotelCardMetrics(similarRaw);

    baseInitialData.hotelDetail = serializeDecimals({
      ...enrichedSelf,
      isPreview: hotel.status !== 'PUBLISHED',
      offers: applicableOffers,
      similarHotels,
      alsoInSameDestination: sameDestHotelsRaw.length > 0,
      videoReviews: effectiveVideoReviews,
    });

    const hotelSchemaJson: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Hotel',
      name: hotel.name,
      description: hotel.shortDescription,
      url: absoluteUrl(`/hotels/${hotel.slug}`),
      image: absoluteUrl(hotel.ogImage || enrichedSelf.heroImage),
      ...(hotel.phone ? { telephone: hotel.phone } : {}),
      email: hotel.email,
      checkinTime: hotel.checkInTime,
      checkoutTime: hotel.checkOutTime,
      address: {
        '@type': 'PostalAddress',
        streetAddress: hotel.address,
        addressLocality: hotel.city,
        addressRegion: hotel.state,
        postalCode: hotel.postalCode || '',
        addressCountry: hotel.country,
      },
    };

    if (enrichedSelf.verifiedRating && enrichedSelf.verifiedReviewCount > 0) {
      hotelSchemaJson.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: enrichedSelf.verifiedRating,
        reviewCount: enrichedSelf.verifiedReviewCount,
        bestRating: 5,
        worstRating: 1,
      };
    }

    seo = {
      title: hotel.seoTitle || `${hotel.name} — ${hotel.city}, ${hotel.state} | Terraa Hotels`,
      description: hotel.seoDescription || hotel.shortDescription,
      canonicalUrl: hotel.canonicalUrl || absoluteUrl(`/hotels/${hotel.slug}`),
      ogImage: hotel.ogImage || enrichedSelf.heroImage,
      ogType: 'website',
      noIndex: hotel.status !== 'PUBLISHED',
      jsonLd: [
        hotelSchemaJson,
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: absoluteUrl('/') },
            { '@type': 'ListItem', position: 2, name: 'Hotels', item: absoluteUrl('/hotels') },
            { '@type': 'ListItem', position: 3, name: hotel.name, item: absoluteUrl(`/hotels/${hotel.slug}`) },
          ],
        },
      ],
    };

    return { statusCode: 200, seo, initialData: baseInitialData };
  }

  // 4. Destinations Listing (/destinations) & Detail (/destinations/:slug)
  if (urlPath === '/destinations') {
    const destWithHotels = await prisma.destination.findMany({
      where: { status: 'PUBLISHED' },
      include: {
        hotels: {
          where: { status: 'PUBLISHED' },
          select: { id: true, name: true, slug: true, category: true, sortOrder: true },
          orderBy: { sortOrder: 'asc' },
        },
        _count: { select: { hotels: { where: { status: 'PUBLISHED' } } } },
      },
      orderBy: [{ featured: 'desc' }, { name: 'asc' }],
    });
    // Same order as the hotels list: a destination sits where its first hotel sits.
    const firstHotel = (d: (typeof destWithHotels)[number]) => (d.hotels.length ? Math.min(...d.hotels.map((h) => h.sortOrder)) : 9999);
    baseInitialData.destinationsListing = [...destWithHotels]
      .sort((a, b) => firstHotel(a) - firstHotel(b))
      .map((d) => ({
        ...d,
        hotelCount: d._count.hotels,
      }));
    seo = {
      title: 'Destinations in Himachal Pradesh | Terraa Hotels',
      description:
        'Explore Manali, Tirthan Valley, Kasol, Dharamshala, and Dalhousie with Terraa Hotels.',
      canonicalUrl: absoluteUrl('/destinations'),
      ogImage: defaultOg,
      ogType: 'website',
      jsonLd: [orgSchema],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  const destMatch = urlPath.match(/^\/destinations\/([^/]+)$/);
  if (destMatch) {
    const slug = decodeURIComponent(destMatch[1]);
    const dest = await prisma.destination.findUnique({
      where: { slug },
      include: {
        hotels: {
          where: { status: 'PUBLISHED' },
          include: {
            images: { orderBy: { sortOrder: 'asc' }, take: 2 },
            rooms: { where: { status: 'ACTIVE' }, select: { id: true, baseRate: true } },
          },
          orderBy: { sortOrder: 'asc' },
        },
        blogPosts: {
          where: { status: 'PUBLISHED' },
          include: { category: true },
          orderBy: { publishAt: 'desc' },
          take: 3,
        },
      },
    });

    if (!dest || dest.status !== 'PUBLISHED') {
      return {
        statusCode: 404,
        seo: { ...seo, title: 'Destination Not Found | Terraa Hotels', noIndex: true },
        initialData: { ...baseInitialData, notFound: true },
      };
    }

    const enrichedHotels = await enrichHotelCardMetrics(dest.hotels);
    const relatedDestinations = allDestinations.filter((d) => d.id !== dest.id).slice(0, 4);

    baseInitialData.destinationDetail = serializeDecimals({
      ...dest,
      hotels: enrichedHotels,
      relatedDestinations,
    });

    seo = {
      title: dest.seoTitle || `${dest.name} Hotels & Travel Guide | Terraa Hotels`,
      description: dest.seoDescription || dest.shortDescription || dest.description.slice(0, 160),
      canonicalUrl: dest.canonicalUrl || absoluteUrl(`/destinations/${dest.slug}`),
      ogImage: dest.heroImage,
      ogType: 'website',
      jsonLd: [
        orgSchema,
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: absoluteUrl('/') },
            { '@type': 'ListItem', position: 2, name: 'Destinations', item: absoluteUrl('/destinations') },
            { '@type': 'ListItem', position: 3, name: dest.name, item: absoluteUrl(`/destinations/${dest.slug}`) },
          ],
        },
      ],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  // 5. Offers (/offers) & Experiences (/experiences)
  if (urlPath === '/offers') {
    const offers = await prisma.offer.findMany({
      where: { status: 'PUBLISHED', endDate: { gte: new Date() } },
      orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }],
    });
    baseInitialData.offersList = serializeDecimals(offers);
    seo = {
      title: 'Direct Stay Offers & Seasonal Privileges | Terraa Hotels',
      description: 'Discover seasonal mountain stay offers and direct booking benefits across Terraa Hotels in Himachal Pradesh.',
      canonicalUrl: absoluteUrl('/offers'),
      ogImage: defaultOg,
      ogType: 'website',
      jsonLd: [orgSchema],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  if (urlPath === '/experiences') {
    const experiences = await prisma.experience.findMany({
      where: { status: 'PUBLISHED' },
      include: { hotel: { select: { id: true, name: true, slug: true, city: true, state: true } } },
      orderBy: { sortOrder: 'asc' },
    });
    baseInitialData.experiencesList = experiences;
    seo = {
      title: 'Mountain & Valley Experiences | Terraa Hotels',
      description: 'Guided orchard walks, riverside bonfires, monastery trails, and local Himachali dining with Terraa Hotels.',
      canonicalUrl: absoluteUrl('/experiences'),
      ogImage: defaultOg,
      ogType: 'website',
      jsonLd: [orgSchema],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  // 6. Blogs Listing (/blogs) & Blog Detail (/blogs/:slug)
  if (urlPath === '/blogs') {
    const [categories, featuredPost, posts] = await Promise.all([
      // Only categories with at least one published post become tabs on the public listing.
      prisma.blogCategory.findMany({ where: { posts: { some: { status: 'PUBLISHED' } } }, orderBy: { sortOrder: 'asc' } }),
      prisma.blogPost.findFirst({
        where: { status: 'PUBLISHED', featured: true },
        include: { category: true, destination: { select: { name: true, slug: true } } },
        orderBy: { publishAt: 'desc' },
      }),
      prisma.blogPost.findMany({
        where: { status: 'PUBLISHED' },
        include: { category: true, destination: { select: { name: true, slug: true } } },
        orderBy: [{ publishAt: 'desc' }, { createdAt: 'desc' }],
        take: 12,
      }),
    ]);

    baseInitialData.blogsListing = {
      categories,
      featuredPost,
      posts,
      total: posts.length,
    };

    seo = {
      title: 'The Terraa Journal — Himachal Travel Guides & Stories',
      description: 'Destination guides, seasonal mountain advice, and Himachali food stories from Terraa Hotels.',
      canonicalUrl: absoluteUrl('/blogs'),
      ogImage: featuredPost?.featuredImage || '/images/mood-blog-culinary-india.jpg',
      ogType: 'website',
      jsonLd: [orgSchema],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  const blogMatch = urlPath.match(/^\/blogs\/([^/]+)$/);
  if (blogMatch) {
    const slug = decodeURIComponent(blogMatch[1]);
    const allowPreview =
      query.preview === 'true' && Boolean(authUser?.permissions.includes(PERMISSIONS.BLOGS_MANAGE));

    const post = await prisma.blogPost.findUnique({
      where: { slug },
      include: {
        category: true,
        destination: { select: { id: true, name: true, slug: true } },
      },
    });

    if (!post || (post.status !== 'PUBLISHED' && !allowPreview)) {
      return {
        statusCode: 404,
        seo: { ...seo, title: 'Article Not Found | Terraa Hotels', noIndex: true },
        initialData: { ...baseInitialData, notFound: true },
      };
    }

    const [relatedPosts, stayHereHotel] = await Promise.all([
      prisma.blogPost.findMany({
        where: { status: 'PUBLISHED', id: { not: post.id } },
        include: { category: true },
        orderBy: { publishAt: 'desc' },
        take: 3,
      }),
      post.destinationId
        ? prisma.hotel.findFirst({
            where: { status: 'PUBLISHED', destinationId: post.destinationId },
            include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } },
            orderBy: { sortOrder: 'asc' },
          })
        : null,
    ]);

    baseInitialData.blogDetail = serializeDecimals({
      ...post,
      isPreview: post.status !== 'PUBLISHED',
      relatedPosts,
      stayHereHotel,
    });

    seo = {
      title: post.seoTitle || `${post.title} | The Terraa Journal`,
      description: post.seoDescription || post.excerpt,
      canonicalUrl: post.canonicalUrl || absoluteUrl(`/blogs/${post.slug}`),
      ogImage: post.ogImage || post.featuredImage,
      ogType: 'article',
      noIndex: post.noIndex || post.status !== 'PUBLISHED',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: post.title,
          description: post.excerpt,
          image: absoluteUrl(post.ogImage || post.featuredImage),
          author: { '@type': 'Person', name: post.authorName },
          publisher: {
            '@type': 'Organization',
            name: 'Terraa Hotels',
            logo: { '@type': 'ImageObject', url: absoluteUrl('/images/logo-mark.png') },
          },
          datePublished: (post.publishAt || post.createdAt).toISOString(),
          dateModified: post.updatedAt.toISOString(),
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: absoluteUrl('/') },
            { '@type': 'ListItem', position: 2, name: 'Journal', item: absoluteUrl('/blogs') },
            { '@type': 'ListItem', position: 3, name: post.title, item: absoluteUrl(`/blogs/${post.slug}`) },
          ],
        },
      ],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  // 7. Static/CMS Pages (/about, /faqs, /contact, /legal/:slug, /book, /manage-booking, /booking/thank-you)
  if (urlPath === '/contact') {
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
        whatsappNumber: true,
        email: true,
        reservationEmail: true,
        latitude: true,
        longitude: true,
        destination: { select: { name: true } },
      },
      orderBy: { sortOrder: 'asc' },
    });
    baseInitialData.contactPage = {
      corporate: contact,
      properties: properties.map((p) => ({
        ...p,
        latitude: p.latitude ? Number(p.latitude) : null,
        longitude: p.longitude ? Number(p.longitude) : null,
      })),
    };
    seo = {
      title: 'Contact Us & Reservations | Terraa Hotels',
      description: 'Reach the Terraa Hotels reservations desk or individual property teams across Himachal Pradesh.',
      canonicalUrl: absoluteUrl('/contact'),
      ogImage: defaultOg,
      ogType: 'website',
      jsonLd: [orgSchema],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  if (urlPath === '/about' || urlPath === '/faqs' || urlPath.startsWith('/legal/')) {
    const pageSlug = urlPath.startsWith('/legal/') ? urlPath.replace('/legal/', '') : urlPath.slice(1);
    const cmsPage = await prisma.cmsPage.findUnique({ where: { slug: pageSlug } });
    if (cmsPage) {
      baseInitialData.cmsPage = cmsPage;
    }
    const fallbackTitles: Record<string, string> = {
      about: 'About Terraa Hotels — Mountain Hospitality in Himachal Pradesh',
      faqs: 'Frequently Asked Questions | Terraa Hotels',
      'privacy-policy': 'Privacy Policy | Terraa Hotels',
      'terms-and-conditions': 'Terms & Conditions | Terraa Hotels',
      'cancellation-policy': 'Cancellation & Refund Policy | Terraa Hotels',
    };
    seo = {
      title: cmsPage?.seoTitle || fallbackTitles[pageSlug] || `${cmsPage?.title || 'Information'} | Terraa Hotels`,
      description: cmsPage?.seoDescription || defaultDesc,
      canonicalUrl: cmsPage?.canonicalUrl || absoluteUrl(urlPath),
      ogImage: defaultOg,
      ogType: 'website',
      jsonLd: [orgSchema],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  if (urlPath === '/book' || urlPath === '/manage-booking' || urlPath === '/booking/thank-you') {
    baseInitialData.bookingHotels = baseInitialData.bootstrap.hotels;
    seo = {
      title:
        urlPath === '/book'
          ? 'Request Your Stay | Terraa Hotels'
          : urlPath === '/booking/thank-you'
          ? 'Booking Request Received | Terraa Hotels'
          : 'Check Your Request or Reservation | Terraa Hotels',
      description:
        'Submit a stay request directly with Terraa Hotels. Our reservations team confirms availability on WhatsApp and email.',
      canonicalUrl: absoluteUrl(urlPath),
      ogImage: defaultOg,
      ogType: 'website',
      noIndex: true,
      jsonLd: [orgSchema],
    };
    return { statusCode, seo, initialData: baseInitialData };
  }

  return { statusCode: 404, seo: { ...seo, noIndex: true }, initialData: { ...baseInitialData, notFound: true } };
}
