import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/server/app';
import { prisma } from '../src/server/config/db';
import { notificationService, setTestTransporter } from '../src/server/services/notification.service';
import { settingsService } from '../src/server/services/settings.service';

/**
 * Section 9 server acceptance tests for the V4 booking-request flow.
 * Every guest record uses an @example.test address so scripts/clean-dev-fixtures.ts can remove it.
 */

const ADMIN = {
  email: process.env.SEED_ADMIN_EMAIL || 'admin@terraahotels.com',
  password: process.env.SEED_ADMIN_PASSWORD || 'TerraaAdmin!2026',
};
// A scoped staff account created for this suite: may view and manage only requests assigned to them.
const SCOPED = { email: 'scoped-sales@example.test', password: 'ScopedStaff!2026' };

let ipCounter = Math.floor(Math.random() * 200);
function freshIp() {
  ipCounter += 1;
  return `10.${Math.floor(Math.random() * 250)}.${ipCounter % 250}.${Math.floor(Math.random() * 250)}`;
}

function randomMobile() {
  return `9${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
}

function futureDate(daysAhead: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

describe('V4 booking requests API', () => {
  let app: Express;
  let adminCookie: string;
  let salesCookie: string;
  let hotel: { id: string; slug: string; whatsappNumber: string | null };
  let originalNotify: { guestEmailEnabled: boolean; teamEmailEnabled: boolean; whatsappRedirectEnabled: boolean };
  let originalTeamRecipients: string;
  let originalWa: { routing: string; defaultNumber: string };

  const validBody = (over: Record<string, unknown> = {}) => ({
    hotelSlug: hotel.slug,
    checkIn: futureDate(40 + Math.floor(Math.random() * 200)),
    checkOut: '',
    adults: 2,
    children: 0,
    rooms: 1,
    fullName: 'Test Guest',
    phone: randomMobile(),
    email: 'guest@example.test',
    specialRequest: 'Quiet room please',
    sourcePage: 'HOTEL_DETAIL',
    ...over,
  });

  const withCheckout = (b: any) => {
    if (!b.checkOut) {
      const d = new Date(`${b.checkIn}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 2);
      b.checkOut = d.toISOString().slice(0, 10);
    }
    return b;
  };

  beforeAll(async () => {
    app = await createApp({ enableViteDev: false });

    const h = await prisma.hotel.findFirst({
      where: {
        status: 'PUBLISHED',
        NOT: [{ slug: { startsWith: 'terraa-jaipur-bagh-' } }, { slug: { startsWith: 'test-fixture-' } }],
      },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, slug: true, whatsappNumber: true },
    });
    expect(h, 'seed must contain at least one published hotel').toBeTruthy();
    hotel = h!;

    const a = await request(app).post('/api/v1/auth/login').send(ADMIN);
    expect(a.status).toBe(200);
    adminCookie = a.headers['set-cookie'][0];
    const role = await prisma.role.upsert({
      where: { name: 'Test Scoped Sales' },
      update: { permissions: ['dashboard:view', 'leads:view', 'leads:manage'] },
      create: { name: 'Test Scoped Sales', description: 'Created by tests', permissions: ['dashboard:view', 'leads:view', 'leads:manage'] },
    });
    await prisma.user.upsert({
      where: { email: SCOPED.email },
      update: { roleId: role.id, status: 'ACTIVE' },
      create: {
        name: 'Scoped Tester',
        email: SCOPED.email,
        phone: '',
        passwordHash: await bcrypt.hash(SCOPED.password, 4),
        roleId: role.id,
        status: 'ACTIVE',
      },
    });
    const s = await request(app).post('/api/v1/auth/login').send(SCOPED);
    expect(s.status).toBe(200);
    salesCookie = s.headers['set-cookie'][0];

    const notify = await settingsService.getNotifyConfig();
    originalNotify = {
      guestEmailEnabled: notify.guestEmailEnabled,
      teamEmailEnabled: notify.teamEmailEnabled,
      whatsappRedirectEnabled: notify.whatsappRedirectEnabled,
    };
    const smtp = await settingsService.getSmtpConfig(false);
    originalTeamRecipients = smtp.teamRecipients;
    const wa = await settingsService.getWhatsAppConfig();
    originalWa = { routing: wa.routing, defaultNumber: wa.defaultNumber };

    // Turn both emails on with a test team inbox so each request queues two jobs.
    await settingsService.saveSmtpSettings({
      guestEmailEnabled: true,
      teamEmailEnabled: true,
      whatsappRedirectEnabled: true,
      teamRecipients: 'team@example.test',
    });
    if (!wa.defaultNumber) {
      await settingsService.saveWhatsAppSettings({ defaultNumber: '910000000000' });
    }
  });

  afterAll(async () => {
    setTestTransporter(null);
    await settingsService.saveSmtpSettings({ ...originalNotify, teamRecipients: originalTeamRecipients });
    await settingsService.saveWhatsAppSettings({
      routing: originalWa.routing as 'PER_HOTEL' | 'DEFAULT_ONLY',
      defaultNumber: originalWa.defaultNumber,
    });
    await prisma.hotel.update({ where: { id: hotel.id }, data: { whatsappNumber: hotel.whatsappNumber } });

    const leads = await prisma.lead.findMany({ where: { email: { endsWith: '@example.test' } }, select: { id: true } });
    const ids = leads.map((l) => l.id);
    await prisma.notification.deleteMany({ where: { leadId: { in: ids } } });
    await prisma.leadActivity.deleteMany({ where: { leadId: { in: ids } } });
    await prisma.lead.deleteMany({ where: { id: { in: ids } } });
    await prisma.user.deleteMany({ where: { email: SCOPED.email } }).catch(() => undefined);
    await prisma.role.deleteMany({ where: { name: 'Test Scoped Sales' } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it('accepts a valid request: 201, TH-REQ ref, wa.me link and two queued email jobs', async () => {
    const body = withCheckout(validBody());
    const res = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', freshIp()).send(body);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.ref).toMatch(/^TH-REQ-\d{6}$/);
    expect(res.body.whatsappUrl).toMatch(/^https:\/\/wa\.me\/\d{10,15}\?text=/);
    expect(decodeURIComponent(res.body.whatsappUrl)).toContain(res.body.ref);

    const lead = await prisma.lead.findUnique({ where: { requestNumber: res.body.ref } });
    expect(lead).toBeTruthy();
    expect(lead!.status).toBe('NEW');
    expect(lead!.nights).toBe(2);
    expect(lead!.hotelId).toBe(hotel.id);

    const jobs = await prisma.notification.findMany({ where: { leadId: lead!.id } });
    expect(jobs).toHaveLength(2);
    expect(jobs.map((j) => j.eventKey).sort()).toEqual(['BOOKING_REQUEST_GUEST', 'BOOKING_REQUEST_TEAM']);
    const guestJob = jobs.find((j) => j.eventKey === 'BOOKING_REQUEST_GUEST')!;
    expect(guestJob.htmlBody).toContain('not a confirmed reservation');
  });

  it('rejects invalid input with 400 and field errors', async () => {
    const cases = [
      withCheckout(validBody({ phone: '12345' })),
      withCheckout(validBody({ fullName: 'A' })),
      { ...validBody(), checkIn: futureDate(10), checkOut: futureDate(10) },
      { ...validBody(), checkIn: '2020-01-01', checkOut: '2020-01-03' },
      withCheckout(validBody({ adults: 0 })),
    ];
    for (const body of cases) {
      const res = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', freshIp()).send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.success).toBe(false);
      expect(typeof res.body.error).toBe('string');
    }
  });

  it('honeypot: a filled company field returns 200 and saves nothing', async () => {
    const before = await prisma.lead.count();
    const res = await request(app)
      .post('/api/v1/booking-requests')
      .set('X-Forwarded-For', freshIp())
      .send(withCheckout(validBody({ company: 'Spam Co' })));
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(await prisma.lead.count()).toBe(before);
  });

  it('returns the same ref for a duplicate submission inside the window', async () => {
    const body = withCheckout(validBody());
    const ip = freshIp();
    const first = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', ip).send(body);
    expect(first.status).toBe(201);
    const second = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', ip).send(body);
    expect(second.status).toBe(200);
    expect(second.body.deduplicated).toBe(true);
    expect(second.body.ref).toBe(first.body.ref);
    expect(await prisma.lead.count({ where: { requestNumber: first.body.ref } })).toBe(1);
  });

  it('rate-limits a single connection with 429 after five requests in ten minutes', async () => {
    const ip = freshIp();
    for (let i = 0; i < 5; i += 1) {
      const ok = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', ip).send(withCheckout(validBody()));
      expect(ok.status).toBe(201);
    }
    const blocked = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', ip).send(withCheckout(validBody()));
    expect(blocked.status).toBe(429);
  });

  it('routes WhatsApp to the hotel number when per-hotel routing is on, else the default', async () => {
    await prisma.hotel.update({ where: { id: hotel.id }, data: { whatsappNumber: '919999900001' } });

    await settingsService.saveWhatsAppSettings({ routing: 'PER_HOTEL' });
    const perHotel = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', freshIp()).send(withCheckout(validBody()));
    expect(perHotel.status).toBe(201);
    expect(perHotel.body.whatsappUrl).toContain('wa.me/919999900001');

    await settingsService.saveWhatsAppSettings({ routing: 'DEFAULT_ONLY' });
    const wa = await settingsService.getWhatsAppConfig();
    const def = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', freshIp()).send(withCheckout(validBody()));
    expect(def.status).toBe(201);
    expect(def.body.whatsappUrl).toContain(`wa.me/${wa.defaultNumber}`);
    expect(def.body.whatsappUrl).not.toContain('919999900001');
  });

  it('retries a failing SMTP job and marks it FAILED after three attempts', async () => {
    const res = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', freshIp()).send(withCheckout(validBody()));
    expect(res.status).toBe(201);
    const lead = await prisma.lead.findUnique({ where: { requestNumber: res.body.ref } });

    let calls = 0;
    setTestTransporter({
      sendMail: async () => {
        calls += 1;
        throw new Error('Simulated SMTP outage');
      },
    } as any);

    // The queue works oldest-first in batches, so keep flushing until this request's jobs settle.
    for (let i = 0; i < 40; i += 1) {
      await notificationService.processQueue({ forceImmediate: true });
      const pending = await prisma.notification.count({ where: { leadId: lead!.id, status: 'QUEUED' } });
      if (pending === 0) break;
    }
    setTestTransporter(null);

    const jobs = await prisma.notification.findMany({ where: { leadId: lead!.id } });
    expect(jobs.length).toBe(2);
    for (const j of jobs) {
      expect(j.status).toBe('FAILED');
      expect(j.attempts).toBe(3);
      expect(j.errorMessage).toContain('Simulated SMTP outage');
    }
    expect(calls).toBeGreaterThanOrEqual(6);

    const after = await prisma.lead.findUnique({ where: { id: lead!.id } });
    expect(after!.guestEmailStatus).toBe('FAILED');
    expect(after!.teamEmailStatus).toBe('FAILED');

    // The request itself is still saved and shows in the admin email-issue filter.
    const list = await request(app).get('/api/v1/admin/booking-requests?emailIssue=true&limit=100').set('Cookie', adminCookie);
    expect(list.status).toBe(200);
    expect(list.body.data.some((l: any) => l.id === lead!.id)).toBe(true);
  });

  it('never returns the SMTP password from settings endpoints', async () => {
    const saved = await prisma.websiteSetting.findUnique({ where: { settingKey: 'smtp.passwordEnc' } });
    await settingsService.saveSmtpSettings({ password: 'super-secret-test-pw' });
    try {
      const get = await request(app).get('/api/v1/admin/settings/smtp').set('Cookie', adminCookie);
      expect(get.status).toBe(200);
      expect(get.body.data.hasPassword).toBe(true);
      expect(JSON.stringify(get.body)).not.toContain('super-secret-test-pw');
      expect(get.body.data).not.toHaveProperty('password');
      expect(get.body.data).not.toHaveProperty('passwordEnc');

      const put = await request(app).put('/api/v1/admin/settings/smtp').set('Cookie', adminCookie).send({ fromName: 'Terraa Hotels' });
      expect(put.status).toBe(200);
      expect(JSON.stringify(put.body)).not.toContain('super-secret-test-pw');

      const boot = await request(app).get('/api/v1/site-bootstrap');
      expect(JSON.stringify(boot.body)).not.toContain('super-secret-test-pw');
      const home = await request(app).get('/');
      expect(home.text).not.toContain('super-secret-test-pw');
      expect(home.text).not.toContain('passwordEnc');
    } finally {
      // Put back whatever password was stored before this test (or none).
      if (saved) {
        await prisma.websiteSetting.update({ where: { settingKey: 'smtp.passwordEnc' }, data: { settingValue: saved.settingValue as any } });
      } else {
        await prisma.websiteSetting.deleteMany({ where: { settingKey: 'smtp.passwordEnc' } });
      }
    }
  });

  it('enforces RBAC on admin booking-request and settings endpoints', async () => {
    expect((await request(app).get('/api/v1/admin/booking-requests')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/settings/smtp')).status).toBe(401);

    // Scoped staff can read requests (only their own) but not SMTP or WhatsApp settings.
    const list = await request(app).get('/api/v1/admin/booking-requests').set('Cookie', salesCookie);
    expect(list.status).toBe(200);
    const smtp = await request(app).get('/api/v1/admin/settings/smtp').set('Cookie', salesCookie);
    expect(smtp.status).toBe(403);
    const smtpPut = await request(app).put('/api/v1/admin/settings/smtp').set('Cookie', salesCookie).send({ host: 'evil.example.test' });
    expect(smtpPut.status).toBe(403);
    const test = await request(app).post('/api/v1/admin/settings/smtp/test').set('Cookie', salesCookie).send({ to: 'x@example.test' });
    expect(test.status).toBe(403);

    // Scoped staff cannot open a request assigned to nobody / someone else.
    const res = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', freshIp()).send(withCheckout(validBody()));
    const lead = await prisma.lead.findUnique({ where: { requestNumber: res.body.ref } });
    const detail = await request(app).get(`/api/v1/admin/booking-requests/${lead!.id}`).set('Cookie', salesCookie);
    expect(detail.status).toBe(403);
    const adminDetail = await request(app).get(`/api/v1/admin/booking-requests/${lead!.id}`).set('Cookie', adminCookie);
    expect(adminDetail.status).toBe(200);
    expect(adminDetail.body.data.emailLogs.length).toBe(2);
  });

  it('records the WhatsApp click beacon against the request', async () => {
    const res = await request(app).post('/api/v1/booking-requests').set('X-Forwarded-For', freshIp()).send(withCheckout(validBody()));
    const click = await request(app).post(`/api/v1/booking-requests/${res.body.ref}/whatsapp-click`).send({});
    expect([200, 204]).toContain(click.status);
    const lead = await prisma.lead.findUnique({ where: { requestNumber: res.body.ref } });
    expect(lead!.whatsappRedirectedAt).toBeTruthy();
  });
});
