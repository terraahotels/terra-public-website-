import express from 'express';
import path from 'path';
import fs from 'fs';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';

import { env } from './config/env';
import { prisma } from './config/db';
import { errorHandler } from './middleware/error';
import { resolveAuthUser } from './middleware/auth';

import authRoutes from './routes/auth.routes';
import usersRoutes from './routes/users.routes';
import mediaRoutes from './routes/media.routes';
import hotelsRoutes from './routes/hotels.routes';
import roomsRoutes from './routes/rooms.routes';
import destinationsRoutes from './routes/destinations.routes';
import cmsRoutes from './routes/cms.routes';
import bookingsRoutes from './routes/bookings.routes';
import bookingRequestsRoutes from './routes/bookingRequests.routes';
import leadsRoutes from './routes/leads.routes';
import reportsRoutes from './routes/reports.routes';

import {
  generateRobotsTxt,
  generateXmlSitemap,
  renderSeoHeadHtml,
} from './services/seo.service';
import { preloadPublicRouteData } from './ssr/preload';
import { renderPublicPageHtml } from '../client/entry-server';

export async function createApp(options: { enableViteDev?: boolean } = {}) {
  const app = express();

  if (env.TRUST_PROXY || env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  // Canonical WWW / HTTPS enforcement when configured
  app.use((req, res, next) => {
    if (env.FORCE_WWW_REDIRECT && req.hostname && !req.hostname.startsWith('www.') && req.hostname !== 'localhost') {
      return res.redirect(301, `https://www.${req.hostname}${req.originalUrl}`);
    }
    next();
  });

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", 'https://challenges.cloudflare.com', 'https://www.googletagmanager.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          mediaSrc: ["'self'", 'blob:', 'https:'],
          connectSrc: ["'self'", 'https://challenges.cloudflare.com', 'https://www.google-analytics.com', 'ws:', 'wss:'],
          frameSrc: [
            "'self'",
            'https://www.youtube.com',
            'https://www.youtube-nocookie.com',
            'https://www.instagram.com',
            'https://player.vimeo.com',
            'https://www.google.com',
            'https://maps.google.com',
            'https://challenges.cloudflare.com',
          ],
          formAction: ["'self'", 'https://wa.me', 'https://api.whatsapp.com'],
          upgradeInsecureRequests: null,
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(compression());
  app.use(cors({ origin: true, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Serve persistent uploaded media directory
  const localUploadsPath = path.resolve(process.cwd(), env.STORAGE_LOCAL_PATH);
  fs.mkdirSync(localUploadsPath, { recursive: true });
  app.use(
    env.STORAGE_PUBLIC_BASE_URL,
    express.static(localUploadsPath, { maxAge: '7d', immutable: false })
  );

  // Serve public static assets (/logo, /fonts, /images)
  const publicDir = path.resolve(process.cwd(), 'public');
  if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir, { maxAge: '7d' }));
  }

  // Health Check Endpoint (Section 26 Step 3).
  // Reports which part of the database setup is failing, with a fix hint, so a fresh deployment can be diagnosed
  // from the browser. It never returns the connection string, host, user or password.
  app.get('/api/health', async (_req, res) => {
    const base = {
      service: 'terraa-hotels-platform',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    };
    const scheme = (process.env.DATABASE_URL || '').split(':')[0] || 'missing';
    if (scheme !== 'mysql' && env.NODE_ENV === 'production') {
      return res.status(503).json({
        ...base,
        status: 'degraded',
        database: 'misconfigured',
        hint: `DATABASE_URL must start with mysql:// (found: ${scheme}). Set it in hPanel → Environment variables, then rebuild.`,
      });
    }

    const describe = (err: unknown) => {
      const e = err as { code?: string; errorCode?: string; message?: string };
      const code = e?.code || e?.errorCode || 'UNKNOWN';
      const msg = String(e?.message || '');
      const hints: Record<string, string> = {
        P1000: 'Database login failed. Check the user and password in DATABASE_URL. Special characters in the password (@ # % / : ?) must be URL-encoded, e.g. @ → %40.',
        P1001: 'Database server not reachable. On Hostinger the host is usually localhost (or the MySQL host shown in hPanel → Databases).',
        P1003: 'The database name in DATABASE_URL does not exist. Use the exact name shown in hPanel → Databases (it includes the u123456789_ prefix).',
        P1010: 'This database user has no access to the database. Assign the user to the database in hPanel → Databases.',
        P1013: 'DATABASE_URL is not a valid URL. Format: mysql://USER:PASSWORD@HOST:3306/DATABASE, with special characters in the password URL-encoded.',
        P2021: 'Connected, but the tables do not exist yet. Run `npm run db:migrate` (or add it to the build command), then `npm run db:seed`.',
        P2022: 'Connected, but the tables are out of date. Run `npm run db:migrate`.',
      };
      let hint = hints[code];
      if (!hint && /URL must start with the protocol/i.test(msg)) {
        hint = 'The database client was built for a different database type than DATABASE_URL. Make sure DATABASE_URL (mysql://...) is set before the build runs, then rebuild.';
      }
      if (!hint && /query engine|libssl|openssl/i.test(msg)) {
        hint = 'The Prisma database engine could not load on this server. Make sure the build command runs on the server (npm run build) so the engine matches the server.';
      }
      return { code, hint: hint || 'See the runtime log in hPanel for the full error.' };
    };

    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch (err) {
      console.error('[health] database connection failed:', err);
      return res.status(503).json({ ...base, status: 'degraded', database: 'unreachable', ...describe(err) });
    }

    try {
      const hotels = await prisma.hotel.count({ where: { status: 'PUBLISHED' } });
      const admins = await prisma.user.count();
      return res.json({
        ...base,
        status: hotels > 0 && admins > 0 ? 'healthy' : 'needs-seed',
        database: 'connected',
        schema: 'ready',
        publishedHotels: hotels,
        ...(hotels > 0 && admins > 0 ? {} : { hint: 'Tables exist but have no content. Run `npm run db:seed`.' }),
        inventoryMode: env.BOOKING_INVENTORY_MODE,
      });
    } catch (err) {
      console.error('[health] schema check failed:', err);
      return res.status(503).json({ ...base, status: 'degraded', database: 'connected', schema: 'missing', ...describe(err) });
    }
  });

  // Dynamic SEO Sitemap & Robots.txt (Section 20)
  app.get('/sitemap.xml', async (_req, res, next) => {
    try {
      const xml = await generateXmlSitemap();
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.send(xml);
    } catch (err) {
      next(err);
    }
  });

  app.get('/robots.txt', async (_req, res, next) => {
    try {
      const txt = await generateRobotsTxt();
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.send(txt);
    } catch (err) {
      next(err);
    }
  });

  // API v1 Routes
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1', usersRoutes);
  app.use('/api/v1/media', mediaRoutes);
  app.use('/api/v1', hotelsRoutes);
  app.use('/api/v1', roomsRoutes);
  app.use('/api/v1', destinationsRoutes);
  app.use('/api/v1', bookingRequestsRoutes);
  app.use('/api/v1', cmsRoutes);
  app.use('/api/v1', bookingsRoutes);
  app.use('/api/v1', leadsRoutes);
  app.use('/api/v1', reportsRoutes);

  // Unknown API 404 guard
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ success: false, error: 'API endpoint not found.' });
  });

  // Database-driven 301 / 302 URL Redirect Middleware (Section 20)
  app.use(async (req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/admin') || req.path.includes('.')) {
      return next();
    }
    try {
      const rule = await prisma.seoRedirect.findUnique({
        where: { fromPath: req.path },
      });
      if (rule && rule.isActive) {
        await prisma.seoRedirect.update({
          where: { id: rule.id },
          data: { hits: { increment: 1 } },
        }).catch(() => {});
        return res.redirect(rule.statusCode, rule.toPath);
      }
    } catch {
      // Proceed normally if redirect lookup fails
    }
    next();
  });

  // Setup Vite Dev Server OR Built Production Assets + SSR Renderer
  const distClientDir = path.resolve(process.cwd(), 'dist', 'client');
  const hasProdBuild = fs.existsSync(path.join(distClientDir, 'index.html'));

  let vite: any = null;
  if (options.enableViteDev && env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
  } else if (hasProdBuild) {
    app.use(
      express.static(distClientDir, {
        index: false,
        maxAge: '30d',
      })
    );
  }

  // Unified Isomorphic SSR + Admin Route Handler
  app.get('*', async (req, res, next) => {
    try {
      const urlPath = req.path;
      let htmlTemplate: string;

      if (vite) {
        const rawHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        htmlTemplate = await vite.transformIndexHtml(req.originalUrl, rawHtml);
      } else if (hasProdBuild) {
        htmlTemplate = fs.readFileSync(path.join(distClientDir, 'index.html'), 'utf-8');
      } else {
        htmlTemplate = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
      }

      // Admin SPA route (/admin/*) — noindex, client-mounted behind API auth
      if (urlPath === '/admin' || urlPath.startsWith('/admin/')) {
        const adminHtml = htmlTemplate
          .replace(
            '<!--app-head-->',
            '<title>Admin CRM & CMS | Terraa Hotels</title>\n    <meta name="robots" content="noindex, nofollow" />'
          )
          .replace('<!--app-html-->', '')
          .replace('<!--app-state-->', '<script>window.__INITIAL_DATA__ = {};</script>');

        return res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(adminHtml);
      }

      // Public Website Routes — Full Server-Side Rendering (SSR) with Database Preload & SEO Head
      const authUser = await resolveAuthUser(req);
      const preloaded = await preloadPublicRouteData(urlPath, req.query as Record<string, any>, authUser);

      let appHtml = '';
      if (vite) {
        const mod = await vite.ssrLoadModule('/src/client/entry-server.tsx');
        appHtml = mod.renderPublicPageHtml(req.originalUrl, preloaded.initialData);
      } else {
        appHtml = renderPublicPageHtml(req.originalUrl, preloaded.initialData);
      }

      const seoHead = renderSeoHeadHtml(preloaded.seo, preloaded.initialData?.bootstrap?.analytics);
      const serializedState = `<script>window.__INITIAL_DATA__ = ${JSON.stringify(
        preloaded.initialData
      ).replace(/</g, '\\u003c')};</script>`;

      const finalHtml = htmlTemplate
        .replace('<!--app-head-->', seoHead)
        .replace('<!--app-html-->', appHtml)
        .replace('<!--app-state-->', serializedState);

      res
        .status(preloaded.statusCode)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(finalHtml);
    } catch (err) {
      if (vite) vite.ssrFixStacktrace(err as Error);
      next(err);
    }
  });

  app.use(errorHandler);
  return app;
}
