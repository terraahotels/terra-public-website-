import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app';
import { prisma } from '../src/server/config/db';
import type { Express } from 'express';

describe('Terraa Hotels Full-Stack Platform — API, SSR, Security & E2E Acceptance Suite', () => {
  let app: Express;
  let adminCookie: string;
  let salesCookie: string;
  let salesUserId: string;
  let udaipurHotelId: string;
  let udaipurRoomId: string;

  beforeAll(async () => {
    app = await createApp({ enableViteDev: false });

    const udaipur = await prisma.hotel.findUnique({
      where: { slug: 'terraa-mewar-haveli-udaipur' },
      include: { rooms: true },
    });
    expect(udaipur).toBeTruthy();
    udaipurHotelId = udaipur!.id;
    udaipurRoomId = udaipur!.rooms[0].id;

    const salesUser = await prisma.user.findUnique({
      where: { email: 'sales@terraahotels.com' },
    });
    salesUserId = salesUser!.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('passes health check and serves dynamic robots.txt and sitemap.xml', async () => {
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
    expect(sitemap.text).toContain('/hotels/terraa-mewar-haveli-udaipur');
  });

  it('server-side renders (SSR) public pages with Terraa design tokens, content, and JSON-LD', async () => {
    const homeRes = await request(app).get('/');
    expect(homeRes.status).toBe(200);
    expect(homeRes.text).toContain('TERRAA HOTELS');
    expect(homeRes.text).toContain('Our Hotels Across India');
    expect(homeRes.text).toContain('Stay in the Loop');
    expect(homeRes.text).toContain('application/ld+json');

    const hotelsRes = await request(app).get('/hotels');
    expect(hotelsRes.status).toBe(200);
    expect(hotelsRes.text).toContain('Terraa Mewar Haveli, Udaipur');

    const blogsRes = await request(app).get('/blogs');
    expect(blogsRes.status).toBe(200);
    expect(blogsRes.text).toContain('THE TERRAA JOURNAL');
    expect(blogsRes.text).toContain('Travel Inspiration');
  });

  it('enforces authentication and granular server-side RBAC permissions', async () => {
    // Unauthenticated admin access blocked
    const unauth = await request(app).get('/api/v1/admin/dashboard');
    expect(unauth.status).toBe(401);

    // Super Admin login
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: process.env.SEED_ADMIN_EMAIL || 'admin@terraahotels.com',
      password: process.env.SEED_ADMIN_PASSWORD || 'TerraaAdmin!2026',
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.success).toBe(true);
    adminCookie = adminLogin.headers['set-cookie'][0];

    // Sales user login
    const salesLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'sales@terraahotels.com',
      password: 'TerraaStaff!2026',
    });
    expect(salesLogin.status).toBe(200);
    salesCookie = salesLogin.headers['set-cookie'][0];

    // Sales executive CAN view leads, CANNOT create hotels or manage users
    const salesLeads = await request(app).get('/api/v1/admin/leads').set('Cookie', salesCookie);
    expect(salesLeads.status).toBe(200);

    const salesUsersForbidden = await request(app).get('/api/v1/users').set('Cookie', salesCookie);
    expect(salesUsersForbidden.status).toBe(403);
  });

  it('Scenario 1: Admin creates hotel, uploads media, previews draft, publishes, and user views SSR detail page', async () => {
    const uniqueSlug = `terraa-jaipur-bagh-${Date.now()}`;

    // Upload valid SVG photograph
    const svgBuffer = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#172A20"/></svg>'
    );
    const uploadRes = await request(app)
      .post('/api/v1/media/upload')
      .set('Cookie', adminCookie)
      .attach('file', svgBuffer, { filename: 'jaipur-bagh.svg', contentType: 'image/svg+xml' })
      .field('altText', 'Terraa Jaipur Bagh Courtyard')
      .field('folder', 'hotels');

    expect(uploadRes.status).toBe(201);
    const uploadedUrl = uploadRes.body.data.fileUrl;

    // Reject disallowed executable file upload
    const badUpload = await request(app)
      .post('/api/v1/media/upload')
      .set('Cookie', adminCookie)
      .attach('file', Buffer.from('bad'), { filename: 'script.exe', contentType: 'application/x-msdownload' });
    expect(badUpload.status).toBe(400);

    // Create hotel in DRAFT
    const createHotel = await request(app)
      .post('/api/v1/admin/hotels')
      .set('Cookie', adminCookie)
      .send({
        name: 'Terraa Amer Bagh, Jaipur',
        slug: uniqueSlug,
        shortDescription: 'Walled sandstone garden sanctuary beneath Amer Fort in Jaipur.',
        fullDescription: 'Surrounded by Mughal charbagh orchards and Aravalli ridges, Terraa Amer Bagh offers tranquil luxury.',
        category: 'Heritage Palace',
        address: 'Amer Fort Road, Kunda',
        city: 'Jaipur',
        state: 'Rajasthan',
        phone: '+91 141 253 9900',
        email: 'jaipur@terraahotels.com',
        startingPrice: 16500,
        amenities: ['Charbagh Courtyard', 'Heated Pool', 'Spa'],
        images: [{ imageUrl: uploadedUrl, altText: 'Terraa Amer Bagh Courtyard', imageType: 'HERO', sortOrder: 0 }],
        status: 'DRAFT',
        seoTitle: 'Terraa Amer Bagh Jaipur — Heritage Luxury Hotel',
        seoDescription: 'Stay near Amer Fort in Jaipur at Terraa Amer Bagh.',
      });

    expect(createHotel.status).toBe(201);
    const newHotelId = createHotel.body.data.id;

    // Media deletion safeguard prevents deleting image while referenced by hotel!
    const blockedDelete = await request(app)
      .delete(`/api/v1/media/${uploadRes.body.data.id}`)
      .set('Cookie', adminCookie);
    expect(blockedDelete.status).toBe(409);

    // Unpublished hotel hidden from public SSR & public API
    const publicHidden = await request(app).get(`/hotels/${uniqueSlug}`);
    expect(publicHidden.status).toBe(404);

    // Admin preview works!
    const adminPreview = await request(app)
      .get(`/hotels/${uniqueSlug}?preview=true`)
      .set('Cookie', adminCookie);
    expect(adminPreview.status).toBe(200);
    expect(adminPreview.text).toContain('Terraa Amer Bagh, Jaipur');

    // Publish hotel
    const pubRes = await request(app)
      .patch(`/api/v1/admin/hotels/${newHotelId}/status`)
      .set('Cookie', adminCookie)
      .send({ status: 'PUBLISHED' });
    expect(pubRes.status).toBe(200);

    // Appears in public listing & SSR detail page with custom SEO metadata
    const listRes = await request(app).get('/api/v1/hotels?q=Jaipur');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.some((h: any) => h.slug === uniqueSlug)).toBe(true);

    const detailSsr = await request(app).get(`/hotels/${uniqueSlug}`);
    expect(detailSsr.status).toBe(200);
    expect(detailSsr.text).toContain('<title>Terraa Amer Bagh Jaipur — Heritage Luxury Hotel</title>');
  });

  it('Scenario 2: Visitor submits enquiry -> saved in DB -> notification logged -> CRM assignment & follow-up', async () => {
    const enquiryRes = await request(app).post('/api/v1/leads').send({
      guestName: 'Devika Kapoor',
      email: 'devika.kapoor@example.com',
      phone: '+91 98112 33445',
      hotelId: udaipurHotelId,
      destination: 'Udaipur',
      adults: 2,
      rooms: 1,
      enquiryType: 'ROOM_BOOKING',
      message: 'Anniversary stay inquiry with private boat ride.',
      source: 'HOTEL_DETAIL',
      landingPage: '/hotels/terraa-mewar-haveli-udaipur',
      utmSource: 'google',
      utmMedium: 'cpc',
      utmCampaign: 'udaipur_brand',
    });

    expect(enquiryRes.status).toBe(201);
    const leadId = enquiryRes.body.data.id;
    const leadNumber = enquiryRes.body.data.leadNumber;

    // Verify notification dispatched & logged
    const notif = await prisma.notification.findFirst({
      where: { subject: { contains: leadNumber } },
    });
    expect(notif).toBeTruthy();

    // Verify lead appears in CRM and assign Sales Executive
    const assignRes = await request(app)
      .patch(`/api/v1/admin/leads/${leadId}`)
      .set('Cookie', adminCookie)
      .send({ assignedTo: salesUserId, status: 'QUALIFIED' });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.assignedTo).toBe(salesUserId);

    // Sales executive records follow-up call
    const followUpRes = await request(app)
      .post(`/api/v1/admin/leads/${leadId}/activities`)
      .set('Cookie', salesCookie)
      .send({
        activityType: 'FOLLOW_UP_SCHEDULED',
        description: 'Spoke with Ms. Kapoor; sending suite proposal tomorrow morning.',
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      });
    expect(followUpRes.status).toBe(201);

    const leadDetail = await request(app)
      .get(`/api/v1/admin/leads/${leadId}`)
      .set('Cookie', salesCookie);
    expect(leadDetail.body.data.status).toBe('FOLLOW_UP');
    expect(leadDetail.body.data.activities.length).toBeGreaterThanOrEqual(3);

    // CSV export works
    const csvRes = await request(app).get('/api/v1/admin/leads/export.csv').set('Cookie', salesCookie);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('Devika Kapoor');
  });

  it('Scenario 3: Blog draft -> preview -> publish -> public SSR & XML sitemap update', async () => {
    const blogSlug = `winter-in-mewar-${Date.now()}`;

    const createDraft = await request(app)
      .post('/api/v1/admin/blogs')
      .set('Cookie', adminCookie)
      .send({
        title: 'Winter Light Across Mewar Courtyards',
        slug: blogSlug,
        excerpt: 'Why December mornings on Lake Pichola offer extraordinary stillness and clarity.',
        content: '<p>Morning mist rises gently over Udaipur limestone ghats in December.</p>',
        featuredImage: '/images/hero-udaipur-palace.svg',
        featuredImageAlt: 'Lake Pichola winter morning',
        authorName: 'Kabir Malhotra',
        status: 'DRAFT',
        seoTitle: 'Winter in Mewar Travel Essay | Terraa Journal',
        seoDescription: 'Explore Udaipur in winter with Terraa Hotels.',
      });
    expect(createDraft.status).toBe(201);
    const blogId = createDraft.body.data.id;

    // Draft hidden publicly, accessible in preview
    const anonRes = await request(app).get(`/blogs/${blogSlug}`);
    expect(anonRes.status).toBe(404);

    const previewRes = await request(app).get(`/blogs/${blogSlug}?preview=true`).set('Cookie', adminCookie);
    expect(previewRes.status).toBe(200);

    // Publish
    const publishRes = await request(app)
      .put(`/api/v1/admin/blogs/${blogId}`)
      .set('Cookie', adminCookie)
      .send({
        ...createDraft.body.data,
        status: 'PUBLISHED',
      });
    expect(publishRes.status).toBe(200);

    // Public SSR & Sitemap updated
    const liveBlog = await request(app).get(`/blogs/${blogSlug}`);
    expect(liveBlog.status).toBe(200);
    expect(liveBlog.text).toContain('Winter in Mewar Travel Essay | Terraa Journal');

    const sitemap = await request(app).get('/sitemap.xml');
    expect(sitemap.text).toContain(`/blogs/${blogSlug}`);
  });

  it('Scenario 4: Corporate contact phone update reflects dynamically on Contact page and Footer', async () => {
    const currentRes = await request(app).get('/api/v1/contact-settings');
    const corp = currentRes.body.data.corporate;
    const updatedPhone = '+91 11 4999 8877';

    const saveRes = await request(app)
      .put('/api/v1/admin/contact-settings')
      .set('Cookie', adminCookie)
      .send({
        companyName: corp.companyName,
        corporatePhone: updatedPhone,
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
      });
    expect(saveRes.status).toBe(200);

    const homeHtml = await request(app).get('/');
    expect(homeHtml.text).toContain(updatedPhone);

    const contactHtml = await request(app).get('/contact');
    expect(contactHtml.text).toContain(updatedPhone);
  });

  it('Scenario 5: Transactional booking, promo quote, signature verification, double-booking guard & refund reconciliation', async () => {
    const d1 = new Date();
    d1.setUTCDate(d1.getUTCDate() + 10);
    const d2 = new Date(d1);
    d2.setUTCDate(d1.getUTCDate() + 3); // 3 nights -> eligible for TERRAA20
    const checkIn = d1.toISOString().slice(0, 10);
    const checkOut = d2.toISOString().slice(0, 10);

    const searchRes = await request(app).get(
      `/api/v1/booking/search?hotelId=${udaipurHotelId}&checkIn=${checkIn}&checkOut=${checkOut}&adults=2&rooms=1`
    );
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.results.length).toBeGreaterThan(0);

    const beforeInv = await prisma.roomInventory.findFirst({
      where: { roomId: udaipurRoomId, inventoryDate: new Date(`${checkIn}T00:00:00.000Z`) },
    });
    const initialAvail = beforeInv!.availableRooms;

    // Server price quote with TERRAA20 promo code
    const quoteRes = await request(app).post('/api/v1/booking/price-quote').send({
      hotelId: udaipurHotelId,
      roomId: udaipurRoomId,
      checkIn,
      checkOut,
      adults: 2,
      children: 0,
      roomCount: 1,
      mealPlan: 'CP',
      promoCode: 'TERRAA20',
    });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.data.discount).toBeGreaterThan(0);

    // Initiate reservation -> locks 1 room
    const initRes = await request(app).post('/api/v1/booking/initiate').send({
      hotelId: udaipurHotelId,
      roomId: udaipurRoomId,
      checkIn,
      checkOut,
      adults: 2,
      children: 0,
      roomCount: 1,
      mealPlan: 'CP',
      ratePlan: 'STANDARD',
      promoCode: 'TERRAA20',
      guestName: 'Siddharth Verma',
      guestEmail: 'siddharth.verma@example.com',
      guestPhone: '+91 98200 11223',
    });
    expect(initRes.status).toBe(201);
    const bookingId = initRes.body.data.booking.id;
    const bookingRef = initRes.body.data.booking.bookingReference;
    const gatewayOrderId = initRes.body.data.paymentOrder.gatewayOrderId;

    const heldInv = await prisma.roomInventory.findFirst({
      where: { roomId: udaipurRoomId, inventoryDate: new Date(`${checkIn}T00:00:00.000Z`) },
    });
    expect(heldInv!.availableRooms).toBe(initialAvail - 1);

    // Forged client signature MUST fail
    const forgedVerify = await request(app).post('/api/v1/booking/verify-payment').send({
      bookingReference: bookingRef,
      gatewayOrderId,
      paymentId: 'pay_fake_123',
      signature: 'deadbeef0000111122223333444455556666777788889999aaaabbbbccccdddd',
    });
    expect(forgedVerify.status).toBe(400);

    // Prevent overbooking beyond remaining available inventory
    const overbookAttempt = await request(app).post('/api/v1/booking/initiate').send({
      hotelId: udaipurHotelId,
      roomId: udaipurRoomId,
      checkIn,
      checkOut,
      adults: 2,
      children: 0,
      roomCount: heldInv!.availableRooms + 1,
      mealPlan: 'CP',
      ratePlan: 'STANDARD',
      guestName: 'Overbook Test',
      guestEmail: 'overbook@example.com',
      guestPhone: '+91 98000 00000',
    });
    expect(overbookAttempt.status).toBe(409);

    // Complete cryptographic server-verified sandbox authorization
    const authPay = await request(app).post('/api/v1/booking/sandbox-authorize').send({
      bookingReference: bookingRef,
      gatewayOrderId,
      outcome: 'success',
    });
    expect(authPay.status).toBe(200);
    expect(authPay.body.data.bookingStatus).toBe('CONFIRMED');
    expect(authPay.body.data.paymentStatus).toBe('PAID');

    // Guest Manage Booking lookup works
    const lookupRes = await request(app).post('/api/v1/booking/lookup').send({
      bookingReference: bookingRef,
      email: 'siddharth.verma@example.com',
    });
    expect(lookupRes.status).toBe(200);
    expect(lookupRes.body.data.bookingStatus).toBe('CONFIRMED');

    // Admin processes authorized refund -> reconciles inventory back to initialAvail!
    const refundRes = await request(app)
      .post(`/api/v1/admin/bookings/${bookingId}/refund`)
      .set('Cookie', adminCookie)
      .send({
        refundAmount: authPay.body.data.totalAmount,
        reason: 'E2E refund reconciliation test',
      });
    expect(refundRes.status).toBe(200);
    expect(refundRes.body.data.bookingStatus).toBe('CANCELLED');
    expect(refundRes.body.data.paymentStatus).toBe('REFUNDED');

    const restoredInv = await prisma.roomInventory.findFirst({
      where: { roomId: udaipurRoomId, inventoryDate: new Date(`${checkIn}T00:00:00.000Z`) },
    });
    expect(restoredInv!.availableRooms).toBe(initialAvail);
  });
});
