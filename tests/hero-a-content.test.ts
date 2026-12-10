import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/server/app';
import { prisma } from '../src/server/config/db';

const ADMIN = {
  email: process.env.SEED_ADMIN_EMAIL || 'admin@terraahotels.com',
  password: process.env.SEED_ADMIN_PASSWORD || 'TerraaAdmin!2026',
};
const TITLE = 'Test Fixture Brochure';

describe('Hero A content: hotel downloads and contact bank details', () => {
  let app: Express;
  let cookie = '';
  let hotel: { id: string; slug: string };

  beforeAll(async () => {
    app = await createApp({ enableViteDev: false });
    const a = await request(app).post('/api/v1/auth/login').send(ADMIN);
    expect(a.status).toBe(200);
    cookie = a.headers['set-cookie'][0];
    const h = await prisma.hotel.findFirst({ where: { status: 'PUBLISHED' }, select: { id: true, slug: true } });
    expect(h).toBeTruthy();
    hotel = h!;
  });

  afterAll(async () => {
    await prisma.hotelDownload.deleteMany({ where: { title: TITLE } });
  });

  it('adds a PDF download that shows on the hotel page, and rejects unsafe links', async () => {
    const anon = await request(app)
      .post(`/api/v1/admin/hotels/${hotel.id}/downloads`)
      .send({ title: TITLE, fileUrl: '/uploads/downloads/x.pdf' });
    expect(anon.status).toBe(401);

    const bad = await request(app)
      .post(`/api/v1/admin/hotels/${hotel.id}/downloads`)
      .set('Cookie', cookie)
      .send({ title: TITLE, fileUrl: 'javascript:alert(1)' });
    expect(bad.status).toBe(422);

    const ok = await request(app)
      .post(`/api/v1/admin/hotels/${hotel.id}/downloads`)
      .set('Cookie', cookie)
      .send({ title: TITLE, description: 'Rooms and dining', fileUrl: '/uploads/downloads/test-brochure.pdf', fileSize: 2400000 });
    expect(ok.status).toBe(201);

    const pub = await request(app).get(`/api/v1/hotels/${hotel.slug}`);
    expect(pub.status).toBe(200);
    expect(pub.body.data.downloads.map((d: any) => d.title)).toContain(TITLE);

    const page = await request(app).get(`/hotels/${hotel.slug}`);
    expect(page.status).toBe(200);
    expect(page.text).toContain('test-brochure.pdf');

    const del = await request(app)
      .delete(`/api/v1/admin/hotels/${hotel.id}/downloads/${ok.body.data.id}`)
      .set('Cookie', cookie);
    expect(del.status).toBe(200);
  });

  it('serves GST and bank fields from contact settings and accepts an empty reservations email', async () => {
    const current = (await request(app).get('/api/v1/contact-settings')).body.data.corporate;
    const save = await request(app)
      .put('/api/v1/admin/contact-settings')
      .set('Cookie', cookie)
      .send({ ...current, reservationsEmail: '', gstNumber: current.gstNumber || '' });
    expect(save.status).toBe(200);
    // Restore the original value.
    await request(app).put('/api/v1/admin/contact-settings').set('Cookie', cookie).send(current);

    const after = (await request(app).get('/api/v1/contact-settings')).body.data;
    expect(after.corporate).toHaveProperty('bankIfsc');
    expect(after.corporate).toHaveProperty('gstNumber');
    expect(Array.isArray(after.properties)).toBe(true);
  });
});
