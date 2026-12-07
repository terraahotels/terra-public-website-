import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/server/app';
import { prisma } from '../src/server/config/db';
import { normalizeVideoEmbedUrl, parseVimeoUrl, videoUrlProblem } from '../src/server/utils/crypto';

const ADMIN = {
  email: process.env.SEED_ADMIN_EMAIL || 'admin@terraahotels.com',
  password: process.env.SEED_ADMIN_PASSWORD || 'TerraaAdmin!2026',
};
const GUEST = 'Test Fixture Vimeo Guest';

describe('Vimeo video links', () => {
  it('parses public, unlisted and player URLs', () => {
    expect(parseVimeoUrl('https://vimeo.com/1253182252/3c6ea7f579?share=copy&fl=sv&fe=ci')).toEqual({ id: '1253182252', hash: '3c6ea7f579' });
    expect(parseVimeoUrl('https://vimeo.com/76979871')).toEqual({ id: '76979871', hash: null });
    expect(parseVimeoUrl('https://player.vimeo.com/video/1253182252?h=3c6ea7f579&dnt=1')).toEqual({ id: '1253182252', hash: '3c6ea7f579' });
    expect(parseVimeoUrl('https://example.com/video/123')).toBeNull();
  });

  it('builds a privacy-friendly player URL that keeps the private-link hash', () => {
    const url = normalizeVideoEmbedUrl('VIMEO', 'https://vimeo.com/1253182252/3c6ea7f579?share=copy');
    expect(url).toBe('https://player.vimeo.com/video/1253182252?h=3c6ea7f579&title=0&byline=0&portrait=0&dnt=1');
    // Saving the stored player URL again is stable.
    expect(normalizeVideoEmbedUrl('VIMEO', url)).toBe(url);
  });

  it('rejects a URL that does not match the chosen source', () => {
    expect(videoUrlProblem('VIMEO', 'https://youtube.com/watch?v=abcdefgh')).toMatch(/Vimeo/);
    expect(videoUrlProblem('VIMEO', 'https://vimeo.com/1253182252')).toBeNull();
    expect(videoUrlProblem('YOUTUBE', 'https://vimeo.com/1253182252')).toMatch(/YouTube/);
  });
});

describe('Admin video reviews API with Vimeo', () => {
  let app: Express;
  let cookie = '';

  beforeAll(async () => {
    app = await createApp({ enableViteDev: false });
    const a = await request(app).post('/api/v1/auth/login').send(ADMIN);
    expect(a.status).toBe(200);
    cookie = a.headers['set-cookie'][0];
  });

  afterAll(async () => {
    await prisma.videoReview.deleteMany({ where: { guestName: GUEST } });
  });

  it('saves a Vimeo review, publishes it with consent and shows it on the home page', async () => {
    const bad = await request(app)
      .post('/api/v1/admin/video-reviews')
      .set('Cookie', cookie)
      .send({ sourceType: 'VIMEO', videoUrl: 'https://example.com/not-vimeo', guestName: GUEST, quote: 'Lovely stay.' });
    expect(bad.status).toBe(422);

    const noConsent = await request(app)
      .post('/api/v1/admin/video-reviews')
      .set('Cookie', cookie)
      .send({ sourceType: 'VIMEO', videoUrl: 'https://vimeo.com/76979871', guestName: GUEST, quote: 'Lovely stay.', status: 'PUBLISHED' });
    expect(noConsent.status).toBe(422);

    // Poster and duration supplied, so no call to Vimeo is made during the test.
    const ok = await request(app)
      .post('/api/v1/admin/video-reviews')
      .set('Cookie', cookie)
      .send({
        sourceType: 'VIMEO',
        videoUrl: 'https://vimeo.com/76979871/abcdef1234',
        guestName: GUEST,
        quote: 'Lovely stay.',
        posterUrl: '/images/hotel-royal-nest.jpg',
        durationSec: 30,
        consentConfirmed: true,
        status: 'PUBLISHED',
      });
    expect(ok.status).toBe(201);
    expect(ok.body.data.sourceType).toBe('VIMEO');
    expect(ok.body.data.videoUrl).toBe('https://player.vimeo.com/video/76979871?h=abcdef1234&title=0&byline=0&portrait=0&dnt=1');

    const home = await request(app).get('/');
    expect(home.status).toBe(200);
    expect(home.text).toContain('player.vimeo.com/video/76979871');
    expect(home.headers['content-security-policy']).toContain('https://player.vimeo.com');
  });
});
