import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/server/app';
import { prisma } from '../src/server/config/db';

/**
 * Platform acceptance suite: health, SSR, RBAC, CMS publishing, enquiries, contact settings and the
 * (optional) transactional booking engine. Every record it creates is a clearly named test fixture
 * (slug "test-fixture-…", email "@example.test") and is removed in afterAll.
 */

const STAMP = Date.now();
const ADMIN = {
  email: process.env.SEED_ADMIN_EMAIL || 'admin@terraahotels.com',
  password: process.env.SEED_ADMIN_PASSWORD || 'TerraaAdmin!2026',
};
const SALES = { email: 'sales@terraahotels.com', password: 'TerraaStaff!2026' };

const fixtureHotelPayload = (slug: string, name: string, status: string) => ({
  name,
  slug,
  shortDescription: 'Automated test fixture property. Not a real hotel.',
  fullDescription: 'This record is created by the automated test suite and removed when the run finishes.',
  category: 'Hotel',
  address: 'Test Fixture Road',
  city: 'Manali',
  state: 'Himachal Pradesh',
  phone: '',
  email: 'fixture@example.test',
  amenities: ['Free Wi-Fi'],
  status,
});

describe('Terraa Hotels platform — API, SSR, security and end-to-end flows', () => {
  let app: Express;
  let adminCookie: string;
  let salesCookie: string;
  let salesUserId: string;
  let bookingHotelId: string;
  let bookingRoomId: string;
  let offerId: string | null = null;
  const promoCode = `TESTE2E${String(STAMP).slice(-6)}`;
  const createdHotelIds: string[] = [];
  const createdBlogIds: string[] = [];
  const createdMediaIds: string[] = [];
  let originalContact: any = null;

  beforeAll(async () => {
    app = await createApp({ enableViteDev: false });

    const adminLogin = await request(app).post('/api/v1/auth/login').send(ADMIN);
    expect(adminLogin.status).toBe(200);
    adminCookie = adminLogin.headers['set-cookie'][0];

    const salesUser = await prisma.user.findUnique({ where: { email: SALES.email } });
    expect(salesUser, 'seeded sales user missing').toBeTruthy();
    salesUserId = salesUser!.id;

    // A published fixture hotel with one room (which seeds 60 days of inventory) for the booking-engine scenario.
    const hotelRes = await request(app)
      .post('/api/v1/admin/hotels')
      .set('Cookie', adminCookie)
      .send(fixtureHotelPayload(`test-fixture-engine-${STAMP}`, 'Test Fixture Engine Lodge', 'PUBLISHED'));
    expect(hotelRes.status).toBe(201);
    bookingHotelId = hotelRes.body.data.id;
    createdHotelIds.push(bookingHotelId);

    const roomRes = await request(app)
      .post('/api/v1/admin/rooms')
      .set('Cookie', adminCookie)
      .send({
        hotelId: bookingHotelId,
        name: 'Test Fixture Room',
        slug: 'test-fixture-room',
        description: 'Automated test fixture room.',
        roomSize: '300 sq ft',
        bedType: 'King bed',
        maxAdults: 2,
        maxChildren: 1,
        maxOccupancy: 3,
        totalPhysicalRooms: 4,
        baseRate: 5000,
        mealPlans: ['CP'],
        cancellationPolicy: 'Test fixture policy.',
        status: 'ACTIVE',
      });
    expect(roomRes.status).toBe(201);
    bookingRoomId = roomRes.body.data.id;

    const now = new Date();
    const offer = await prisma.offer.create({
      data: {
        title: 'Test fixture offer',
        slug: `test-fixture-offer-${STAMP}`,
        description: 'Automated test fixture offer.',
        image: '/images/hotel-tree-valley.jpg',
        promoCode,
        discountType: 'PERCENTAGE',
        discountValue: 20,
        minNights: 3,
        startDate: new Date(now.getTime() - 86_400_000),
        endDate: new Date(now.getTime() + 90 * 86_400_000),
        applicableHotels: [bookingHotelId],
        terms: 'Test only.',
        status: 'PUBLISHED',
      },
    });
    offerId = offer.id;
  });

  afterAll(async () => {
    if (originalContact) {
      await request(app).put('/api/v1/admin/contact-settings').set('Cookie', adminCookie).send(originalContact);
    }
    const bookings = await prisma.booking.findMany({ where: { hotelId: { in: createdHotelIds } }, select: { id: true, guestId: true } });
    const bookingIds = bookings.map((b) => b.id);
    await prisma.payment.deleteMany({ where: { bookingId: { in: bookingIds } } }).catch(() => undefined);
    await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } }).catch(() => undefined);
    await prisma.guest.deleteMany({ where: { id: { in: bookings.map((b) => b.guestId) } } }).catch(() => undefined);
    if (offerId) await prisma.offer.delete({ where: { id: offerId } }).catch(() => undefined);

    const leads = await prisma.lead.findMany({ where: { email: { endsWith: '@example.test' } }, select: { id: true } });
    const leadIds = leads.map((l) => l.id);
    await prisma.notification.deleteMany({ where: { leadId: { in: leadIds } } });
    await prisma.leadActivity.deleteMany({ where: { leadId: { in: leadIds } } });
    await prisma.lead.deleteMany({ where: { id: { in: leadIds } } });

    await prisma.room.deleteMany({ where: { hotelId: { in: createdHotelIds } } }).catch(() => undefined);
    for (const id of createdHotelIds) {
      await prisma.hotel.delete({ where: { id } }).catch(() => prisma.hotel.update({ where: { id }, data: { status: 'ARCHIVED' } }));
    }
    for (const id of createdBlogIds) await prisma.blogPost.delete({ where: { id } }).catch(() => undefined);
    for (const id of createdMediaIds) await prisma.media.delete({ where: { id } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it('passes the health check and serves robots.txt and sitemap.xml', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('healthy');

    const robots = await request(app).get('/robots.txt');
    expect(robots.status).toBe(200);
    expect(robots.text).toContain('Disallow: /admin');
    expect(robots.text).toContain('Sitemap:');

    const sitemap = await request(app).get('/sitemap.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.text).toContain('<urlset');
    expect(sitemap.text).toContain('/hotels/tree-valley-manali');
  });

  it('server-renders public pages with real hotel content and JSON-LD', async () => {
    const home = await request(app).get('/');
    expect(home.status).toBe(200);
    expect(home.text).toContain('TERRAA HOTELS');
    expect(home.text).toContain('application/ld+json');
    expect(home.text).not.toContain('Udaipur');

    const hotels = await request(app).get('/hotels');
    expect(hotels.status).toBe(200);
    expect(hotels.text).toContain('Tree Valley by Terraa Hotels');

    const detail = await request(app).get('/hotels/tree-valley-manali');
    expect(detail.status).toBe(200);
    expect(detail.text).toContain('Tree Valley by Terraa Hotels');

    const blogs = await request(app).get('/blogs');
    expect(blogs.status).toBe(200);
    expect(blogs.text).toContain('Travel Inspiration');

    const missing = await request(app).get('/hotels/no-such-hotel-anywhere');
    expect(missing.status).toBe(404);
  });

  it('enforces authentication and server-side RBAC', async () => {
    expect((await request(app).get('/api/v1/admin/dashboard')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/dashboard-v4')).status).toBe(401);

    const salesLogin = await request(app).post('/api/v1/auth/login').send(SALES);
    expect(salesLogin.status).toBe(200);
    salesCookie = salesLogin.headers['set-cookie'][0];

    expect((await request(app).get('/api/v1/admin/leads').set('Cookie', salesCookie)).status).toBe(200);
    expect((await request(app).get('/api/v1/users').set('Cookie', salesCookie)).status).toBe(403);
    expect((await request(app).post('/api/v1/admin/hotels').set('Cookie', salesCookie).send({})).status).toBe(403);

    const badLogin = await request(app).post('/api/v1/auth/login').send({ email: ADMIN.email, password: 'wrong-password' });
    expect(badLogin.status).toBe(401);
  });

  it('Scenario 1: admin uploads media, creates a draft hotel, previews, publishes, and the public page renders', async () => {
    const slug = `test-fixture-hotel-${STAMP}`;
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#0E1A22"/></svg>');
    const upload = await request(app)
      .post('/api/v1/media/upload')
      .set('Cookie', adminCookie)
      .attach('file', svg, { filename: 'test-fixture.svg', contentType: 'image/svg+xml' })
      .field('altText', 'Test fixture image')
      .field('folder', 'hotels');
    expect(upload.status).toBe(201);
    createdMediaIds.push(upload.body.data.id);

    const badUpload = await request(app)
      .post('/api/v1/media/upload')
      .set('Cookie', adminCookie)
      .attach('file', Buffer.from('bad'), { filename: 'script.exe', contentType: 'application/x-msdownload' });
    expect(badUpload.status).toBe(400);

    const create = await request(app)
      .post('/api/v1/admin/hotels')
      .set('Cookie', adminCookie)
      .send({
        ...fixtureHotelPayload(slug, 'Test Fixture Draft Lodge', 'DRAFT'),
        images: [{ imageUrl: upload.body.data.fileUrl, altText: 'Test fixture image', sortOrder: 0 }],
        seoTitle: 'Test Fixture Draft Lodge — SEO Title',
      });
    expect(create.status).toBe(201);
    const hotelId = create.body.data.id;
    createdHotelIds.push(hotelId);

    const blockedDelete = await request(app).delete(`/api/v1/media/${upload.body.data.id}`).set('Cookie', adminCookie);
    expect(blockedDelete.status).toBe(409);

    expect((await request(app).get(`/hotels/${slug}`)).status).toBe(404);
    const preview = await request(app).get(`/hotels/${slug}?preview=true`).set('Cookie', adminCookie);
    expect(preview.status).toBe(200);
    expect(preview.text).toContain('Test Fixture Draft Lodge');

    const publish = await request(app).patch(`/api/v1/admin/hotels/${hotelId}/status`).set('Cookie', adminCookie).send({ status: 'PUBLISHED' });
    expect(publish.status).toBe(200);

    const list = await request(app).get('/api/v1/hotels?q=Fixture');
    expect(list.body.data.some((h: any) => h.slug === slug)).toBe(true);
    const live = await request(app).get(`/hotels/${slug}`);
    expect(live.status).toBe(200);
    expect(live.text).toContain('<title>Test Fixture Draft Lodge — SEO Title</title>');
  });

  it('Scenario 2: visitor enquiry is saved, assigned, followed up and exported', async () => {
    const enquiry = await request(app).post('/api/v1/leads').send({
      guestName: 'Enquiry Tester',
      email: 'enquiry@example.test',
      phone: '+91 90000 00001',
      hotelId: bookingHotelId,
      destination: 'Manali',
      adults: 2,
      rooms: 1,
      enquiryType: 'ROOM_BOOKING',
      message: 'Automated test enquiry.',
      source: 'HOTEL_DETAIL',
      utmSource: 'google',
      utmMedium: 'cpc',
      utmCampaign: 'test_fixture',
    });
    expect(enquiry.status).toBe(201);
    const leadId = enquiry.body.data.id;

    const assign = await request(app)
      .patch(`/api/v1/admin/leads/${leadId}`)
      .set('Cookie', adminCookie)
      .send({ assignedTo: salesUserId, status: 'QUALIFIED' });
    expect(assign.status).toBe(200);
    expect(assign.body.data.assignedTo).toBe(salesUserId);

    const followUp = await request(app)
      .post(`/api/v1/admin/leads/${leadId}/activities`)
      .set('Cookie', salesCookie)
      .send({
        activityType: 'FOLLOW_UP_SCHEDULED',
        description: 'Automated test follow-up.',
        scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
      });
    expect(followUp.status).toBe(201);

    const detail = await request(app).get(`/api/v1/admin/leads/${leadId}`).set('Cookie', salesCookie);
    expect(detail.body.data.status).toBe('FOLLOW_UP');
    expect(detail.body.data.activities.length).toBeGreaterThanOrEqual(3);

    const csv = await request(app).get('/api/v1/admin/leads/export.csv').set('Cookie', salesCookie);
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('Enquiry Tester');
  });

  it('Scenario 3: journal draft → preview → publish → public page and sitemap', async () => {
    const slug = `test-fixture-journal-${STAMP}`;
    const draft = await request(app)
      .post('/api/v1/admin/blogs')
      .set('Cookie', adminCookie)
      .send({
        title: 'Test Fixture Journal Entry',
        slug,
        excerpt: 'Automated test journal entry, removed after the run.',
        content: '<p>Automated test content.</p>',
        featuredImage: '/images/hotel-tree-valley.jpg',
        featuredImageAlt: 'Test fixture image',
        authorName: 'Test Author',
        status: 'DRAFT',
        seoTitle: 'Test Fixture Journal | Terraa Journal',
        seoDescription: 'Automated test entry.',
      });
    expect(draft.status).toBe(201);
    const blogId = draft.body.data.id;
    createdBlogIds.push(blogId);

    expect((await request(app).get(`/blogs/${slug}`)).status).toBe(404);
    expect((await request(app).get(`/blogs/${slug}?preview=true`).set('Cookie', adminCookie)).status).toBe(200);

    const publish = await request(app)
      .put(`/api/v1/admin/blogs/${blogId}`)
      .set('Cookie', adminCookie)
      .send({ ...draft.body.data, status: 'PUBLISHED' });
    expect(publish.status).toBe(200);

    const live = await request(app).get(`/blogs/${slug}`);
    expect(live.status).toBe(200);
    expect(live.text).toContain('Test Fixture Journal | Terraa Journal');
    expect((await request(app).get('/sitemap.xml')).text).toContain(`/blogs/${slug}`);
  });

  it('Scenario 4: a contact phone change shows on the Contact page and footer, then is restored', async () => {
    const current = await request(app).get('/api/v1/contact-settings');
    const corp = current.body.data.corporate;
    originalContact = {
      companyName: corp.companyName,
      corporatePhone: corp.corporatePhone,
      supportPhone: corp.supportPhone,
      whatsapp: corp.whatsapp,
      email: corp.email,
      address: corp.address,
      city: corp.city,
      state: corp.state,
      postalCode: corp.postalCode,
      country: corp.country,
      officeTimings: corp.officeTimings,
      googleMapsUrl: corp.googleMapsUrl,
      socialLinks: corp.socialLinks || {},
    };
    const testPhone = '+91 00000 12345';

    const save = await request(app).put('/api/v1/admin/contact-settings').set('Cookie', adminCookie).send({ ...originalContact, corporatePhone: testPhone });
    expect(save.status).toBe(200);
    expect((await request(app).get('/')).text).toContain(testPhone);
    expect((await request(app).get('/contact')).text).toContain(testPhone);

    const restore = await request(app).put('/api/v1/admin/contact-settings').set('Cookie', adminCookie).send(originalContact);
    expect(restore.status).toBe(200);
    originalContact = null;
    expect((await request(app).get('/contact')).text).not.toContain(testPhone);
  });

  it('Scenario 5: booking engine quote, promo, signature check, overbooking guard and refund reconciliation', async () => {
    const d1 = new Date();
    d1.setUTCDate(d1.getUTCDate() + 10);
    const d2 = new Date(d1);
    d2.setUTCDate(d1.getUTCDate() + 3);
    const checkIn = d1.toISOString().slice(0, 10);
    const checkOut = d2.toISOString().slice(0, 10);

    const search = await request(app).get(
      `/api/v1/booking/search?hotelId=${bookingHotelId}&checkIn=${checkIn}&checkOut=${checkOut}&adults=2&rooms=1`
    );
    expect(search.status).toBe(200);
    expect(search.body.data.results.length).toBeGreaterThan(0);

    const invBefore = await prisma.roomInventory.findFirst({
      where: { roomId: bookingRoomId, inventoryDate: new Date(`${checkIn}T00:00:00.000Z`) },
    });
    const initialAvail = invBefore!.availableRooms;

    const quote = await request(app).post('/api/v1/booking/price-quote').send({
      hotelId: bookingHotelId,
      roomId: bookingRoomId,
      checkIn,
      checkOut,
      adults: 2,
      children: 0,
      roomCount: 1,
      mealPlan: 'CP',
      promoCode,
    });
    expect(quote.status).toBe(200);
    expect(quote.body.data.discount).toBeGreaterThan(0);

    const init = await request(app).post('/api/v1/booking/initiate').send({
      hotelId: bookingHotelId,
      roomId: bookingRoomId,
      checkIn,
      checkOut,
      adults: 2,
      children: 0,
      roomCount: 1,
      mealPlan: 'CP',
      ratePlan: 'STANDARD',
      promoCode,
      guestName: 'Booking Tester',
      guestEmail: 'booking@example.test',
      guestPhone: '+91 90000 00002',
    });
    expect(init.status).toBe(201);
    const bookingId = init.body.data.booking.id;
    const bookingRef = init.body.data.booking.bookingReference;
    const gatewayOrderId = init.body.data.paymentOrder.gatewayOrderId;

    const held = await prisma.roomInventory.findFirst({
      where: { roomId: bookingRoomId, inventoryDate: new Date(`${checkIn}T00:00:00.000Z`) },
    });
    expect(held!.availableRooms).toBe(initialAvail - 1);

    const forged = await request(app).post('/api/v1/booking/verify-payment').send({
      bookingReference: bookingRef,
      gatewayOrderId,
      paymentId: 'pay_fake_123',
      signature: 'deadbeef0000111122223333444455556666777788889999aaaabbbbccccdddd',
    });
    expect(forged.status).toBe(400);

    const overbook = await request(app).post('/api/v1/booking/initiate').send({
      hotelId: bookingHotelId,
      roomId: bookingRoomId,
      checkIn,
      checkOut,
      adults: 2,
      children: 0,
      roomCount: held!.availableRooms + 1,
      mealPlan: 'CP',
      ratePlan: 'STANDARD',
      guestName: 'Overbook Tester',
      guestEmail: 'overbook@example.test',
      guestPhone: '+91 90000 00003',
    });
    expect(overbook.status).toBe(409);

    const auth = await request(app).post('/api/v1/booking/sandbox-authorize').send({ bookingReference: bookingRef, gatewayOrderId, outcome: 'success' });
    expect(auth.status).toBe(200);
    expect(auth.body.data.bookingStatus).toBe('CONFIRMED');
    expect(auth.body.data.paymentStatus).toBe('PAID');

    const lookup = await request(app).post('/api/v1/booking/lookup').send({ bookingReference: bookingRef, email: 'booking@example.test' });
    expect(lookup.status).toBe(200);
    expect(lookup.body.data.bookingStatus).toBe('CONFIRMED');

    const refund = await request(app)
      .post(`/api/v1/admin/bookings/${bookingId}/refund`)
      .set('Cookie', adminCookie)
      .send({ refundAmount: auth.body.data.totalAmount, reason: 'Automated refund reconciliation test' });
    expect(refund.status).toBe(200);
    expect(refund.body.data.bookingStatus).toBe('CANCELLED');
    expect(refund.body.data.paymentStatus).toBe('REFUNDED');

    const restored = await prisma.roomInventory.findFirst({
      where: { roomId: bookingRoomId, inventoryDate: new Date(`${checkIn}T00:00:00.000Z`) },
    });
    expect(restored!.availableRooms).toBe(initialAvail);
  });

  it('Smoke: a booking request from the website lands in the admin list and its detail', async () => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + 60);
    const checkIn = d.toISOString().slice(0, 10);
    d.setUTCDate(d.getUTCDate() + 2);
    const checkOut = d.toISOString().slice(0, 10);

    const submit = await request(app)
      .post('/api/v1/booking-requests')
      .set('X-Forwarded-For', `10.200.${STAMP % 250}.7`)
      .send({
        hotelSlug: 'tree-valley-manali',
        checkIn,
        checkOut,
        adults: 2,
        children: 0,
        rooms: 1,
        fullName: 'Smoke Tester',
        phone: '9000000004',
        email: 'smoke@example.test',
        sourcePage: 'HOME_HERO',
      });
    expect(submit.status).toBe(201);

    const list = await request(app).get(`/api/v1/admin/booking-requests?q=${submit.body.ref}`).set('Cookie', adminCookie);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    const row = list.body.data[0];
    expect(row.status).toBe('NEW');
    expect(row.hotel.slug).toBe('tree-valley-manali');

    const badge = await request(app).get('/api/v1/admin/booking-requests/badge-count').set('Cookie', adminCookie);
    expect(badge.body.count).toBeGreaterThan(0);

    const update = await request(app)
      .patch(`/api/v1/admin/booking-requests/${row.id}`)
      .set('Cookie', adminCookie)
      .send({ status: 'CONTACTED' });
    expect(update.status).toBe(200);
    expect(update.body.data.activities.some((a: any) => a.activityType === 'STATUS_CHANGE')).toBe(true);

    const dash = await request(app).get('/api/v1/admin/dashboard-v4').set('Cookie', adminCookie);
    expect(dash.status).toBe(200);
    expect(dash.body.data.recentRequests.some((r: any) => r.id === row.id)).toBe(true);

    const thanks = await request(app).get(`/booking/thank-you?ref=${submit.body.ref}`);
    expect(thanks.status).toBe(200);
    expect(thanks.text).not.toMatch(/your (booking|stay|reservation) is confirmed(?! only after)/i);
  });
});
