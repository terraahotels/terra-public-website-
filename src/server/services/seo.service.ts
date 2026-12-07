import { env } from '../config/env';
import { prisma } from '../config/db';
import { promoteDueScheduledBlogs } from '../routes/cms.routes';

export interface SeoHeadPayload {
  title: string;
  description: string;
  canonicalUrl: string;
  ogImage: string;
  ogType: 'website' | 'article';
  noIndex?: boolean;
  jsonLd: Array<Record<string, unknown>>;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function absoluteUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return env.CANONICAL_DOMAIN;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const base = env.CANONICAL_DOMAIN.replace(/\/$/, '');
  const clean = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${clean}`;
}

export function renderSeoHeadHtml(seo: SeoHeadPayload, analytics?: Record<string, any>): string {
  const canonical = escapeHtml(seo.canonicalUrl);
  const title = escapeHtml(seo.title);
  const desc = escapeHtml(seo.description);
  const ogImg = escapeHtml(absoluteUrl(seo.ogImage));
  const robots = seo.noIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large';

  const jsonLdScripts = seo.jsonLd
    .map(
      (schema) =>
        `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`
    )
    .join('\n    ');

  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${desc}" />`,
    `<meta name="robots" content="${robots}" />`,
    `<link rel="canonical" href="${canonical}" />`,
    `<meta property="og:site_name" content="Terraa Hotels" />`,
    `<meta property="og:type" content="${seo.ogType}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${desc}" />`,
    `<meta property="og:url" content="${canonical}" />`,
    `<meta property="og:image" content="${ogImg}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${desc}" />`,
    `<meta name="twitter:image" content="${ogImg}" />`,
    jsonLdScripts,
    analytics?.gtmContainerId
      ? `<!-- GTM Ready (Consent Managed): ${escapeHtml(String(analytics.gtmContainerId))} -->`
      : '',
  ]
    .filter(Boolean)
    .join('\n    ');
}

export async function generateXmlSitemap(): Promise<string> {
  await promoteDueScheduledBlogs();

  const [hotels, destinations, blogs] = await Promise.all([
    prisma.hotel.findMany({
      where: { status: 'PUBLISHED' },
      select: { slug: true, updatedAt: true },
    }),
    prisma.destination.findMany({
      where: { status: 'PUBLISHED' },
      select: { slug: true, updatedAt: true },
    }),
    prisma.blogPost.findMany({
      where: { status: 'PUBLISHED', noIndex: false },
      select: { slug: true, updatedAt: true },
    }),
  ]);

  const staticPaths = [
    { path: '/', priority: '1.0', changefreq: 'daily' },
    { path: '/hotels', priority: '0.9', changefreq: 'daily' },
    { path: '/destinations', priority: '0.8', changefreq: 'weekly' },
    { path: '/offers', priority: '0.8', changefreq: 'weekly' },
    { path: '/experiences', priority: '0.8', changefreq: 'weekly' },
    { path: '/blogs', priority: '0.8', changefreq: 'daily' },
    { path: '/about', priority: '0.6', changefreq: 'monthly' },
    { path: '/contact', priority: '0.7', changefreq: 'monthly' },
    { path: '/faqs', priority: '0.5', changefreq: 'monthly' },
  ];

  const entries: string[] = [];
  const todayIso = new Date().toISOString();

  for (const sp of staticPaths) {
    entries.push(
      `  <url><loc>${escapeHtml(absoluteUrl(sp.path))}</loc><lastmod>${todayIso}</lastmod><changefreq>${sp.changefreq}</changefreq><priority>${sp.priority}</priority></url>`
    );
  }

  for (const h of hotels) {
    entries.push(
      `  <url><loc>${escapeHtml(absoluteUrl(`/hotels/${h.slug}`))}</loc><lastmod>${h.updatedAt.toISOString()}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>`
    );
  }

  for (const d of destinations) {
    entries.push(
      `  <url><loc>${escapeHtml(absoluteUrl(`/destinations/${d.slug}`))}</loc><lastmod>${d.updatedAt.toISOString()}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
    );
  }

  for (const b of blogs) {
    entries.push(
      `  <url><loc>${escapeHtml(absoluteUrl(`/blogs/${b.slug}`))}</loc><lastmod>${b.updatedAt.toISOString()}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>`
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>`;
}

export async function generateRobotsTxt(): Promise<string> {
  const seoSetting = await prisma.websiteSetting.findUnique({
    where: { settingKey: 'seo_defaults' },
  });
  const allowAll = (seoSetting?.settingValue as any)?.robotsAllowAll !== false;

  if (!allowAll) {
    return `User-agent: *\nDisallow: /\n`;
  }

  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    `Sitemap: ${absoluteUrl('/sitemap.xml')}`,
    '',
  ].join('\n');
}
