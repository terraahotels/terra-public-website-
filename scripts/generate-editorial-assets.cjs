const fs = require('fs');
const path = require('path');

const outDir = path.resolve(__dirname, '..', 'public', 'images');
fs.mkdirSync(outDir, { recursive: true });

const scenes = [
  {
    file: 'hero-udaipur-palace.svg',
    c1: '#172A20',
    c2: '#2E4939',
    accent: '#D9B779',
    sun: '#E8CFA0',
    label: 'LAKE PICHOLA · UDAIPUR',
    motif: 'arch',
  },
  {
    file: 'hero-manali-peaks.svg',
    c1: '#1D2F2B',
    c2: '#435D56',
    accent: '#D9B779',
    sun: '#F4F0E8',
    label: 'KULLU VALLEY · HIMACHAL',
    motif: 'mountains',
  },
  {
    file: 'hero-goa-coast.svg',
    c1: '#1A3431',
    c2: '#3B645C',
    accent: '#D9B779',
    sun: '#ECC88A',
    label: 'SOUTH GOA · ARABIAN SEA',
    motif: 'waves',
  },
  {
    file: 'hotel-jaipur-courtyard.svg',
    c1: '#3C2720',
    c2: '#6E473B',
    accent: '#D9B779',
    sun: '#F2DEC0',
    label: 'AMER ROAD · JAIPUR',
    motif: 'arch',
  },
  {
    file: 'hotel-coorg-estate.svg',
    c1: '#172A20',
    c2: '#34523F',
    accent: '#D9B779',
    sun: '#DCE5D5',
    label: 'MADIKERI · COORG',
    motif: 'hills',
  },
  {
    file: 'hotel-rishikesh-ganga.svg',
    c1: '#1A302C',
    c2: '#395C55',
    accent: '#D9B779',
    sun: '#EFE8D8',
    label: 'TAPOVAN · RISHIKESH',
    motif: 'mountains',
  },
  {
    file: 'hotel-mumbai-colaba.svg',
    c1: '#1E2528',
    c2: '#38464C',
    accent: '#D9B779',
    sun: '#E7CFA1',
    label: 'COLABA · MUMBAI',
    motif: 'arch',
  },
  {
    file: 'room-heritage-suite.svg',
    c1: '#2C261F',
    c2: '#564A3C',
    accent: '#D9B779',
    sun: '#F4F0E8',
    label: 'ROYAL COURTYARD SUITE',
    motif: 'interior',
  },
  {
    file: 'room-valley-pavilion.svg',
    c1: '#233229',
    c2: '#465D4E',
    accent: '#D9B779',
    sun: '#F4F0E8',
    label: 'VALLEY VIEW PAVILION',
    motif: 'interior',
  },
  {
    file: 'room-sea-villa.svg',
    c1: '#1F3633',
    c2: '#3F6560',
    accent: '#D9B779',
    sun: '#F4F0E8',
    label: 'COASTAL POOL VILLA',
    motif: 'waves',
  },
  {
    file: 'exp-ayurveda-spa.svg',
    c1: '#22362B',
    c2: '#43604F',
    accent: '#D9B779',
    sun: '#EAE2D0',
    label: 'HOLISTIC AYURVEDA SANCTUARY',
    motif: 'arch',
  },
  {
    file: 'exp-royal-dining.svg',
    c1: '#2B211B',
    c2: '#554032',
    accent: '#D9B779',
    sun: '#ECD2A2',
    label: 'CANDLELIT COURTYARD DINING',
    motif: 'interior',
  },
  {
    file: 'exp-plantation-walk.svg',
    c1: '#182D21',
    c2: '#355B45',
    accent: '#D9B779',
    sun: '#E2E9DC',
    label: 'ESTATE COFFEE & SPICE TRAIL',
    motif: 'hills',
  },
  {
    file: 'blog-culinary-india.svg',
    c1: '#35241D',
    c2: '#634336',
    accent: '#D9B779',
    sun: '#F0D8AE',
    label: 'REGIONAL KITCHENS OF INDIA',
    motif: 'interior',
  },
  {
    file: 'blog-monsoon-coorg.svg',
    c1: '#162920',
    c2: '#2F5241',
    accent: '#D9B779',
    sun: '#DDE5DC',
    label: 'WESTERN GHATS IN MONSOON',
    motif: 'hills',
  },
  {
    file: 'blog-slow-travel.svg',
    c1: '#242F33',
    c2: '#445860',
    accent: '#D9B779',
    sun: '#EDE5D5',
    label: 'ART OF UNRUSHED JOURNEYS',
    motif: 'mountains',
  },
];

function renderMotif(m, accent, sun) {
  if (m === 'mountains') {
    return `
      <circle cx="1180" cy="260" r="95" fill="${sun}" fill-opacity="0.18"/>
      <polygon points="0,900 380,420 760,900" fill="#0F1B15" fill-opacity="0.45"/>
      <polygon points="420,900 880,340 1360,900" fill="#13231C" fill-opacity="0.58"/>
      <polygon points="880,900 1280,460 1600,900" fill="#0C1712" fill-opacity="0.65"/>
      <line x1="120" y1="780" x2="1480" y2="780" stroke="${accent}" stroke-opacity="0.28" stroke-width="1"/>
    `;
  }
  if (m === 'waves') {
    return `
      <circle cx="1120" cy="310" r="120" fill="${sun}" fill-opacity="0.22"/>
      <path d="M0,620 Q400,570 800,620 T1600,620 L1600,900 L0,900 Z" fill="#0E1E1C" fill-opacity="0.42"/>
      <path d="M0,710 Q400,670 800,710 T1600,710 L1600,900 L0,900 Z" fill="#0A1615" fill-opacity="0.55"/>
      <line x1="940" y1="620" x2="1300" y2="620" stroke="${accent}" stroke-opacity="0.4" stroke-width="1.5"/>
    `;
  }
  if (m === 'hills') {
    return `
      <circle cx="360" cy="250" r="85" fill="${sun}" fill-opacity="0.16"/>
      <path d="M0,660 C350,470 720,520 1100,650 C1320,720 1460,610 1600,580 L1600,900 L0,900 Z" fill="#102118" fill-opacity="0.5"/>
      <path d="M0,740 C420,640 880,760 1600,680 L1600,900 L0,900 Z" fill="#0B1710" fill-opacity="0.65"/>
    `;
  }
  if (m === 'interior') {
    return `
      <rect x="240" y="140" width="1120" height="620" fill="none" stroke="${accent}" stroke-opacity="0.25" stroke-width="1.5"/>
      <rect x="460" y="210" width="680" height="480" rx="340" fill="${sun}" fill-opacity="0.08" stroke="${accent}" stroke-opacity="0.32" stroke-width="1.2"/>
      <line x1="800" y1="210" x2="800" y2="690" stroke="${accent}" stroke-opacity="0.2" stroke-width="1"/>
      <line x1="460" y1="450" x2="1140" y2="450" stroke="${accent}" stroke-opacity="0.2" stroke-width="1"/>
    `;
  }
  return `
    <path d="M520,820 L520,420 A280,280 0 0,1 1080,420 L1080,820 Z" fill="${sun}" fill-opacity="0.09" stroke="${accent}" stroke-opacity="0.38" stroke-width="1.5"/>
    <path d="M580,820 L580,440 A220,220 0 0,1 1020,440 L1020,820 Z" fill="none" stroke="${accent}" stroke-opacity="0.22" stroke-width="1"/>
    <circle cx="800" cy="290" r="36" fill="${sun}" fill-opacity="0.18"/>
  `;
}

for (const s of scenes) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${s.c1}"/>
      <stop offset="55%" stop-color="${s.c2}"/>
      <stop offset="100%" stop-color="${s.c1}"/>
    </linearGradient>
    <radialGradient id="glow" cx="65%" cy="32%" r="60%">
      <stop offset="0%" stop-color="${s.sun}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${s.c1}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#bg)"/>
  <rect width="1600" height="900" fill="url(#glow)"/>
  ${renderMotif(s.motif, s.accent, s.sun)}
  <rect x="48" y="48" width="1504" height="804" fill="none" stroke="${s.accent}" stroke-opacity="0.2" stroke-width="1"/>
  <text x="96" y="812" fill="${s.accent}" fill-opacity="0.72" font-family="Georgia, serif" font-size="15" letter-spacing="5">${s.label}</text>
</svg>`;
  fs.writeFileSync(path.join(outDir, s.file), svg, 'utf8');
}

console.log(`Generated ${scenes.length} editorial hospitality SVG assets in public/images/`);
