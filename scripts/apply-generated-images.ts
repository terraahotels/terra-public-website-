import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const SVG_TO_PNG_MAP: Record<string, string> = {
  '/images/hero-udaipur-palace.svg': '/images/hero-udaipur-palace.jpg',
  '/images/hero-manali-peaks.svg': '/images/hero-manali-peaks.jpg',
  '/images/hero-goa-coast.svg': '/images/hero-goa-coast.jpg',
  '/images/hotel-coorg-estate.svg': '/images/hotel-coorg-estate.jpg',
  '/images/hotel-jaipur-courtyard.svg': '/images/hotel-jaipur-courtyard.jpg',
  '/images/room-heritage-suite.svg': '/images/room-heritage-suite.jpg',
  '/images/room-valley-pavilion.svg': '/images/room-valley-pavilion.jpg',
  '/images/room-sea-villa.svg': '/images/room-sea-villa.jpg',
  '/images/exp-royal-dining.svg': '/images/exp-royal-dining.jpg',
  '/images/exp-plantation-walk.svg': '/images/exp-plantation-walk.jpg',
  '/images/exp-ayurveda-spa.svg': '/images/exp-ayurveda-spa.jpg',
  '/images/blog-culinary-india.svg': '/images/blog-culinary-india.jpg',
  '/images/blog-monsoon-coorg.svg': '/images/blog-monsoon-coorg.jpg',
  '/images/blog-slow-travel.svg': '/images/blog-slow-travel.jpg',
  '/images/himalayan-mist.jpg': '/images/blog-slow-travel.jpg',
};

const MEDIA_CATALOG = [
  { file: 'hero-udaipur-palace.jpg', folder: 'hotels', altText: 'Terraa Mewar Haveli on Lake Pichola at twilight, Udaipur' },
  { file: 'hero-manali-peaks.jpg', folder: 'hotels', altText: 'Terraa Cedar Sanctuary overlooking snow-crowned Pir Panjal peaks, Manali' },
  { file: 'hero-goa-coast.jpg', folder: 'hotels', altText: 'Terraa Praia Palms coastal villas and lagoon pool, South Goa' },
  { file: 'hotel-coorg-estate.jpg', folder: 'hotels', altText: 'Terraa Rainforest Estate coffee plantation cottages in mist, Coorg' },
  { file: 'hotel-jaipur-courtyard.jpg', folder: 'hotels', altText: 'Restored Rajasthani sandstone courtyard and plunge pool' },
  { file: 'room-heritage-suite.jpg', folder: 'rooms', altText: 'Lakefront Jharokha Suite with four-poster bed, Udaipur' },
  { file: 'room-valley-pavilion.jpg', folder: 'rooms', altText: 'Cedar mountain chalet suite with Himalayan valley view, Manali' },
  { file: 'room-sea-villa.jpg', folder: 'rooms', altText: 'Coastal Plunge Pool Villa opening onto tropical garden, South Goa' },
  { file: 'exp-royal-dining.jpg', folder: 'hotels', altText: 'Candlelit Mewari courtyard fine dining beneath sandstone arches' },
  { file: 'exp-plantation-walk.jpg', folder: 'destinations', altText: 'Morning sunbeams and estate coffee tasting in Coorg' },
  { file: 'exp-ayurveda-spa.jpg', folder: 'hotels', altText: 'Holistic Ayurveda wellness pavilion in lush courtyard' },
  { file: 'blog-culinary-india.jpg', folder: 'blogs', altText: 'Regional Indian culinary heritage in brass and clay vessels' },
  { file: 'blog-monsoon-coorg.jpg', folder: 'blogs', altText: 'Western Ghats emerald hills in monsoon mist, Coorg' },
  { file: 'blog-slow-travel.jpg', folder: 'blogs', altText: 'Morning wooden boat crossing mirror-still Indian lake at dawn' },
];

function mapUrl(url?: string | null): string | null | undefined {
  if (!url) return url;
  return SVG_TO_PNG_MAP[url] || url;
}

async function main() {
  // 1. Update Destinations
  const destinations = await prisma.destination.findMany();
  for (const d of destinations) {
    const nextImg = mapUrl(d.heroImage);
    if (nextImg && nextImg !== d.heroImage) {
      await prisma.destination.update({ where: { id: d.id }, data: { heroImage: nextImg } });
    }
  }

  // 2. Update Hotel Images & Hotel OG Images
  const hotelImages = await prisma.hotelImage.findMany();
  for (const img of hotelImages) {
    const nextImg = mapUrl(img.imageUrl);
    if (nextImg && nextImg !== img.imageUrl) {
      await prisma.hotelImage.update({ where: { id: img.id }, data: { imageUrl: nextImg } });
    }
  }

  // Give South Goa & Coorg additional gallery variety so every hotel detail gallery looks lush
  const goa = await prisma.hotel.findUnique({ where: { slug: 'terraa-praia-palms-south-goa' }, include: { images: true } });
  if (goa && goa.images.length < 3) {
    await prisma.hotelImage.create({
      data: {
        hotelId: goa.id,
        imageUrl: '/images/exp-ayurveda-spa.jpg',
        altText: 'Ayurveda & Wellness Sanctuary at Terraa Praia Palms',
        imageType: 'GALLERY',
        sortOrder: 2,
      },
    });
  }

  const coorg = await prisma.hotel.findUnique({ where: { slug: 'terraa-rainforest-estate-coorg' }, include: { images: true } });
  if (coorg && coorg.images.length < 3) {
    await prisma.hotelImage.create({
      data: {
        hotelId: coorg.id,
        imageUrl: '/images/blog-monsoon-coorg.jpg',
        altText: 'Western Ghats rainforest valley view at Terraa Coorg',
        imageType: 'GALLERY',
        sortOrder: 2,
      },
    });
  }

  // 3. Update Room Images
  const roomImages = await prisma.roomImage.findMany();
  for (const img of roomImages) {
    const nextImg = mapUrl(img.imageUrl);
    if (nextImg && nextImg !== img.imageUrl) {
      await prisma.roomImage.update({ where: { id: img.id }, data: { imageUrl: nextImg } });
    }
  }

  // 4. Update Offers & Experiences
  const offers = await prisma.offer.findMany();
  for (const o of offers) {
    const nextImg = mapUrl(o.image);
    if (nextImg && nextImg !== o.image) {
      await prisma.offer.update({ where: { id: o.id }, data: { image: nextImg } });
    }
  }

  const exps = await prisma.experience.findMany();
  for (const ex of exps) {
    const nextImg = mapUrl(ex.image);
    if (nextImg && nextImg !== ex.image) {
      await prisma.experience.update({ where: { id: ex.id }, data: { image: nextImg } });
    }
  }

  // 5. Update Blog Posts
  const blogs = await prisma.blogPost.findMany();
  for (const b of blogs) {
    const nextImg = mapUrl(b.featuredImage);
    const nextOg = mapUrl(b.ogImage);
    if ((nextImg && nextImg !== b.featuredImage) || nextOg !== b.ogImage) {
      await prisma.blogPost.update({
        where: { id: b.id },
        data: {
          featuredImage: nextImg || b.featuredImage,
          ogImage: nextOg ?? null,
        },
      });
    }
  }

  // 6. Update Homepage CMS Hero Slides & SEO Defaults
  const homeCms = await prisma.cmsPage.findUnique({ where: { slug: 'home' } });
  if (homeCms && homeCms.content && typeof homeCms.content === 'object') {
    const contentObj = JSON.parse(JSON.stringify(homeCms.content));
    if (Array.isArray(contentObj.heroSlides)) {
      contentObj.heroSlides = contentObj.heroSlides.map((s: any) => ({
        ...s,
        image: mapUrl(s.image) || s.image,
      }));
    }
    await prisma.cmsPage.update({
      where: { slug: 'home' },
      data: { content: contentObj },
    });
  }

  const seoDefaults = await prisma.websiteSetting.findUnique({ where: { settingKey: 'seo_defaults' } });
  if (seoDefaults && seoDefaults.settingValue && typeof seoDefaults.settingValue === 'object') {
    const val = JSON.parse(JSON.stringify(seoDefaults.settingValue));
    val.defaultOgImage = '/images/hero-udaipur-palace.jpg';
    await prisma.websiteSetting.update({
      where: { settingKey: 'seo_defaults' },
      data: { settingValue: val },
    });
  }

  // 7. Register all generated images in Media Library table
  const publicImagesDir = path.resolve(process.cwd(), 'public', 'images');
  for (const item of MEDIA_CATALOG) {
    const fullPath = path.join(publicImagesDir, item.file);
    if (!fs.existsSync(fullPath)) continue;
    const stat = fs.statSync(fullPath);
    const fileUrl = `/images/${item.file}`;

    const existing = await prisma.media.findFirst({ where: { fileUrl } });
    if (!existing) {
      await prisma.media.create({
        data: {
          filename: item.file,
          originalName: item.file,
          fileUrl,
          storageKey: `public/${item.file}`,
          storageProvider: 'local',
          mimeType: 'image/jpeg',
          size: stat.size,
          altText: item.altText,
          folder: item.folder,
        },
      });
    }
  }

  console.log('Successfully applied all generated photography across database & Media Library.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
