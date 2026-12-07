const fs = require('fs');
const path = require('path');

const artifactDir = 'C:\\Users\\Asus\\.gemini\\antigravity\\brain\\00790a3b-e552-4f5a-b995-1ccc1f086b7a';
const publicImagesDir = path.resolve(__dirname, '..', 'public', 'images');
fs.mkdirSync(publicImagesDir, { recursive: true });

const mapping = [
  ['hero_udaipur_palace_1796453082918.jpg', 'hero-udaipur-palace.jpg'],
  ['hero_manali_peaks_1796453093065.jpg', 'hero-manali-peaks.jpg'],
  ['hero_goa_coast_1796453103747.jpg', 'hero-goa-coast.jpg'],
  ['hotel_coorg_estate_1796453114056.jpg', 'hotel-coorg-estate.jpg'],
  ['hotel_jaipur_courtyard_1796453124223.jpg', 'hotel-jaipur-courtyard.jpg'],
  ['room_heritage_suite_1796453084169.jpg', 'room-heritage-suite.jpg'],
  ['room_valley_pavilion_1796453095202.jpg', 'room-valley-pavilion.jpg'],
  ['room_sea_villa_1796453107059.jpg', 'room-sea-villa.jpg'],
  ['exp_royal_dining_1796453117543.jpg', 'exp-royal-dining.jpg'],
  ['exp_ayurveda_spa_1796453078827.jpg', 'exp-ayurveda-spa.jpg'],
  ['blog_culinary_india_1796453089757.jpg', 'blog-culinary-india.jpg'],
  ['blog_monsoon_coorg_1796453102529.jpg', 'blog-monsoon-coorg.jpg'],
  ['blog_slow_travel_1796453114319.jpg', 'blog-slow-travel.jpg'],
];

async function run() {
  for (const [srcName, destName] of mapping) {
    const srcPath = path.join(artifactDir, srcName);
    const destPath = path.join(publicImagesDir, destName);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Missing generated image: ${srcPath}`);
    }
    fs.copyFileSync(srcPath, destPath);
    console.log(`Copied ${destName} (${Math.round(fs.statSync(destPath).size / 1024)} KB)`);
  }

  // Create distinct warm estate crop for exp-plantation-walk.jpg from blog_monsoon_coorg / hotel_coorg_estate
  const coorgSrc = path.join(artifactDir, 'blog_monsoon_coorg_1796453102529.jpg');
  const walkDest = path.join(publicImagesDir, 'exp-plantation-walk.jpg');
  try {
    const sharp = require('sharp');
    const meta = await sharp(coorgSrc).metadata();
    const w = meta.width || 1280;
    const h = meta.height || 720;
    await sharp(coorgSrc)
      .extract({
        left: Math.round(w * 0.08),
        top: Math.round(h * 0.08),
        width: Math.round(w * 0.84),
        height: Math.round(h * 0.84),
      })
      .resize(w, h)
      .modulate({ brightness: 1.06, saturation: 1.12 })
      .jpeg({ quality: 88 })
      .toFile(walkDest);
    console.log(`Generated cropped estate trail exp-plantation-walk.jpg (${Math.round(fs.statSync(walkDest).size / 1024)} KB)`);
  } catch {
    fs.copyFileSync(coorgSrc, walkDest);
    console.log('Copied fallback exp-plantation-walk.jpg');
  }

  // Update /images/*.png references in source & scripts to /images/*.jpg
  const filesToUpdate = [
    'prisma/seed.ts',
    'scripts/apply-generated-images.ts',
    'src/server/routes/hotels.routes.ts',
    'src/server/services/booking.service.ts',
    'src/server/ssr/preload.ts',
    'src/client/components/SharedWidgets.tsx',
    'src/client/pages/HomePage.tsx',
    'src/client/pages/HotelDetailPage.tsx',
    'src/admin/modules/PropertyAndInventoryModules.tsx',
    'src/admin/modules/CmsAndSystemModules.tsx',
  ];

  for (const rel of filesToUpdate) {
    const fp = path.resolve(__dirname, '..', rel);
    let txt = fs.readFileSync(fp, 'utf8');
    txt = txt
      .replace(/\/images\/([a-z0-9-]+)\.png/g, '/images/$1.jpg')
      .replace(/([a-z0-9-]+)\.png/g, (m, base) =>
        base.startsWith('hero-') || base.startsWith('hotel-') || base.startsWith('room-') || base.startsWith('exp-') || base.startsWith('blog-')
          ? `${base}.jpg`
          : m
      )
      .replace(/mimeType:\s*'image\/png'/g, "mimeType: 'image/jpeg'");
    fs.writeFileSync(fp, txt, 'utf8');
  }
  console.log('Updated all image paths to high-resolution .jpg assets.');
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
