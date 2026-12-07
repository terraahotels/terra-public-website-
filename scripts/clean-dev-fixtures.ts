import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Remove temporary E2E test-created hotel & blog fixtures from dev.db, or upgrade their images to .jpg
  const testHotels = await prisma.hotel.findMany({
    where: { slug: { startsWith: 'terraa-jaipur-bagh-' } },
  });

  // Keep at most one curated Terraa Amer Bagh, Jaipur with the real hotel-jaipur-courtyard.jpg photograph,
  // and remove duplicate timestamped E2E test runs!
  for (const th of testHotels) {
    await prisma.hotelImage.deleteMany({ where: { hotelId: th.id } });
    await prisma.hotel.delete({ where: { id: th.id } }).catch(async () => {
      await prisma.hotel.update({ where: { id: th.id }, data: { status: 'ARCHIVED' } });
    });
  }

  // Add a curated 5th property: Terraa Amer Bagh, Jaipur using our real hotel-jaipur-courtyard.jpg!
  const jaipur = await prisma.hotel.upsert({
    where: { slug: 'terraa-amer-bagh-jaipur' },
    update: {
      status: 'PUBLISHED',
      featured: true,
    },
    create: {
      name: 'Terraa Amer Bagh, Jaipur',
      slug: 'terraa-amer-bagh-jaipur',
      shortDescription:
        'A walled sandstone garden haveli beneath the Aravalli ramparts of Amer Fort with emerald plunge courtyards and royal Rajasthani kitchens.',
      fullDescription:
        'Set amidst quiet charbagh orchards along the historic Amer road, Terraa Amer Bagh restores 19th-century Jaipur lime-plaster arches and hand-carved sandstone colonnades into an intimate twenty-eight-suite sanctuary.',
      category: 'Heritage Palace',
      address: 'Amer Road, Kunda Heritage Precinct',
      city: 'Jaipur',
      state: 'Rajasthan',
      postalCode: '302028',
      country: 'India',
      phone: '+91 141 253 8800',
      whatsapp: '+91 98290 53800',
      email: 'jaipur@terraahotels.com',
      checkInTime: '14:00',
      checkOutTime: '11:00',
      startingPrice: '16200.00',
      featured: true,
      status: 'PUBLISHED',
      seoTitle: 'Terraa Amer Bagh, Jaipur — Luxury Heritage Courtyard Hotel',
      seoDescription:
        'Stay beneath Amer Fort in Jaipur at Terraa Amer Bagh. Restored sandstone courtyards, emerald plunge pool, and royal Rajasthani dining.',
      amenities: [
        'Charbagh Courtyard Pool',
        'Aravalli Fort Views',
        'Royal Rajasthani Dining',
        'Ayurveda Spa',
        'Private Chauffeur',
        'Complimentary Wi-Fi',
      ],
      dining: [
        {
          name: 'Baradari Pavilion',
          cuisine: 'Heirloom Dhundhar & Royal Rajputana',
          timings: '7:30 AM – 11:00 PM',
          description: 'Twelve-pillared marble pavilion serving slow-cooked heritage recipes overlooking the garden pool.',
        },
      ],
      policies: {
        cancellation: 'Free cancellation up to 72 hours prior to arrival.',
        childPolicy: 'Children under 6 stay complimentary.',
        petPolicy: 'Garden rooms welcome pets with advance notice.',
        idRequirement: 'Valid Government Photo ID required at check-in.',
      },
      faqs: [],
    },
  });

  await prisma.hotelImage.deleteMany({ where: { hotelId: jaipur.id } });
  await prisma.hotelImage.createMany({
    data: [
      {
        hotelId: jaipur.id,
        imageUrl: '/images/hotel-jaipur-courtyard.jpg',
        altText: 'Sandstone colonnade and emerald courtyard plunge pool at Terraa Amer Bagh, Jaipur',
        imageType: 'HERO',
        sortOrder: 0,
      },
      {
        hotelId: jaipur.id,
        imageUrl: '/images/room-heritage-suite.jpg',
        altText: 'Royal Heritage Suite at Terraa Amer Bagh',
        imageType: 'GALLERY',
        sortOrder: 1,
      },
      {
        hotelId: jaipur.id,
        imageUrl: '/images/exp-royal-dining.jpg',
        altText: 'Candlelit courtyard dining at Baradari Pavilion',
        imageType: 'DINING',
        sortOrder: 2,
      },
    ],
  });

  // Clean timestamped E2E test blog posts and ensure any remaining .svg URLs become .jpg
  await prisma.blogPost.deleteMany({
    where: { slug: { startsWith: 'winter-in-mewar-' } },
  });

  await prisma.media.deleteMany({
    where: { originalName: 'jaipur-bagh.svg' },
  });

  // Restore clean corporate phone if E2E test changed it
  const contact = await prisma.contactSetting.findFirst();
  if (contact && contact.corporatePhone === '+91 11 4999 8877') {
    await prisma.contactSetting.update({
      where: { id: contact.id },
      data: { corporatePhone: '+91 11 4180 7700' },
    });
  }

  const hotels = await prisma.hotel.findMany({
    where: { status: 'PUBLISHED' },
    include: { images: { orderBy: { sortOrder: 'asc' } } },
  });
  console.log(
    'Published Hotels Verified:',
    hotels.map((h) => `${h.name} -> ${h.images[0]?.imageUrl}`)
  );

  const blogs = await prisma.blogPost.findMany({ where: { status: 'PUBLISHED' } });
  console.log(
    'Published Blogs Verified:',
    blogs.map((b) => `${b.title} -> ${b.featuredImage}`)
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
