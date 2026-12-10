import 'dotenv/config';
import { seedJournal } from './seed-journal';
import { Prisma, PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { ALL_PERMISSIONS, PERMISSIONS } from '../src/shared/constants/index';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Terraa Hotels V4 database...');

  // 1. Roles
  const superAdminRole = await prisma.role.upsert({
    where: { name: 'Super Admin' },
    update: { permissions: ALL_PERMISSIONS },
    create: {
      name: 'Super Admin',
      description: 'Full administrative access across properties, booking requests, reviews, CMS, and SMTP/WhatsApp settings.',
      permissions: ALL_PERMISSIONS,
    },
  });

  const salesManagerRole = await prisma.role.upsert({
    where: { name: 'Sales Manager' },
    update: {},
    create: {
      name: 'Sales Manager',
      description: 'Sees all booking requests, assigns leads, converts requests, and exports reports.',
      permissions: [
        PERMISSIONS.DASHBOARD_VIEW,
        PERMISSIONS.LEADS_VIEW,
        PERMISSIONS.LEADS_MANAGE,
        PERMISSIONS.LEADS_ASSIGN,
        PERMISSIONS.LEADS_EXPORT,
        PERMISSIONS.BOOKINGS_VIEW,
        PERMISSIONS.BOOKINGS_MANAGE,
        PERMISSIONS.REPORTS_VIEW,
      ],
    },
  });

  const salesExecRole = await prisma.role.upsert({
    where: { name: 'Sales & CRM Executive' },
    update: {},
    create: {
      name: 'Sales & CRM Executive',
      description: 'Manages assigned booking requests and guest follow-ups.',
      permissions: [
        PERMISSIONS.DASHBOARD_VIEW,
        PERMISSIONS.LEADS_VIEW,
        PERMISSIONS.LEADS_MANAGE,
        PERMISSIONS.BOOKINGS_VIEW,
      ],
    },
  });

  const contentEditorRole = await prisma.role.upsert({
    where: { name: 'Editorial & SEO Manager' },
    update: {},
    create: {
      name: 'Editorial & SEO Manager',
      description: 'Manages Travel Journal, destinations, offers, reviews, media, and SEO.',
      permissions: [
        PERMISSIONS.DASHBOARD_VIEW,
        PERMISSIONS.BLOGS_MANAGE,
        PERMISSIONS.BLOGS_PUBLISH,
        PERMISSIONS.CMS_MANAGE,
        PERMISSIONS.DESTINATIONS_MANAGE,
        PERMISSIONS.OFFERS_MANAGE,
        PERMISSIONS.MEDIA_MANAGE,
        PERMISSIONS.REVIEWS_MANAGE,
        PERMISSIONS.SEO_MANAGE,
      ],
    },
  });

  // 2. Staff Users
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@terraahotels.com';
  // Live (MySQL) databases never get the default password that is visible in the repository.
  const isLiveDb = (process.env.DATABASE_URL || '').startsWith('mysql');
  let adminPassword = process.env.SEED_ADMIN_PASSWORD || 'TerraaAdmin!2026';
  const adminExists = await prisma.user.findUnique({ where: { email: adminEmail }, select: { id: true } });
  if (isLiveDb && !adminExists && (!process.env.SEED_ADMIN_PASSWORD || adminPassword === 'TerraaAdmin!2026')) {
    adminPassword = randomBytes(12).toString('base64url');
    console.warn(
      `[seed] SEED_ADMIN_PASSWORD is not set (or is the public default). The admin account is being created with this password: ${adminPassword}
` +
        '[seed] Log in and change it, or set SEED_ADMIN_PASSWORD before the first deployment.'
    );
  }
  const adminHash = await bcrypt.hash(adminPassword, 12);
  const staffHash = await bcrypt.hash('TerraaStaff!2026', 12);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { roleId: superAdminRole.id, status: 'ACTIVE' },
    create: {
      name: 'Terraa Admin',
      email: adminEmail,
      phone: '',
      passwordHash: adminHash,
      roleId: superAdminRole.id,
      status: 'ACTIVE',
    },
  });

  // Demo staff logins share a password that is visible in the repository: local databases only.
  if (!isLiveDb) {
    await prisma.user.upsert({
      where: { email: 'sales@terraahotels.com' },
      update: { roleId: salesExecRole.id, status: 'ACTIVE' },
      create: {
        name: 'Meera Nair',
        email: 'sales@terraahotels.com',
        phone: '',
        passwordHash: staffHash,
        roleId: salesExecRole.id,
        status: 'ACTIVE',
      },
    });

    await prisma.user.upsert({
      where: { email: 'manager@terraahotels.com' },
      update: { roleId: salesManagerRole.id, status: 'ACTIVE' },
      create: {
        name: 'Vikram Thakur',
        email: 'manager@terraahotels.com',
        phone: '',
        passwordHash: staffHash,
        roleId: salesManagerRole.id,
        status: 'ACTIVE',
      },
    });

    await prisma.user.upsert({
      where: { email: 'editorial@terraahotels.com' },
      update: { roleId: contentEditorRole.id, status: 'ACTIVE' },
      create: {
        name: 'Kabir Malhotra',
        email: 'editorial@terraahotels.com',
        phone: '',
        passwordHash: staffHash,
        roleId: contentEditorRole.id,
        status: 'ACTIVE',
      },
    });
  }

  // 3. Sequence counter for TH-REQ-000001
  await prisma.requestCounter.upsert({
    where: { id: 'BOOKING_REQUEST' },
    update: {},
    create: { id: 'BOOKING_REQUEST', seq: 0 },
  });

  // 4. Corporate Contact Settings (neutral values until admin updates them — no fake numbers)
  const existingContact = await prisma.contactSetting.findFirst();
  // Replace the pre-V4 sample contact (invented Delhi address and phone numbers) with neutral values.
  const LEGACY_SAMPLE_MARKERS = ['Pavilion Chambers', '+91 11 4180', '+91 11 4999', '+91 98110 77000', '+91 00000 12345'];
  const isLegacySample =
    existingContact &&
    [existingContact.address, existingContact.corporatePhone, existingContact.supportPhone, existingContact.whatsapp].some(
      (v) => typeof v === 'string' && LEGACY_SAMPLE_MARKERS.some((m) => v.includes(m))
    );
  if (existingContact && isLegacySample) {
    await prisma.contactSetting.update({
      where: { id: existingContact.id },
      data: {
        companyName: 'Terraa Hotels',
        corporatePhone: '',
        supportPhone: '',
        whatsapp: '',
        email: 'reservations@terraahotels.com',
        reservationsEmail: 'reservations@terraahotels.com',
        address: 'Himachal Pradesh, India',
        city: 'Manali',
        state: 'Himachal Pradesh',
        postalCode: null,
        country: 'India',
        officeTimings: 'Daily, 9:00 AM – 9:00 PM IST',
        googleMapsUrl: null,
        googleMapsEmbed: null,
      },
    });
  }
  // Remove temporary E2E test hotels left behind by older test runs
  const fixtureHotels = await prisma.hotel.findMany({ where: { slug: { startsWith: 'terraa-jaipur-bagh-' } }, select: { id: true } });
  for (const fh of fixtureHotels) {
    await prisma.hotelImage.deleteMany({ where: { hotelId: fh.id } });
    await prisma.hotel.delete({ where: { id: fh.id } }).catch(() =>
      prisma.hotel.update({ where: { id: fh.id }, data: { status: 'ARCHIVED' } })
    );
  }
  if (!existingContact) {
    await prisma.contactSetting.create({
      data: {
        companyName: 'Terraa Hotels',
        corporatePhone: '',
        supportPhone: '',
        whatsapp: '',
        email: 'reservations@terraahotels.com',
        reservationsEmail: 'reservations@terraahotels.com',
        address: 'Himachal Pradesh, India',
        city: 'Manali',
        state: 'Himachal Pradesh',
        country: 'India',
        officeTimings: 'Daily, 9:00 AM – 9:00 PM IST',
        socialLinks: {
          instagram: 'https://instagram.com/terraahotels',
          facebook: 'https://facebook.com/terraahotels',
          youtube: 'https://youtube.com/@terraahotels',
        },
      },
    });
  }

  // 4b. Corporate office, phones, GST and bank-transfer details from the final (Hero A) design, supplied by Terraa.
  //     Applied only while the record still holds the neutral placeholders above, so admin edits are never overwritten.
  const contactNow = await prisma.contactSetting.findFirst();
  if (contactNow && !contactNow.corporatePhone && contactNow.address === 'Himachal Pradesh, India') {
    await prisma.contactSetting.update({
      where: { id: contactNow.id },
      data: {
        companyName: 'Terraa Hotels by Almighty Hotels Private Limited',
        corporatePhone: '+91 99911 12941',
        supportPhone: '+91 99922 23942',
        whatsapp: '+91 99911 12941',
        email: 'sale.terraahotels@gmail.com',
        reservationsEmail: 'sale.terraahotels@gmail.com',
        address: 'Angel Corporate Plaza, Sector 14, Kaushambi',
        city: 'Ghaziabad',
        state: 'Uttar Pradesh',
        postalCode: '201010',
        country: 'India',
        googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Angel+Corporate+Plaza+Sector+14+Kaushambi+Ghaziabad',
        gstNumber: '02ABACA2586K1ZS',
        bankAccountName: 'Almighty Hotels Private Limited',
        bankAccountNumber: '50200093630421',
        bankAccountType: 'Current',
        bankName: 'HDFC Bank',
        bankBranch: 'Nilokheri',
        bankIfsc: 'HDFC0002898',
      },
    });
  }

  // Archive any legacy non-Himachal sample destinations/hotels so only the 5 destinations & 8 real properties are published
  const v4DestSlugs = ['manali', 'tirthan-valley', 'kasol', 'dharamshala', 'dalhousie'];
  const v4HotelSlugs = [
    'tree-valley-manali',
    'mountain-nest-manali',
    'royal-nest-manali',
    'the-mangalam-tirthan-valley',
    'rudraksh-riverside-camping-kasol',
    'rajas-palace-dharamshala',
    'mist-wood-dalhousie',
    'the-jade-mountain-dalhousie',
  ];

  await prisma.destination.updateMany({
    where: { slug: { notIn: v4DestSlugs } },
    data: { status: 'ARCHIVED', featured: false },
  });
  await prisma.hotel.updateMany({
    where: { slug: { notIn: v4HotelSlugs } },
    data: { status: 'ARCHIVED', featured: false },
  });

  // 5. The 5 Real Destinations in Himachal Pradesh
  const destinationsSeed = [
    {
      name: 'Manali',
      slug: 'manali',
      state: 'Kullu Valley · Himachal Pradesh',
      shortDescription: 'Snow peaks, apple orchards and the Beas river.',
      description:
        'Set in the upper Kullu Valley along the Beas river, Manali brings together cedar groves, orchard hillsides, and high Himalayan passes. Terraa Hotels welcomes guests across three distinct stays in Manali: Tree Valley, Mountain Nest, and Royal Nest.',
      heroImage: '/images/mood-hero-manali-peaks.jpg',
      heroImageAlt: 'Mountain lodge beneath snow peaks in Manali',
      featured: true,
      status: 'PUBLISHED' as const,
      seoTitle: 'Hotels in Manali, Himachal Pradesh | Terraa Hotels',
      seoDescription: 'Explore Tree Valley, Mountain Nest, and Royal Nest by Terraa Hotels in Manali, Kullu Valley.',
      attractions: [
        { title: 'Hadimba Devi Temple', description: 'Ancient cedar-shaded wooden shrine above Manali.' },
        { title: 'Old Manali & Vashisht', description: 'Village lanes, cafes, and natural hot springs.' },
        { title: 'Solang Valley & Atal Tunnel', description: 'High-altitude alpine meadows and trans-Himalayan views.' },
      ],
      travelInfo: {
        bestTime: 'March to June & October to February',
        nearestAirport: 'Bhuntar Airport (Kullu–Manali)',
        nearestRail: 'Chandigarh Junction',
        roadAccess: 'NH-3 four-lane corridor from Chandigarh and Delhi',
      },
      faqs: [],
    },
    {
      name: 'Tirthan Valley',
      slug: 'tirthan-valley',
      state: 'Kullu · Himachal Pradesh',
      shortDescription: 'A quiet trout river and forested slopes.',
      description:
        'Bordering the Great Himalayan National Park, Tirthan Valley moves at the unhurried pace of its clear glacial river. Walk through oak and deodar trails, listen to the water from riverside lawns, and stay at The Mangalam by Terraa Hotels.',
      heroImage: '/images/mood-hotel-coorg-estate.jpg',
      heroImageAlt: 'Forested valley slopes in Tirthan Valley',
      featured: true,
      status: 'PUBLISHED' as const,
      seoTitle: 'Riverside Stay in Tirthan Valley | Terraa Hotels',
      seoDescription: 'Stay beside the river at The Mangalam by Terraa Hotels in Tirthan Valley, Himachal Pradesh.',
      attractions: [
        { title: 'Great Himalayan National Park', description: 'UNESCO World Heritage mountain trails and biodiversity.' },
        { title: 'Jalori Pass & Serolsar Lake', description: 'High mountain pass with cedar-ringed lake trek.' },
      ],
      travelInfo: {
        bestTime: 'March to June & September to November',
        nearestAirport: 'Bhuntar Airport (Kullu)',
        nearestRail: 'Chandigarh Junction',
        roadAccess: 'Via Aut Tunnel off NH-3 into Banjar and Tirthan',
      },
      faqs: [],
    },
    {
      name: 'Kasol',
      slug: 'kasol',
      state: 'Parvati Valley · Himachal Pradesh',
      shortDescription: 'Pine forest camps beside the Parvati.',
      description:
        'Tucked along the rushing Parvati river beneath tall Himalayan pines, Kasol offers crisp mountain air, forest walks toward Chalal and Tosh, and evenings around the bonfire at Rudraksh Riverside Camping by Terraa Hotels.',
      heroImage: '/images/hotel-rudraksh.jpg',
      heroImageAlt: 'Riverside tents in pine forest at Kasol',
      featured: true,
      status: 'PUBLISHED' as const,
      seoTitle: 'Riverside Camping in Kasol, Parvati Valley | Terraa Hotels',
      seoDescription: 'Experience Rudraksh Riverside Camping by Terraa Hotels beside the Parvati river in Kasol.',
      attractions: [
        { title: 'Parvati River Trail to Chalal', description: 'Scenic pine-shaded riverside walk from Kasol.' },
        { title: 'Manikaran Sahib', description: 'Historic pilgrimage site known for natural geothermal springs.' },
      ],
      travelInfo: {
        bestTime: 'March to June & September to December',
        nearestAirport: 'Bhuntar Airport (Kullu)',
        nearestRail: 'Chandigarh Junction',
        roadAccess: 'Bhuntar to Parvati Valley road via Jari',
      },
      faqs: [],
    },
    {
      name: 'Dharamshala',
      slug: 'dharamshala',
      state: 'Kangra · Himachal Pradesh',
      shortDescription: 'Dhauladhar views and monastery mornings.',
      description:
        'Framed by the dramatic granite wall of the Dhauladhar range, Dharamshala blends Kangra valley calm with Tibetan monastery heritage and pine-scented ridge walks. Stay at Raja\'s Palace by Terraa Hotels.',
      heroImage: '/images/mood-room-valley-pavilion.jpg',
      heroImageAlt: 'Mountain views above Dharamshala',
      featured: true,
      status: 'PUBLISHED' as const,
      seoTitle: 'Hotel in Dharamshala, Kangra | Terraa Hotels',
      seoDescription: 'Discover Raja\'s Palace by Terraa Hotels in Dharamshala with Dhauladhar mountain views.',
      attractions: [
        { title: 'McLeod Ganj & Namgyal Monastery', description: 'Monastery courtyards, prayer wheels, and mountain vistas.' },
        { title: 'Triund Ridge Trail', description: 'Classic day hike beneath the Dhauladhar peaks.' },
      ],
      travelInfo: {
        bestTime: 'February to June & September to December',
        nearestAirport: 'Kangra Airport, Gaggal (DHM)',
        nearestRail: 'Pathankot Junction',
        roadAccess: 'Highway access from Chandigarh, Pathankot, and Delhi',
      },
      faqs: [],
    },
    {
      name: 'Dalhousie',
      slug: 'dalhousie',
      state: 'Chamba · Himachal Pradesh',
      shortDescription: 'Colonial lanes under deodar and mist.',
      description:
        'Spread across five forested hills in Chamba district, Dalhousie is loved for quiet deodar walks, misty valley balconies, and drives to Khajjiar meadows. Terraa Hotels welcomes guests at Mist Wood and The Jade Mountain.',
      heroImage: '/images/mood-blog-monsoon-coorg.jpg',
      heroImageAlt: 'Misty deodar forest in Dalhousie',
      featured: true,
      status: 'PUBLISHED' as const,
      seoTitle: 'Hotels in Dalhousie, Himachal Pradesh | Terraa Hotels',
      seoDescription: 'Stay at Mist Wood or The Jade Mountain by Terraa Hotels in Dalhousie, Chamba.',
      attractions: [
        { title: 'Khajjiar Meadow', description: 'Cedar-encircled alpine glade overlooking Pir Panjal.' },
        { title: 'Kalatop Wildlife Sanctuary', description: 'Quiet forest trail through oak and deodar woods.' },
      ],
      travelInfo: {
        bestTime: 'March to June & September to February',
        nearestAirport: 'Pathankot / Kangra Airport',
        nearestRail: 'Pathankot Junction',
        roadAccess: 'Scenic climb from Pathankot via Banikhet',
      },
      faqs: [],
    },
  ];

  const destMap: Record<string, string> = {};
  for (const d of destinationsSeed) {
    const saved = await prisma.destination.upsert({
      where: { slug: d.slug },
      update: d,
      create: d,
    });
    destMap[d.slug] = saved.id;
  }

  // 6. The 8 Real Terraa Properties (NO invented prices, ratings, or fake reviews!)
  const hotelsSeed = [
    {
      name: 'Tree Valley by Terraa Hotels',
      slug: 'tree-valley-manali',
      destinationId: destMap['manali'],
      category: 'Hotel',
      city: 'Manali',
      state: 'Himachal Pradesh',
      shortDescription: 'Mountain views and warm Himalayan hospitality in Manali.',
      fullDescription:
        'Tree Valley by Terraa Hotels offers a calm mountain stay in Manali with valley-facing rooms, in-house dining, and easy access to Mall Road, Old Manali, and Solang Valley. Our team arranges local transfers and valley excursions on request.',
      address: 'Manali, Himachal Pradesh',
      phone: '',
      email: 'reservations@terraahotels.com',
      checkInTime: '12:00 PM',
      checkOutTime: '11:00 AM',
      startingPrice: null,
      sortOrder: 1,
      featured: true,
      status: 'PUBLISHED' as const,
      amenities: ['Free Wi-Fi', 'Free parking', 'Restaurant', 'Room service', 'Mountain views', 'Power backup', 'Heating', 'Hot water 24h', '24h front desk', 'Travel desk & cabs'],
      gettingThere: {
        air: 'Bhuntar Airport (Kullu) serves Manali. Ask our team on WhatsApp to arrange an airport transfer.',
        road: 'Overnight Volvo coaches and private cabs connect Delhi and Chandigarh to Manali.',
        rail: 'Nearest broad-gauge railhead is Chandigarh; continue by road through the Kullu Valley.',
      },
      nearby: ['Mall Road', 'Hadimba Devi Temple', 'Old Manali', 'Vashisht Hot Springs', 'Solang Valley', 'Atal Tunnel'],
      images: [
        { imageUrl: '/images/hotel-tree-valley.jpg', altText: 'Tree Valley by Terraa Hotels, Manali exterior', imageType: 'HERO', category: 'EXTERIOR' as const, sortOrder: 0 },
        { imageUrl: '/images/mood-room-valley-pavilion.jpg', altText: 'Mountain view room at Tree Valley, Manali', imageType: 'GALLERY', category: 'ROOMS' as const, sortOrder: 1 },
        { imageUrl: '/images/mood-hero-manali-peaks.jpg', altText: 'Snow peaks above Manali', imageType: 'GALLERY', category: 'VIEWS' as const, sortOrder: 2 },
        { imageUrl: '/images/mood-exp-royal-dining.jpg', altText: 'In-house dining setting', imageType: 'DINING', category: 'DINING' as const, sortOrder: 3 },
      ],
    },
    {
      name: 'Mountain Nest by Terraa Hotels',
      slug: 'mountain-nest-manali',
      destinationId: destMap['manali'],
      category: 'Hotel',
      city: 'Manali',
      state: 'Himachal Pradesh',
      shortDescription: 'Peaceful hillside retreat overlooking Manali orchards and peaks.',
      fullDescription:
        'Mountain Nest by Terraa Hotels is designed for unhurried mountain breaks in Manali. Enjoy warm timber-accented rooms, open views across the Kullu Valley, and attentive on-site hospitality.',
      address: 'Manali, Himachal Pradesh',
      phone: '',
      email: 'reservations@terraahotels.com',
      checkInTime: '12:00 PM',
      checkOutTime: '11:00 AM',
      startingPrice: null,
      sortOrder: 2,
      featured: true,
      status: 'PUBLISHED' as const,
      amenities: ['Free Wi-Fi', 'Free parking', 'Restaurant', 'Mountain views', 'Heating', 'Room service', '24h front desk'],
      images: [
        { imageUrl: '/images/hotel-mountain-nest.jpg', altText: 'Mountain Nest by Terraa Hotels, Manali', imageType: 'HERO', category: 'EXTERIOR' as const, sortOrder: 0 },
        { imageUrl: '/images/mood-room-valley-pavilion.jpg', altText: 'Mountain Nest guest room', imageType: 'GALLERY', category: 'ROOMS' as const, sortOrder: 1 },
      ],
    },
    {
      name: 'Royal Nest by Terraa Hotels',
      slug: 'royal-nest-manali',
      destinationId: destMap['manali'],
      category: 'Hotel',
      city: 'Manali',
      state: 'Himachal Pradesh',
      shortDescription: 'Comfortable mountain rooms and open terrace evenings in Manali.',
      fullDescription:
        'Royal Nest by Terraa Hotels pairs spacious family-friendly rooms with evening terrace views in Manali. Ideal for couples, families, and small groups exploring the Beas valley.',
      address: 'Manali, Himachal Pradesh',
      phone: '',
      email: 'reservations@terraahotels.com',
      checkInTime: '12:00 PM',
      checkOutTime: '11:00 AM',
      startingPrice: null,
      sortOrder: 3,
      featured: true,
      status: 'PUBLISHED' as const,
      amenities: ['Free Wi-Fi', 'Free parking', 'Restaurant', 'Terrace', 'Heating', 'Family rooms', '24h front desk'],
      images: [
        { imageUrl: '/images/hotel-royal-nest.jpg', altText: 'Royal Nest by Terraa Hotels, Manali', imageType: 'HERO', category: 'EXTERIOR' as const, sortOrder: 0 },
        { imageUrl: '/images/mood-room-heritage-suite.jpg', altText: 'Royal Nest suite interior', imageType: 'GALLERY', category: 'ROOMS' as const, sortOrder: 1 },
      ],
    },
    {
      name: 'The Mangalam by Terraa Hotels',
      slug: 'the-mangalam-tirthan-valley',
      destinationId: destMap['tirthan-valley'],
      category: 'Riverside stay',
      city: 'Tirthan Valley',
      state: 'Himachal Pradesh',
      shortDescription: 'A tranquil riverside stay beside the clear waters of Tirthan Valley.',
      fullDescription:
        'Set right by the Tirthan river and surrounded by forested valley hills, The Mangalam by Terraa Hotels is built for slow mornings, riverside walks, and peaceful evenings close to the Great Himalayan National Park.',
      address: 'Tirthan Valley, Kullu, Himachal Pradesh',
      phone: '',
      email: 'reservations@terraahotels.com',
      checkInTime: '12:00 PM',
      checkOutTime: '11:00 AM',
      startingPrice: null,
      sortOrder: 4,
      featured: true,
      status: 'PUBLISHED' as const,
      amenities: ['River access', 'Free Wi-Fi', 'Free parking', 'Restaurant', 'Garden / terrace', 'Bonfire (on request)', 'Mountain views'],
      images: [
        { imageUrl: '/images/hotel-mangalam.jpg', altText: 'The Mangalam by Terraa Hotels, Tirthan Valley', imageType: 'HERO', category: 'EXTERIOR' as const, sortOrder: 0 },
        { imageUrl: '/images/mood-hotel-coorg-estate.jpg', altText: 'Valley surroundings near The Mangalam', imageType: 'GALLERY', category: 'SURROUNDINGS' as const, sortOrder: 1 },
      ],
    },
    {
      name: 'Rudraksh Riverside Camping by Terraa Hotels',
      slug: 'rudraksh-riverside-camping-kasol',
      destinationId: destMap['kasol'],
      category: 'Camp',
      city: 'Kasol',
      state: 'Himachal Pradesh',
      shortDescription: 'Riverside pine-forest camping beside the Parvati river in Kasol.',
      fullDescription:
        'Rudraksh Riverside Camping by Terraa Hotels brings comfortable Swiss-style tents and riverside dining to the pine groves of Parvati Valley. Wake to the sound of the river and spend evenings beside the campfire.',
      address: 'Kasol, Parvati Valley, Himachal Pradesh',
      phone: '',
      email: 'reservations@terraahotels.com',
      checkInTime: '12:00 PM',
      checkOutTime: '11:00 AM',
      startingPrice: null,
      sortOrder: 5,
      featured: true,
      status: 'PUBLISHED' as const,
      amenities: ['River access', 'Campfire', 'Dining area', 'Parking', 'Mountain views', 'Power backup'],
      images: [
        { imageUrl: '/images/hotel-rudraksh.jpg', altText: 'Rudraksh Riverside Camping by Terraa Hotels, Kasol', imageType: 'HERO', category: 'EXTERIOR' as const, sortOrder: 0 },
      ],
    },
    {
      name: "Raja's Palace by Terraa Hotels",
      slug: 'rajas-palace-dharamshala',
      destinationId: destMap['dharamshala'],
      category: 'Hotel',
      city: 'Dharamshala',
      state: 'Himachal Pradesh',
      shortDescription: 'Welcoming mountain stay facing the Dhauladhar range in Dharamshala.',
      fullDescription:
        "Raja's Palace by Terraa Hotels offers comfortable rooms, warm Kangra hospitality, and convenient access to McLeod Ganj, monasteries, and Dhauladhar viewpoints.",
      address: 'Dharamshala, Kangra, Himachal Pradesh',
      phone: '',
      email: 'reservations@terraahotels.com',
      checkInTime: '12:00 PM',
      checkOutTime: '11:00 AM',
      startingPrice: null,
      sortOrder: 6,
      featured: true,
      status: 'PUBLISHED' as const,
      amenities: ['Free Wi-Fi', 'Free parking', 'Restaurant', 'Mountain views', 'Room service', '24h front desk'],
      images: [
        { imageUrl: '/images/hotel-rajas-palace.jpg', altText: "Raja's Palace by Terraa Hotels, Dharamshala", imageType: 'HERO', category: 'EXTERIOR' as const, sortOrder: 0 },
      ],
    },
    {
      name: 'Mist Wood by Terraa Hotels',
      slug: 'mist-wood-dalhousie',
      destinationId: destMap['dalhousie'],
      category: 'Hotel',
      city: 'Dalhousie',
      state: 'Himachal Pradesh',
      shortDescription: 'Deodar-framed rooms and quiet misty mornings in Dalhousie.',
      fullDescription:
        'Surrounded by tall cedar trees and cool Chamba breezes, Mist Wood by Terraa Hotels provides restful rooms, hearty dining, and easy drives to Khajjiar and Kalatop.',
      address: 'Dalhousie, Chamba, Himachal Pradesh',
      phone: '',
      email: 'reservations@terraahotels.com',
      checkInTime: '12:00 PM',
      checkOutTime: '11:00 AM',
      startingPrice: null,
      sortOrder: 7,
      featured: true,
      status: 'PUBLISHED' as const,
      amenities: ['Free Wi-Fi', 'Free parking', 'Restaurant', 'Mountain views', 'Heating', 'Room service'],
      images: [
        { imageUrl: '/images/hotel-mist-wood.jpg', altText: 'Mist Wood by Terraa Hotels, Dalhousie', imageType: 'HERO', category: 'EXTERIOR' as const, sortOrder: 0 },
      ],
    },
    {
      name: 'The Jade Mountain by Terraa Hotels',
      slug: 'the-jade-mountain-dalhousie',
      destinationId: destMap['dalhousie'],
      category: 'Hotel',
      city: 'Dalhousie',
      state: 'Himachal Pradesh',
      shortDescription: 'Panoramic valley vistas and serene hillside rooms in Dalhousie.',
      fullDescription:
        'The Jade Mountain by Terraa Hotels looks out over sweeping Chamba valley ridges, offering bright contemporary rooms, mountain dining, and warm personal care.',
      address: 'Dalhousie, Chamba, Himachal Pradesh',
      phone: '',
      email: 'reservations@terraahotels.com',
      checkInTime: '12:00 PM',
      checkOutTime: '11:00 AM',
      startingPrice: null,
      sortOrder: 8,
      featured: true,
      status: 'PUBLISHED' as const,
      amenities: ['Free Wi-Fi', 'Free parking', 'Restaurant', 'Mountain views', 'Heating', 'Family rooms'],
      images: [
        { imageUrl: '/images/hotel-jade-mountain.jpg', altText: 'The Jade Mountain by Terraa Hotels, Dalhousie', imageType: 'HERO', category: 'EXTERIOR' as const, sortOrder: 0 },
      ],
    },
  ];

  for (const h of hotelsSeed) {
    const { images, ...hotelData } = h;
    const saved = await prisma.hotel.upsert({
      where: { slug: hotelData.slug },
      update: hotelData,
      create: hotelData,
    });

    const existingImgCount = await prisma.hotelImage.count({ where: { hotelId: saved.id } });
    if (existingImgCount === 0) {
      await prisma.hotelImage.createMany({
        data: images.map((img) => ({ ...img, hotelId: saved.id })),
      });
    }
  }

  // 7. V4 Settings in WebsiteSetting (Section 2.5)
  const defaultSettings: Array<{ key: string; group: string; value: any }> = [
    { key: 'smtp.host', group: 'SMTP', value: process.env.SMTP_HOST || 'smtp.hostinger.com' },
    { key: 'smtp.port', group: 'SMTP', value: Number(process.env.SMTP_PORT || 465) },
    { key: 'smtp.secure', group: 'SMTP', value: true },
    { key: 'smtp.user', group: 'SMTP', value: process.env.SMTP_USER || '' },
    { key: 'smtp.passwordEnc', group: 'SMTP', value: '' },
    { key: 'smtp.fromName', group: 'SMTP', value: 'Terraa Hotels Reservations' },
    { key: 'smtp.fromEmail', group: 'SMTP', value: process.env.SMTP_USER || 'reservations@terraahotels.com' },
    { key: 'smtp.replyTo', group: 'SMTP', value: 'reservations@terraahotels.com' },
    { key: 'smtp.teamRecipients', group: 'SMTP', value: process.env.NOTIFICATION_ADMIN_EMAIL || 'reservations@terraahotels.com' },
    { key: 'notify.guestEmailEnabled', group: 'SMTP', value: true },
    { key: 'notify.teamEmailEnabled', group: 'SMTP', value: true },
    { key: 'notify.whatsappRedirectEnabled', group: 'SMTP', value: true },
    { key: 'whatsapp.defaultNumber', group: 'WHATSAPP', value: process.env.WHATSAPP_DEFAULT_NUMBER || '' },
    { key: 'whatsapp.routing', group: 'WHATSAPP', value: 'PER_HOTEL' },
    { key: 'whatsapp.afterSubmit', group: 'WHATSAPP', value: 'AUTO_OPEN' },
    { key: 'whatsapp.desktopMode', group: 'WHATSAPP', value: 'WEB' },
    {
      key: 'whatsapp.messageTemplate',
      group: 'WHATSAPP',
      value:
        'Hello Terraa Hotels, I would like to request a stay:\nHotel: {{hotel}}\nDates: {{check_in}} to {{check_out}} ({{nights}} nights)\nGuests: {{adults}} adults, {{children}} children, {{rooms}} room(s)\nName: {{name}}\nPhone: {{phone}}\nEmail: {{email}}\nRequest: {{request}}\nRef: {{ref}}',
    },
    { key: 'bookingForm.maxRooms', group: 'BOOKING_FORM', value: 6 },
    { key: 'bookingForm.maxGuestsPerRoom', group: 'BOOKING_FORM', value: 4 },
    { key: 'bookingForm.maxNights', group: 'BOOKING_FORM', value: 30 },
    { key: 'bookingForm.emailRequired', group: 'BOOKING_FORM', value: true },
    {
      key: 'bookingForm.consentText',
      group: 'BOOKING_FORM',
      value: 'By continuing you agree to be contacted about this request on email and WhatsApp. See our Privacy Policy.',
    },
    { key: 'bookingForm.turnstileEnabled', group: 'BOOKING_FORM', value: false },
    { key: 'bookingForm.duplicateWindowMinutes', group: 'BOOKING_FORM', value: 30 },
    { key: 'reviews.googleRating', group: 'REVIEWS', value: '' },
    { key: 'reviews.googleCount', group: 'REVIEWS', value: '' },
    { key: 'reviews.tripadvisorRating', group: 'REVIEWS', value: '' },
    { key: 'reviews.tripadvisorCount', group: 'REVIEWS', value: '' },
    { key: 'reviews.googleProfileUrl', group: 'REVIEWS', value: '' },
  ];

  for (const s of defaultSettings) {
    await prisma.websiteSetting.upsert({
      where: { settingKey: s.key },
      update: {},
      create: {
        settingKey: s.key,
        settingGroup: s.group,
        settingValue: s.value,
      },
    });
  }

  // Reservations WhatsApp from the final design (+91 99911 12941). Only fills an empty value; admin changes are kept.
  const waDefault = await prisma.websiteSetting.findUnique({ where: { settingKey: 'whatsapp.defaultNumber' } });
  if (waDefault && !String(waDefault.settingValue ?? '').trim()) {
    await prisma.websiteSetting.update({ where: { settingKey: 'whatsapp.defaultNumber' }, data: { settingValue: '919991112941' } });
  }

  // 8. Seed NotificationTemplate rows for BOOKING_REQUEST_GUEST & BOOKING_REQUEST_TEAM
  await prisma.notificationTemplate.upsert({
    where: { eventKey: 'BOOKING_REQUEST_GUEST' },
    update: {},
    create: {
      eventKey: 'BOOKING_REQUEST_GUEST',
      name: 'Guest Booking Request Received',
      subject: 'We have your request — {{hotel}}, {{check_in}} to {{check_out}} ({{ref}})',
      bodyHtml:
        '<p>Thank you, {{name}}.</p><p>We have received your booking request for <strong>{{hotel}}</strong> ({{check_in}} to {{check_out}}, {{nights}} night(s), {{adults}} adults, {{rooms}} room(s)). Our reservations team will confirm availability and your direct rate on WhatsApp or phone shortly.</p><p><em>This is a booking request, not a confirmed reservation. Your stay is confirmed only after our team confirms availability.</em></p>',
      enabled: true,
    },
  });

  await prisma.notificationTemplate.upsert({
    where: { eventKey: 'BOOKING_REQUEST_TEAM' },
    update: {},
    create: {
      eventKey: 'BOOKING_REQUEST_TEAM',
      name: 'Team Booking Request Alert',
      subject: 'New booking request · {{hotel}} · {{check_in}}–{{check_out}} · {{name}} ({{ref}})',
      bodyHtml:
        '<p>A guest has submitted a booking request from <strong>{{source_page}}</strong>.</p><p>Guest: {{name}} · {{phone}} · {{email}}<br/>Stay: {{hotel}} · {{check_in}} to {{check_out}} ({{nights}} nights) · {{adults}} adults, {{children}} children, {{rooms}} room(s)<br/>Special request: {{request}}</p><p>Reply on WhatsApp or call to confirm availability.</p>',
      enabled: true,
    },
  });

  // 9. Remove any legacy non-Himachal fake reviews so only real approved reviews appear
  await prisma.review.deleteMany({
    where: {
      hotel: {
        slug: { notIn: v4HotelSlugs },
      },
    },
  });

  // 10. Register design-reference hotel photos & logo mark in Media table
  const mediaSeed = [
    { filename: 'logo-mark.png', fileUrl: '/images/logo-mark.png', mimeType: 'image/png', altText: 'Terraa Hotels emblem', folder: 'brand' },
    { filename: 'hotel-tree-valley.jpg', fileUrl: '/images/hotel-tree-valley.jpg', mimeType: 'image/jpeg', altText: 'Tree Valley by Terraa Hotels, Manali', folder: 'hotels' },
    { filename: 'hotel-mountain-nest.jpg', fileUrl: '/images/hotel-mountain-nest.jpg', mimeType: 'image/jpeg', altText: 'Mountain Nest by Terraa Hotels, Manali', folder: 'hotels' },
    { filename: 'hotel-royal-nest.jpg', fileUrl: '/images/hotel-royal-nest.jpg', mimeType: 'image/jpeg', altText: 'Royal Nest by Terraa Hotels, Manali', folder: 'hotels' },
    { filename: 'hotel-mangalam.jpg', fileUrl: '/images/hotel-mangalam.jpg', mimeType: 'image/jpeg', altText: 'The Mangalam by Terraa Hotels, Tirthan Valley', folder: 'hotels' },
    { filename: 'hotel-rudraksh.jpg', fileUrl: '/images/hotel-rudraksh.jpg', mimeType: 'image/jpeg', altText: 'Rudraksh Riverside Camping by Terraa Hotels, Kasol', folder: 'hotels' },
    { filename: 'hotel-rajas-palace.jpg', fileUrl: '/images/hotel-rajas-palace.jpg', mimeType: 'image/jpeg', altText: "Raja's Palace by Terraa Hotels, Dharamshala", folder: 'hotels' },
    { filename: 'hotel-mist-wood.jpg', fileUrl: '/images/hotel-mist-wood.jpg', mimeType: 'image/jpeg', altText: 'Mist Wood by Terraa Hotels, Dalhousie', folder: 'hotels' },
    { filename: 'hotel-jade-mountain.jpg', fileUrl: '/images/hotel-jade-mountain.jpg', mimeType: 'image/jpeg', altText: 'The Jade Mountain by Terraa Hotels, Dalhousie', folder: 'hotels' },
  ];
  for (const m of mediaSeed) {
    const exists = await prisma.media.findFirst({ where: { fileUrl: m.fileUrl } });
    if (!exists) {
      await prisma.media.create({
        data: {
          filename: m.filename,
          originalName: m.filename,
          fileUrl: m.fileUrl,
          storageKey: `public${m.fileUrl}`,
          storageProvider: 'local',
          mimeType: m.mimeType,
          size: 85000,
          altText: m.altText,
          folder: m.folder,
          uploadedBy: adminUser.id,
        },
      });
    }
  }

  // 11. Seed default blog categories if empty
  const cats = [
    { name: 'Manali Guide', slug: 'manali-guide', sortOrder: 1 },
    { name: 'Dalhousie', slug: 'dalhousie', sortOrder: 2 },
    { name: 'Himachali Food', slug: 'himachali-food', sortOrder: 3 },
    { name: 'Travel Tips', slug: 'travel-tips', sortOrder: 4 },
  ];
  for (const c of cats) {
    await prisma.blogCategory.upsert({
      where: { slug: c.slug },
      update: {},
      create: c,
    });
  }

  // 12. Retire legacy pre-V4 sample content (India-wide portfolio, sample offers, test posts).
  //     Each step only touches records that still carry the old sample markers, so admin edits are kept.
  const LEGACY_TEXT = /Udaipur|Mewar|South Goa|Coorg|Rajasthan|across India/i;

  const navSetting = await prisma.websiteSetting.findUnique({ where: { settingKey: 'navigation' } });
  if (navSetting && LEGACY_TEXT.test(JSON.stringify(navSetting.settingValue))) {
    const nav = (navSetting.settingValue || {}) as Record<string, unknown>;
    await prisma.websiteSetting.update({
      where: { settingKey: 'navigation' },
      data: {
        settingValue: {
          ...nav,
          footerTagline: 'Mountain hotels, riverside stays and forest camps across Himachal Pradesh.',
        },
      },
    });
  }

  const seoSetting = await prisma.websiteSetting.findUnique({ where: { settingKey: 'seo_defaults' } });
  if (seoSetting && (LEGACY_TEXT.test(JSON.stringify(seoSetting.settingValue)) || /udaipur/i.test(JSON.stringify(seoSetting.settingValue)))) {
    await prisma.websiteSetting.update({
      where: { settingKey: 'seo_defaults' },
      data: {
        settingValue: {
          siteName: 'Terraa Hotels',
          defaultTitle: 'Terraa Hotels — Himalayan Stays Across Manali, Tirthan Valley, Kasol, Dharamshala & Dalhousie',
          titleSuffix: ' | Terraa Hotels',
          defaultDescription:
            'Eight hotels, riverside stays and forest camps across five destinations in Himachal Pradesh. Request your stay directly with the Terraa Hotels reservations team.',
          defaultOgImage: '/images/mood-hero-manali-peaks.jpg',
          robotsAllowAll: true,
        },
      },
    });
  }

  const homeCmsPage = await prisma.cmsPage.findUnique({ where: { slug: 'home' } });
  if (homeCmsPage && LEGACY_TEXT.test(JSON.stringify(homeCmsPage))) {
    // The V4 home page is built from hotels and destinations; only the footer newsletter block is read from here.
    await prisma.cmsPage.update({
      where: { slug: 'home' },
      data: {
        content: {
          newsletter: {
            heading: 'Where will you wake up next?',
            subtext: 'New stays, seasonal offers and mountain stories. No spam.',
          },
        },
        draftContent: Prisma.DbNull,
        seoTitle: null,
        seoDescription: null,
      },
    });
  }

  // Hero A design: move the footer newsletter copy off the old default (admin edits are kept).
  const homeForLetter = await prisma.cmsPage.findUnique({ where: { slug: 'home' } });
  const letter = (homeForLetter?.content as any)?.newsletter;
  if (homeForLetter && letter && letter.heading === 'Stay in the Loop') {
    await prisma.cmsPage.update({
      where: { slug: 'home' },
      data: {
        content: {
          ...(homeForLetter.content as any),
          newsletter: {
            ...letter,
            heading: 'Where will you wake up next?',
            subtext: 'New stays, seasonal offers and mountain stories. No spam.',
          },
        },
      },
    });
  }

  const publishedHotels = await prisma.hotel.findMany({
    where: { status: 'PUBLISHED', destination: { status: 'PUBLISHED' } },
    orderBy: { sortOrder: 'asc' },
    select: { destination: { select: { name: true } } },
  });
  const publishedHotelCount = publishedHotels.length;
  const destList = Array.from(new Set(publishedHotels.map((h) => h.destination!.name)))
    .join(', ')
    .replace(/, ([^,]*)$/, ' and $1');

  const aboutPage = await prisma.cmsPage.findUnique({ where: { slug: 'about' } });
  if (aboutPage && (LEGACY_TEXT.test(JSON.stringify(aboutPage)) || JSON.stringify(aboutPage).includes('its own on-site team'))) {
    await prisma.cmsPage.update({
      where: { slug: 'about' },
      data: {
        title: 'About Terraa Hotels',
        content: {
          eyebrow: 'OUR STORY',
          heading: 'About Terraa Hotels',
          intro: `Terraa Hotels runs ${publishedHotelCount} stays across ${destList} in Himachal Pradesh, from hotels in town to a riverside camp.`,
          sections: [
            {
              title: 'Book directly with our team',
              body: 'Send a stay request from any hotel page. Our reservations team checks availability and replies on WhatsApp or email with the best room and rate for your dates. Nothing is charged online.',
            },
            {
              title: 'Where we are',
              body: `Our properties are in ${destList}. Each hotel page lists its address, map, nearby places and how to get there by air, road and rail.`,
            },
          ],
        },
        draftContent: Prisma.DbNull,
      },
    });
  }

  const faqsPage = await prisma.cmsPage.findUnique({ where: { slug: 'faqs' } });
  if (faqsPage && LEGACY_TEXT.test(JSON.stringify(faqsPage))) {
    await prisma.cmsPage.update({
      where: { slug: 'faqs' },
      data: {
        title: 'Frequently Asked Questions',
        content: {
          items: [
            {
              category: 'Booking',
              question: 'Is my stay confirmed when I send a request?',
              answer:
                'No. Your request reaches our reservations team, who check availability and reply to confirm the room, rate and any payment details. Your stay is confirmed only when the team confirms it.',
            },
            {
              category: 'Booking',
              question: 'How quickly will you reply?',
              answer:
                'The team works through requests every day. If you continued on WhatsApp after submitting, you will get the reply in that chat; otherwise we reply by phone or email.',
            },
            {
              category: 'Booking',
              question: 'Do I pay anything on the website?',
              answer: 'No. Requests are free to send. Payment terms are shared by the reservations team when they confirm your stay.',
            },
            {
              category: 'Stay',
              question: 'What are the check-in and check-out times?',
              answer: 'Times are listed on each hotel page. Ask the team if you need an early check-in or late check-out and they will check for your dates.',
            },
            {
              category: 'Stay',
              question: 'What is the cancellation policy?',
              answer: 'Policies vary by hotel and season. The policy for your booking is shared in writing when the team confirms your stay.',
            },
          ],
        },
        draftContent: Prisma.DbNull,
      },
    });
  }

  // Experiences that belong to archived (pre-V4) hotels.
  await prisma.experience.updateMany({
    where: { status: 'PUBLISHED', hotel: { status: 'ARCHIVED' } },
    data: { status: 'ARCHIVED' },
  });

  // Sample promotions from the pre-V4 build were never real offers.
  await prisma.offer.updateMany({
    where: { slug: { in: ['linger-longer-fourth-night-complimentary', 'early-sojourn-direct-privilege'] } },
    data: { status: 'ARCHIVED' },
  });

  // Journal posts about destinations Terraa does not operate in, and posts left behind by old test runs.
  await prisma.blogPost.updateMany({
    where: {
      slug: {
        in: [
          'heirloom-kitchens-regional-indian-dining',
          'monsoon-in-western-ghats-coorg',
          'packing-planning-multi-climate-india-journeys',
        ],
      },
    },
    data: { status: 'ARCHIVED' },
  });
  await prisma.blogPost.deleteMany({
    where: { OR: [{ slug: { startsWith: 'winter-in-mewar-' } }, { slug: { startsWith: 'test-fixture-' } }] },
  });

  // 13. Terraa Journal: destination guides, food and travel planning posts (created once; admin edits are kept).
  const journalCreated = await seedJournal(prisma);
  if (journalCreated) console.log(`Journal: ${journalCreated} post(s) added.`);

  // 14. TEMPORARY test video: Terraa's own Royal Nest reel on Vimeo, used to check the video player end to end.
  //     It is the hotel's own footage, so it is labelled as such rather than as a guest review.
  //     Replace it with real guest reviews in Admin → Reviews, then hide or delete this one.
  const TEST_REEL_URL = 'https://player.vimeo.com/video/1253182252?h=3c6ea7f579&title=0&byline=0&portrait=0&dnt=1';
  // SAMPLE: the slider is filled with 12 copies of the same reel so the layout can be reviewed with real content.
  // Hide them (Reviews → toggle "Live" off) once real guest videos are added. The seed only tops the set up
  // to 12 when copies are missing, so hidden copies stay hidden; deleted copies come back on the next seed run.
  const SAMPLE_REEL_COUNT = 12;
  const existingReels = await prisma.videoReview.count({ where: { videoUrl: { startsWith: 'https://player.vimeo.com/video/1253182252' } } });
  if (existingReels < SAMPLE_REEL_COUNT) {
    const royalNest = await prisma.hotel.findUnique({ where: { slug: 'royal-nest-manali' }, select: { id: true } });
    for (let i = existingReels; i < SAMPLE_REEL_COUNT; i++) {
      await prisma.videoReview.create({
        data: {
          hotelId: royalNest?.id ?? null,
          guestName: 'Terraa Hotels',
          quote: 'A first look at Royal Nest, Manali.',
          sourceType: 'VIMEO',
          videoUrl: TEST_REEL_URL,
          posterUrl:
            'https://i.vimeocdn.com/video/2234535574-c6d7923b383054d5295d02256a0d500476975d162df4782ad88f36b273c59036-d_640?region=us',
          durationSec: 41,
          sortOrder: 90 + i,
          status: 'PUBLISHED',
          // Own footage: no third-party guest consent is involved.
          consentConfirmed: true,
        },
      });
    }
  }

  // Record which seed version this database has, so server.js re-runs the seed once after an update.
  const seedVersion = readFileSync(join(__dirname, 'seed-version.txt'), 'utf8').trim();
  await prisma.websiteSetting.upsert({
    where: { settingKey: 'system.seedVersion' },
    update: { settingValue: seedVersion },
    create: { settingKey: 'system.seedVersion', settingGroup: 'SYSTEM', settingValue: seedVersion },
  });

  console.log('Terraa Hotels V4 database seeded cleanly (5 destinations, 8 properties, settings & templates).');
  console.log('Primary admin:', adminUser.email);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
