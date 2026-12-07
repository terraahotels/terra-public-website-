import type { PrismaClient } from '@prisma/client';

// Journal content for the Terraa Journal. Destination guides use well-known public information only:
// no invented hotel amenities, prices, awards or guest quotes. Hotels are mentioned by name and linked.
// Posts are created once (keyed by slug); later admin edits are never overwritten by re-running the seed.

export const JOURNAL_CATEGORIES = [
  { name: 'Destination Guides', slug: 'destination-guides', sortOrder: 0 },
  { name: 'Food & Culture', slug: 'food-and-culture', sortOrder: 5 },
  { name: 'Travel Tips', slug: 'travel-tips', sortOrder: 4 },
];

type SeedPost = {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  featuredImage: string;
  featuredImageAlt: string;
  category: string;
  destination?: string;
  tags: string[];
  readingTimeMinutes: number;
  featured?: boolean;
  publishAt: string;
  seoTitle: string;
  seoDescription: string;
  focusKeyword: string;
};

export const JOURNAL_POSTS: SeedPost[] = [
  {
    slug: 'dawn-over-kullu-valley-manali-guide',
    title: 'Dawn Over the Kullu Valley: An Unhurried Guide to Old Manali & Naggar',
    excerpt:
      'Beyond the busy Mall Road lies a quieter Himachal of kath-kuni timber temples, apple orchards and cedar forest trails.',
    content: `<p>When early light crests the Pir Panjal range, the Kullu Valley wakes in layers: first the glint of the snowfields, then woodsmoke above slate-roofed hamlets, and finally the rush of meltwater along the Beas.</p>
<h2>The architecture of warmth</h2>
<p>Traditional Himachali <em>kath-kuni</em> construction stacks interlocking deodar beams and dressed river stone, building walls that breathe through summer and hold heat through January snow. Walking from Old Manali toward Goshal, or across the river to Naggar Castle, shows how closely the buildings here belong to their terrain.</p>
<h2>When to travel</h2>
<p>Spring (late March to May) brings apple and cherry blossom across the valley floor, while October and November usually offer the clearest mountain views of the year.</p>
<h2>Where to stay</h2>
<p>Terraa Hotels has three stays in Manali: <a href="/hotels/tree-valley-manali">Tree Valley</a>, <a href="/hotels/mountain-nest-manali">Mountain Nest</a> and <a href="/hotels/royal-nest-manali">Royal Nest</a>.</p>`,
    featuredImage: '/images/mood-hero-manali-peaks.jpg',
    featuredImageAlt: 'Snow peaks above the Kullu Valley near Manali',
    category: 'destination-guides',
    destination: 'manali',
    tags: ['Manali', 'Slow Travel', 'Architecture'],
    readingTimeMinutes: 4,
    featured: true,
    publishAt: '2026-11-12T08:00:00.000Z',
    seoTitle: 'Unhurried Guide to Old Manali & the Kullu Valley | The Terraa Journal',
    seoDescription: 'Kath-kuni heritage, cedar forest walks and the quiet seasons in Old Manali and Naggar.',
    focusKeyword: 'Old Manali travel guide',
  },
  {
    slug: 'manali-through-the-seasons',
    title: 'Manali Through the Seasons: When to Go and What Each Month Brings',
    excerpt:
      'Blossom in spring, clear passes in summer, golden light in autumn and snow in winter. A month-by-month look at planning a Manali stay.',
    content: `<p>Manali sits at roughly 2,000 metres at the head of the Kullu Valley, and each season changes what you can do here. Picking the right month matters more than picking the right itinerary.</p>
<h2>March to May: blossom and long days</h2>
<p>Orchards around the valley flower in spring and the snowline retreats up the slopes. Days are mild and nights still cool. This is a good time for village walks around Old Manali, the cedar forest around the <strong>Hadimba Devi Temple</strong> (built in 1553) and the hot springs at <strong>Vashisht</strong>.</p>
<h2>June to mid-July: the high road opens</h2>
<p>Early summer is the busiest period. The <strong>Atal Tunnel</strong>, opened in 2020 beneath the Rohtang Pass, gives year-round road access to Sissu and the Lahaul valley, while <strong>Rohtang Pass</strong> itself usually opens in late spring. Vehicles going up to Rohtang need an online permit, so check the current rules before you set out.</p>
<h2>Mid-July to August: monsoon</h2>
<p>Heavy rain can cause landslides and road closures across Himachal. The valley turns very green, but leave buffer days in your plans and check road conditions each morning.</p>
<h2>September to November: clear skies</h2>
<p>After the rains the air clears and the views of the surrounding peaks are at their sharpest. Apple harvest runs through September and October. It is one of the calmest and most rewarding times to visit.</p>
<h2>December to February: snow</h2>
<p><strong>Solang Valley</strong> becomes the centre for snow play and beginner skiing, and the town is often dusted white. Pack proper winter layers and expect some higher roads to close after heavy snowfall.</p>
<h2>Staying with Terraa in Manali</h2>
<p>Choose between <a href="/hotels/tree-valley-manali">Tree Valley</a>, <a href="/hotels/mountain-nest-manali">Mountain Nest</a> and <a href="/hotels/royal-nest-manali">Royal Nest</a>. Send a booking request with your dates and our reservations team will come back to you with availability.</p>`,
    featuredImage: '/images/hotel-royal-nest.jpg',
    featuredImageAlt: 'Royal Nest by Terraa Hotels, Manali',
    category: 'destination-guides',
    destination: 'manali',
    tags: ['Manali', 'Seasons', 'Planning'],
    readingTimeMinutes: 5,
    publishAt: '2026-11-18T08:00:00.000Z',
    seoTitle: 'Best Time to Visit Manali: A Month-by-Month Guide | The Terraa Journal',
    seoDescription:
      'When to visit Manali: spring blossom, Atal Tunnel and Rohtang in summer, monsoon cautions, clear autumn skies and winter snow in Solang Valley.',
    focusKeyword: 'best time to visit Manali',
  },
  {
    slug: 'tirthan-valley-slow-guide',
    title: 'Tirthan Valley: A Slow Guide to Himachal’s Quiet River Valley',
    excerpt:
      'Trout streams, wooden villages and the edge of the Great Himalayan National Park. Why Tirthan rewards travellers who stay put for a few days.',
    content: `<p>Tirthan Valley follows the Tirthan river through the Banjar area of Kullu district. It has no big town and no mall road. Days here are built around the river, short walks between villages and long evenings outside.</p>
<h2>The Great Himalayan National Park</h2>
<p>The valley is one of the gateways to the <strong>Great Himalayan National Park</strong>, a UNESCO World Heritage Site since 2014. Day walks run along the river toward the park boundary, and longer treks go deeper into the protected area. Treks inside the park need a permit, arranged through the park office or a registered guide.</p>
<h2>Trout and the river</h2>
<p>The Tirthan is known for brown trout. Angling is regulated and needs a licence from the state fisheries department, and the river is closed to fishing during the breeding season. If you simply want to sit by the water, every bend of the valley has a quiet spot.</p>
<h2>Jibhi and Jalori Pass</h2>
<p>A short drive up the road, <strong>Jibhi</strong> has a small waterfall and traditional timber houses. Beyond it, <strong>Jalori Pass</strong> (around 3,100 metres) is the starting point for an easy forest walk to <strong>Serolsar Lake</strong> and a steeper climb to the ruins of Raghupur Fort. Jalori can close after heavy snow in winter.</p>
<h2>Getting there</h2>
<p>Most travellers come via Aut on the Chandigarh–Manali highway and turn off toward Banjar. The nearest airport is Bhuntar (Kullu). Mobile coverage is patchy in parts of the valley, so download maps before you arrive.</p>
<h2>Where to stay</h2>
<p><a href="/hotels/the-mangalam-tirthan-valley">The Mangalam by Terraa Hotels</a> is a riverside stay in the valley. Send a booking request and our team will confirm availability for your dates.</p>`,
    featuredImage: '/images/hotel-mangalam.jpg',
    featuredImageAlt: 'The Mangalam by Terraa Hotels, Tirthan Valley',
    category: 'destination-guides',
    destination: 'tirthan-valley',
    tags: ['Tirthan Valley', 'Great Himalayan National Park', 'Nature'],
    readingTimeMinutes: 5,
    publishAt: '2026-11-22T08:00:00.000Z',
    seoTitle: 'Tirthan Valley Travel Guide: GHNP, Trout & Jalori Pass | The Terraa Journal',
    seoDescription:
      'Plan a slow stay in Tirthan Valley: the Great Himalayan National Park, trout fishing rules, Jibhi, Jalori Pass and Serolsar Lake.',
    focusKeyword: 'Tirthan Valley travel guide',
  },
  {
    slug: 'kasol-and-the-parvati-valley',
    title: 'Kasol and the Parvati Valley: Rivers, Hot Springs and Mountain Villages',
    excerpt:
      'Pine forest on the Parvati river, the hot springs of Manikaran and village trails into the upper valley. A practical guide to Kasol.',
    content: `<p>Kasol lies on the banks of the Parvati river, in a valley that branches east from Bhuntar. It is a base for short walks, longer treks and simply sitting by the water under the pines.</p>
<h2>Manikaran</h2>
<p>A short drive up the valley, <strong>Manikaran</strong> is known for its hot springs and for the Gurudwara Manikaran Sahib, where a community kitchen (langar) serves visitors. Dress modestly and cover your head inside the gurudwara.</p>
<h2>Walks from Kasol</h2>
<p>Cross the footbridge to <strong>Chalal</strong> for an easy riverside walk through the forest. Further up the valley, villages such as <strong>Tosh</strong> and <strong>Pulga</strong> are reached by road and short climbs. The popular <strong>Kheerganga</strong> trek starts near Barshaini and ends at a meadow with a natural hot spring. It is a full day of walking each way for most people.</p>
<h2>Respecting the valley</h2>
<p>Parts of the valley have strong local customs. In <strong>Malana</strong>, for example, visitors are asked not to touch temple walls, houses or residents. Follow local signs, carry your rubbish back out and keep music low near villages.</p>
<h2>River safety</h2>
<p>The Parvati is fast and very cold, and water levels can rise quickly during the monsoon (July to August) or after rain upstream. Do not swim in the river, and stay well back from the banks when the water is high.</p>
<h2>Where to stay</h2>
<p><a href="/hotels/rudraksh-riverside-camping-kasol">Rudraksh Riverside Camping by Terraa Hotels</a> offers pine-forest camping beside the Parvati river. Send a booking request and our team will come back to you with availability.</p>`,
    featuredImage: '/images/hotel-rudraksh.jpg',
    featuredImageAlt: 'Rudraksh Riverside Camping by Terraa Hotels, Kasol',
    category: 'destination-guides',
    destination: 'kasol',
    tags: ['Kasol', 'Parvati Valley', 'Camping'],
    readingTimeMinutes: 5,
    publishAt: '2026-11-26T08:00:00.000Z',
    seoTitle: 'Kasol Travel Guide: Manikaran, Chalal & Kheerganga | The Terraa Journal',
    seoDescription:
      'A practical guide to Kasol and the Parvati Valley: Manikaran hot springs, Chalal walks, the Kheerganga trek, local customs and river safety.',
    focusKeyword: 'Kasol travel guide',
  },
  {
    slug: 'dharamshala-and-mcleod-ganj-guide',
    title: 'Dharamshala and McLeod Ganj: Monasteries, Tea Gardens and the Dhauladhar',
    excerpt:
      'Tibetan culture in McLeod Ganj, the Triund day hike, Kangra tea gardens and a cricket ground with a mountain backdrop.',
    content: `<p>Dharamshala spreads across a ridge below the <strong>Dhauladhar range</strong>, with Lower Dharamshala and the upper town of <strong>McLeod Ganj</strong> separated by a steep winding road. Each feels quite different, and a stay here usually mixes both.</p>
<h2>McLeod Ganj</h2>
<p>McLeod Ganj is home to the <strong>Tsuglagkhang Complex</strong>, which includes the main Tibetan temple and the residence of the Dalai Lama. Walk the <em>kora</em> path around the complex, and visit the Tibet Museum nearby. Cafés and small shops line the lanes around the main square.</p>
<h2>Bhagsu and Dharamkot</h2>
<p>A short walk from McLeod Ganj, the <strong>Bhagsunag Temple</strong> sits below a waterfall that is fullest after the monsoon. The village of <strong>Dharamkot</strong>, higher up the hill, is quieter and has good views over the Kangra Valley.</p>
<h2>Triund</h2>
<p>The <strong>Triund</strong> hike is the classic day walk from McLeod Ganj, climbing through oak and rhododendron forest to a grassy ridge facing the Dhauladhar. Start early, carry water and check the weather. Snow and storms make the upper section unsafe in winter.</p>
<h2>Beyond the hill</h2>
<p>The <strong>Norbulingka Institute</strong> near Sidhpur preserves Tibetan arts and crafts. The <strong>HPCA Stadium</strong> is one of the most photographed cricket grounds in India, and the Kangra tea gardens around Palampur are an easy day out. <strong>St. John in the Wilderness</strong>, a stone church in the deodar forest near Forsyth Ganj, dates from the 1850s.</p>
<h2>Where to stay</h2>
<p><a href="/hotels/rajas-palace-dharamshala">Raja’s Palace by Terraa Hotels</a> faces the Dhauladhar range. The nearest airport is Gaggal (Kangra). Send a booking request and our team will confirm availability for your dates.</p>`,
    featuredImage: '/images/hotel-rajas-palace.jpg',
    featuredImageAlt: 'Raja’s Palace by Terraa Hotels, Dharamshala',
    category: 'destination-guides',
    destination: 'dharamshala',
    tags: ['Dharamshala', 'McLeod Ganj', 'Triund'],
    readingTimeMinutes: 5,
    publishAt: '2026-11-30T08:00:00.000Z',
    seoTitle: 'Dharamshala & McLeod Ganj Travel Guide | The Terraa Journal',
    seoDescription:
      'Things to do in Dharamshala and McLeod Ganj: the Tsuglagkhang Complex, Bhagsu, Dharamkot, the Triund hike, Norbulingka and Kangra tea gardens.',
    focusKeyword: 'Dharamshala travel guide',
  },
  {
    slug: 'dalhousie-khajjiar-and-chamba',
    title: 'Dalhousie, Khajjiar and Chamba: Colonial Hills and Deodar Meadows',
    excerpt:
      'Old churches on five hills, the meadow at Khajjiar, the view from Dainkund and the temples and textiles of Chamba.',
    content: `<p>Dalhousie was established in the 1850s and named after Lord Dalhousie, then Governor-General of India. The town spreads across five hills in Chamba district, and its old churches, walking roads and deodar forest still set the pace.</p>
<h2>In town</h2>
<p>Walk between <strong>Gandhi Chowk</strong> and <strong>Subhash Chowk</strong> along the Mall, past <strong>St. John’s Church</strong> (1863) and <strong>St. Francis’ Church</strong>. <strong>Panchpula</strong>, a short drive away, is a picnic spot with small streams and waterfalls.</p>
<h2>Dainkund and Khajjiar</h2>
<p><strong>Dainkund Peak</strong>, the highest point near Dalhousie, is reached by a short walk to the small Pholani Devi temple, with views across the Pir Panjal and Dhauladhar ranges on a clear day. Continue to <strong>Khajjiar</strong>, a wide meadow ringed by deodar forest with a small lake and the Khajji Nag temple. The road passes through the <strong>Kalatop–Khajjiar Wildlife Sanctuary</strong>.</p>
<h2>A day in Chamba</h2>
<p>Chamba town, on the Ravi river, is known for the <strong>Lakshmi Narayan</strong> temple complex, the <strong>Bhuri Singh Museum</strong> and the embroidered <em>Chamba rumal</em>. Try <em>madra</em>, chickpeas or beans slow-cooked in yogurt, a dish closely tied to the region.</p>
<h2>Getting there</h2>
<p>The nearest major railway station is Pathankot. Gaggal (Kangra) is the nearest airport. Winter brings snow to the higher roads, so check conditions before driving to Dainkund or Khajjiar.</p>
<h2>Where to stay</h2>
<p>Terraa Hotels has two stays in Dalhousie: <a href="/hotels/mist-wood-dalhousie">Mist Wood</a> and <a href="/hotels/the-jade-mountain-dalhousie">The Jade Mountain</a>. Send a booking request and our team will confirm availability.</p>`,
    featuredImage: '/images/hotel-jade-mountain.jpg',
    featuredImageAlt: 'The Jade Mountain by Terraa Hotels, Dalhousie',
    category: 'destination-guides',
    destination: 'dalhousie',
    tags: ['Dalhousie', 'Khajjiar', 'Chamba'],
    readingTimeMinutes: 5,
    publishAt: '2026-12-03T08:00:00.000Z',
    seoTitle: 'Dalhousie Travel Guide: Khajjiar, Dainkund & Chamba | The Terraa Journal',
    seoDescription:
      'Plan a Dalhousie stay: colonial churches, Panchpula, the walk to Dainkund Peak, the Khajjiar meadow and a day in Chamba.',
    focusKeyword: 'Dalhousie travel guide',
  },
  {
    slug: 'himachali-food-dham-siddu-trout',
    title: 'Dham, Siddu and Trout: A Short Guide to Himachali Food',
    excerpt:
      'From the festive dham served on leaf plates to steamed siddu and river trout, the dishes worth looking for across Himachal Pradesh.',
    content: `<p>Himachali food changes from valley to valley, shaped by altitude, long winters and what grows on terraced fields. Here are the dishes worth asking for as you travel.</p>
<h2>Dham</h2>
<p><em>Dham</em> is the traditional feast of weddings and festivals. It is cooked by hereditary cooks known as <em>botis</em> and served in courses on leaf plates (<em>pattal</em>), usually to guests seated on the floor. Rice, dal, <em>rajma</em> and yogurt-based dishes are common, and each region, such as Kangra, Mandi and Chamba, has its own version.</p>
<h2>Siddu</h2>
<p>A Kullu favourite, <em>siddu</em> is a steamed wheat bun, often filled with a paste of poppy seeds or walnuts and eaten hot with ghee or green chutney. It is a good winter breakfast in Manali and the Kullu Valley.</p>
<h2>Madra and other yogurt dishes</h2>
<p><em>Madra</em>, chickpeas or beans slow-cooked in spiced yogurt, is closely tied to Chamba. Yogurt also anchors <em>chha gosht</em>, a lamb curry, and many of the dishes served at dham.</p>
<h2>Trout</h2>
<p>Rainbow and brown trout are raised in the cold streams of Kullu and Tirthan, and appear on menus across the region, often simply fried or grilled.</p>
<h2>Sweet things and breads</h2>
<p>Look out for <em>babru</em>, a fried bread stuffed with black gram, <em>mittha</em>, a sweet rice with dried fruit, and seasonal buckwheat dishes in the higher villages.</p>
<p>Dishes available at each Terraa stay vary. Ask our team when you send a booking request.</p>`,
    featuredImage: '/images/hotel-tree-valley.jpg',
    featuredImageAlt: 'Tree Valley by Terraa Hotels, Manali',
    category: 'food-and-culture',
    tags: ['Himachali Food', 'Culture', 'Dham'],
    readingTimeMinutes: 4,
    publishAt: '2026-12-05T08:00:00.000Z',
    seoTitle: 'Himachali Food Guide: Dham, Siddu, Madra & Trout | The Terraa Journal',
    seoDescription:
      'A short guide to Himachali food: the festive dham, Kullu siddu, Chamba madra, chha gosht, river trout and traditional sweets.',
    focusKeyword: 'Himachali food',
  },
  {
    slug: 'planning-a-multi-stop-himachal-trip',
    title: 'Planning a Multi-Stop Himachal Trip: Routes, Roads and Practical Notes',
    excerpt:
      'How to link Manali, Kasol, Tirthan, Dharamshala and Dalhousie in one journey, plus what to know about mountain roads, weather and packing.',
    content: `<p>Many guests combine two or three Himachal destinations in one trip. Distances look short on a map, but mountain roads are slow, so a good plan leaves room for the drive itself.</p>
<h2>Getting in</h2>
<ul>
<li><strong>By air:</strong> Bhuntar (Kullu) serves Manali, Kasol and Tirthan Valley. Gaggal (Kangra) serves Dharamshala and is the closest airport for Dalhousie. Chandigarh has more frequent flights and is a common starting point by road.</li>
<li><strong>By rail:</strong> Chandigarh and Pathankot are the main railheads, followed by a drive into the hills.</li>
<li><strong>By road:</strong> overnight buses run from Delhi to Manali and Dharamshala.</li>
</ul>
<h2>Two sample routes</h2>
<p><strong>The Kullu circuit (5–7 nights):</strong> Tirthan Valley, then Kasol in the Parvati Valley, ending in Manali. All three are reached from the Kullu side, so drives between them stay manageable.</p>
<p><strong>The Kangra and Chamba circuit (5–6 nights):</strong> Dharamshala and McLeod Ganj, then Dalhousie with a day trip to Khajjiar and Chamba.</p>
<p>Linking both circuits in one trip is possible, but allow a full travel day between Manali and Dharamshala.</p>
<h2>On mountain roads</h2>
<ul>
<li>Avoid driving unfamiliar roads after dark.</li>
<li>Uphill traffic generally has right of way on narrow stretches. Use your horn at blind bends.</li>
<li>Fill up when you can; fuel stations are fewer in the upper valleys.</li>
<li>During the monsoon (mid-July to August) and after heavy snow, check road status before setting out and keep a buffer day.</li>
</ul>
<h2>What to pack</h2>
<p>Layers work in every season: evenings are cool even in summer. Bring comfortable walking shoes, a rain jacket, sunscreen and some cash, since card machines and ATMs can be scarce in smaller villages. Mobile coverage is patchy in parts of Tirthan and the upper Parvati Valley.</p>
<h2>Booking more than one stay</h2>
<p>Terraa Hotels has eight stays across these five destinations. You can send one booking request per hotel, and our reservations team will help you line up the dates. A stay is only confirmed once our team confirms it with you.</p>`,
    featuredImage: '/images/hotel-mountain-nest.jpg',
    featuredImageAlt: 'Mountain Nest by Terraa Hotels, Manali',
    category: 'travel-tips',
    tags: ['Planning', 'Road Trip', 'Himachal'],
    readingTimeMinutes: 6,
    publishAt: '2026-12-06T08:00:00.000Z',
    seoTitle: 'Planning a Multi-Stop Himachal Trip: Routes & Tips | The Terraa Journal',
    seoDescription:
      'How to plan a Himachal Pradesh trip across Manali, Kasol, Tirthan Valley, Dharamshala and Dalhousie: airports, routes, mountain driving and packing.',
    focusKeyword: 'Himachal trip planning',
  },
];

export async function seedJournal(prisma: PrismaClient) {
  for (const c of JOURNAL_CATEGORIES) {
    await prisma.blogCategory.upsert({ where: { slug: c.slug }, update: {}, create: c });
  }
  const categories = await prisma.blogCategory.findMany({ select: { id: true, slug: true } });
  const destinations = await prisma.destination.findMany({ select: { id: true, slug: true } });
  const catId = (slug: string) => categories.find((c) => c.slug === slug)?.id ?? null;
  const destId = (slug?: string) => (slug ? destinations.find((d) => d.slug === slug)?.id ?? null : null);

  // The original Manali post used a lake-and-pavilion photo that is not from Himachal.
  await prisma.blogPost.updateMany({
    where: { slug: 'dawn-over-kullu-valley-manali-guide', featuredImage: '/images/blog-slow-travel.jpg' },
    data: { featuredImage: '/images/mood-hero-manali-peaks.jpg', featuredImageAlt: 'Snow peaks above the Kullu Valley near Manali' },
  });

  let created = 0;
  for (const p of JOURNAL_POSTS) {
    const exists = await prisma.blogPost.findUnique({ where: { slug: p.slug }, select: { id: true } });
    if (exists) continue;
    await prisma.blogPost.create({
      data: {
        slug: p.slug,
        title: p.title,
        excerpt: p.excerpt,
        content: p.content,
        featuredImage: p.featuredImage,
        featuredImageAlt: p.featuredImageAlt,
        authorName: 'Terraa Editorial',
        categoryId: catId(p.category),
        destinationId: destId(p.destination),
        tags: p.tags,
        readingTimeMinutes: p.readingTimeMinutes,
        featured: Boolean(p.featured),
        status: 'PUBLISHED',
        publishAt: new Date(p.publishAt),
        seoTitle: p.seoTitle,
        seoDescription: p.seoDescription,
        focusKeyword: p.focusKeyword,
      },
    });
    created += 1;
  }
  return created;
}
