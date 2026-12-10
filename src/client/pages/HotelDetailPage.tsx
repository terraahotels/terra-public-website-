import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { BookingWidget } from '../components/BookingWidget';
import { formatInr } from '../components/SharedWidgets';
import { VideoReviewsSlider } from '../components/VideoReviewsSlider';
import { WrittenReviews } from '../components/WrittenReviews';
import { useSiteData } from '../context/SiteDataContext';

/**
 * Hotel detail — design-reference/pages/HotelDetail.dc.html.
 * Every value shown comes from the hotel record; empty fields hide their block.
 */

const CATEGORY_ORDER = ['EXTERIOR', 'ROOMS', 'DINING', 'VIEWS', 'SURROUNDINGS', 'WELLNESS'] as const;
const CATEGORY_LABEL: Record<string, string> = {
  ALL: 'All',
  EXTERIOR: 'Exterior',
  ROOMS: 'Rooms',
  DINING: 'Dining',
  VIEWS: 'Views',
  SURROUNDINGS: 'Surroundings',
  WELLNESS: 'Wellness',
};

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const SECTION_TABS = [
  { id: 'overview', name: 'OVERVIEW' },
  { id: 'gallery', name: 'GALLERY' },
  { id: 'rooms', name: 'ROOMS' },
  { id: 'amenities', name: 'AMENITIES' },
  { id: 'dining', name: 'DINING' },
  { id: 'location', name: 'LOCATION' },
  { id: 'reviews', name: 'REVIEWS' },
  { id: 'downloads', name: 'DOWNLOADS' },
  { id: 'policies', name: 'POLICIES' },
];

const AMENITY_GROUPS: Array<{ title: string; test: RegExp }> = [
  { title: 'ESSENTIALS', test: /wi-?fi|parking|power|heating|hot water|lift|elevator|air/i },
  { title: 'FOOD & DRINK', test: /restaurant|dining|room service|breakfast|kitchen|cafe|bar|bonfire|campfire/i },
  { title: 'SERVICES', test: /desk|cab|travel|laundry|concierge|transfer|doctor|housekeeping/i },
  { title: 'OUTDOORS & VIEWS', test: /view|river|garden|terrace|lawn|camp|trek|balcony|pet/i },
];

const HIGHLIGHT_ICONS = {
  pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  key: 'M3 21l7-7M14 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM6 18l2 2',
  bed: 'M3 18V8M3 14h18v4M21 18v-6a3 3 0 0 0-3-3h-7v5',
  chat: 'M3 21l1.6-4.8A8.5 8.5 0 1 1 8 19.7z',
};

function shortName(name: string): string {
  return String(name || '').replace(/\s+by Terraa Hotels$/i, '');
}

function splitDisplayName(name: string): { lead: string; last: string } {
  const s = shortName(name).trim();
  const idx = s.lastIndexOf(' ');
  if (idx <= 0) return { lead: '', last: s };
  return { lead: s.slice(0, idx), last: s.slice(idx + 1) };
}

function groupAmenities(list: string[]) {
  const used = new Set<string>();
  const groups = AMENITY_GROUPS.map((g) => {
    const items = list.filter((a) => !used.has(a) && g.test.test(a));
    items.forEach((i) => used.add(i));
    return { title: g.title, items };
  });
  const rest = list.filter((a) => !used.has(a));
  if (rest.length) groups.push({ title: 'MORE', items: rest });
  return groups.filter((g) => g.items.length > 0);
}

type GalleryImage = { imageUrl: string; altText?: string; caption?: string; category?: string };

// ---------------------------------------------------------------------------
// Full-screen lightbox: single + grid view, counter, captions, thumbnails,
// ← → keys, swipe, Escape, focus trap, category filter
// ---------------------------------------------------------------------------
function Lightbox({
  title,
  images,
  startIndex,
  startCategory,
  onClose,
}: {
  title: string;
  images: GalleryImage[];
  startIndex: number;
  startCategory: string;
  onClose: () => void;
}) {
  const [cat, setCat] = useState(startCategory);
  const [idx, setIdx] = useState(startIndex);
  const [grid, setGrid] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const cats = useMemo(() => {
    const present = new Set(images.map((i) => i.category || 'EXTERIOR'));
    return ['ALL', ...CATEGORY_ORDER.filter((c) => present.has(c))];
  }, [images]);
  const list = useMemo(
    () => (cat === 'ALL' ? images : images.filter((i) => (i.category || 'EXTERIOR') === cat)),
    [images, cat]
  );
  const safeIdx = list.length ? Math.min(idx, list.length - 1) : 0;
  const cur = list[safeIdx];

  const prev = useCallback(() => setIdx((i) => (list.length ? (i - 1 + list.length) % list.length : 0)), [list.length]);
  const next = useCallback(() => setIdx((i) => (list.length ? (i + 1) % list.length : 0)), [list.length]);

  useEffect(() => {
    returnFocus.current = document.activeElement as HTMLElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    boxRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      returnFocus.current?.focus?.();
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowRight' && !grid) {
      next();
    } else if (e.key === 'ArrowLeft' && !grid) {
      prev();
    } else if (e.key === 'Tab' && boxRef.current) {
      const f = Array.from(boxRef.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
      if (!f.length) return;
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === boxRef.current)) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
        e.preventDefault();
        f[0].focus();
      }
    }
  };

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${title} photo gallery`}
      tabIndex={-1}
      className="hd-lb"
      onKeyDown={onKeyDown}
      onTouchStart={(e) => {
        touchX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchX.current === null || grid) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchX.current;
        if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
        touchX.current = null;
      }}
    >
      <div className="hd-lb__top">
        <span className="serif hd-lb__title">{title}</span>
        {cats.length > 2 && (
          <div role="group" aria-label="Photo categories" className="hd-lb__cats">
            {cats.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cat === c}
                className={cat === c ? 'is-on' : ''}
                onClick={() => {
                  setCat(c);
                  setIdx(0);
                }}
              >
                {CATEGORY_LABEL[c].toUpperCase()}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="hd-lb__tool" aria-pressed={grid} onClick={() => setGrid((g) => !g)}>
          {grid ? 'SINGLE VIEW' : 'GRID VIEW'}
        </button>
        <button type="button" className="hd-lb__tool" aria-label="Close gallery" onClick={onClose}>
          CLOSE
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E6BE55" strokeWidth="1.4" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
      </div>

      {!grid && cur && (
        <>
          <div className="hd-lb__stage">
            <img src={cur.imageUrl} alt={cur.altText || cur.caption || title} />
            {list.length > 1 && (
              <>
                <button type="button" className="hd-lb__nav hd-lb__nav--prev" aria-label="Previous photo" onClick={prev}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <path d="M15 6l-6 6 6 6" />
                  </svg>
                </button>
                <button type="button" className="hd-lb__nav hd-lb__nav--next" aria-label="Next photo" onClick={next}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              </>
            )}
          </div>
          <div className="hd-lb__meta">
            <span className="hd-lb__count" aria-live="polite">
              {safeIdx + 1} / {list.length}
            </span>
            <span className="hd-lb__cap">{cur.caption || cur.altText}</span>
            <span className="hd-lb__hint hide-md">← → keys · swipe on mobile</span>
          </div>
          {list.length > 1 && (
            <div className="hd-lb__thumbs">
              {list.map((p, i) => (
                <button
                  key={`${p.imageUrl}-${i}`}
                  type="button"
                  aria-label={`Show photo ${i + 1}`}
                  aria-current={i === safeIdx ? 'true' : undefined}
                  className={i === safeIdx ? 'is-on' : ''}
                  onClick={() => setIdx(i)}
                >
                  <img className="img" src={p.imageUrl} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {grid && (
        <div className="hd-lb__grid">
          {list.map((p, i) => (
            <button
              key={`${p.imageUrl}-${i}`}
              type="button"
              onClick={() => {
                setIdx(i);
                setGrid(false);
              }}
            >
              <img className="img" src={p.imageUrl} alt={p.altText || ''} loading="lazy" />
              {(p.caption || p.altText) && <span>{p.caption || p.altText}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export function HotelDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const isPreviewQuery = searchParams.get('preview') === 'true';

  const { initialData, openBookingDrawer } = useSiteData();
  const preloaded = initialData?.hotelDetail?.slug === slug ? initialData.hotelDetail : null;

  const [hotel, setHotel] = useState<any>(preloaded);
  const [videoReviews, setVideoReviews] = useState<any[]>(preloaded?.videoReviews || []);
  const [loading, setLoading] = useState(!preloaded);
  const [notFound, setNotFound] = useState(false);

  const [galleryCat, setGalleryCat] = useState('ALL');
  const [lightbox, setLightbox] = useState<{ index: number; category: string } | null>(null);
  const [moreAbout, setMoreAbout] = useState(false);
  const [allAmenities, setAllAmenities] = useState(false);
  const [openRoom, setOpenRoom] = useState<string | null>(null);
  const [pickedRoom, setPickedRoom] = useState<string>('');
  const [way, setWay] = useState<string>('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    if (preloaded && !isPreviewQuery) {
      setHotel(preloaded);
      setVideoReviews(preloaded.videoReviews || []);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setNotFound(false);
    fetch(`/api/v1/hotels/${encodeURIComponent(slug || '')}${isPreviewQuery ? '?preview=true' : ''}`)
      .then((r) => {
        if (r.status === 404) {
          if (alive) setNotFound(true);
          return null;
        }
        return r.json();
      })
      .then((res) => {
        if (!alive || !res) return;
        if (res.success && res.data) {
          setHotel(res.data);
          if (Array.isArray(res.data.videoReviews)) setVideoReviews(res.data.videoReviews);
        }
      })
      .catch(() => {
        if (alive) setNotFound(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    fetch(`/api/v1/video-reviews?hotelSlug=${encodeURIComponent(slug || '')}`)
      .then((r) => r.json())
      .then((res) => {
        if (alive && res.success && Array.isArray(res.data)) setVideoReviews(res.data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [slug, isPreviewQuery]); // eslint-disable-line react-hooks/exhaustive-deps

  const images: GalleryImage[] = useMemo(() => {
    if (!hotel) return [];
    const imgs = Array.isArray(hotel.images) ? hotel.images : [];
    if (imgs.length > 0) return imgs;
    return [{ imageUrl: hotel.heroImage || '/images/hotel-tree-valley.jpg', altText: hotel.name, category: 'EXTERIOR' }];
  }, [hotel]);

  const galleryCats = useMemo(() => {
    const counts = new Map<string, number>();
    images.forEach((i) => counts.set(i.category || 'EXTERIOR', (counts.get(i.category || 'EXTERIOR') || 0) + 1));
    return [
      { key: 'ALL', n: images.length },
      ...CATEGORY_ORDER.filter((c) => counts.has(c)).map((c) => ({ key: c, n: counts.get(c) || 0 })),
    ];
  }, [images]);

  const galleryList = galleryCat === 'ALL' ? images : images.filter((i) => (i.category || 'EXTERIOR') === galleryCat);

  // Highlight the section currently in view
  useEffect(() => {
    if (!hotel || typeof IntersectionObserver === 'undefined') return;
    const els = SECTION_TABS.map((t) => document.getElementById(t.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActiveTab(vis[0].target.id);
      },
      { rootMargin: '-140px 0px -60% 0px' }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [hotel]);

  if (loading) {
    return (
      <div className="hd">
        <SiteHeader />
        <div className="hd-sec" style={{ textAlign: 'center', color: '#6B6B63', paddingBottom: '112px' }}>
          Loading hotel details…
        </div>
        <SiteFooter />
      </div>
    );
  }

  if (notFound || !hotel) {
    return (
      <div className="hd">
        <SiteHeader />
        <div className="hd-sec" style={{ textAlign: 'center', paddingBottom: '112px' }}>
          <p className="lbl">HOTEL NOT FOUND</p>
          <h1 className="serif hd-h2" style={{ marginBottom: '24px' }}>
            We could not find this hotel.
          </h1>
          <Link to="/hotels" className="btn-crimson">
            Browse all Terraa hotels
          </Link>
        </div>
        <SiteFooter />
      </div>
    );
  }

  const isComingSoon = hotel.status === 'COMING_SOON';
  const amenities: string[] = Array.isArray(hotel.amenities) ? hotel.amenities : [];
  const amenityGroups = groupAmenities(allAmenities ? amenities : amenities.slice(0, 12));
  const rooms: any[] = Array.isArray(hotel.rooms) ? hotel.rooms : [];
  const dining: any[] = Array.isArray(hotel.dining) ? hotel.dining : [];
  const experiences: any[] = Array.isArray(hotel.experiences) ? hotel.experiences : [];
  const downloads: any[] = Array.isArray(hotel.downloads) ? hotel.downloads : [];
  const faqs: any[] = Array.isArray(hotel.faqs) ? hotel.faqs : [];
  const reviews: any[] = Array.isArray(hotel.reviews) ? hotel.reviews : [];
  const similar: any[] = Array.isArray(hotel.similarHotels) ? hotel.similarHotels : [];
  const policies = hotel.policies || {};
  const gettingThere = hotel.gettingThere && typeof hotel.gettingThere === 'object' ? hotel.gettingThere : null;
  const ways = gettingThere
    ? (['air', 'road', 'rail'] as const).filter((k) => gettingThere[k]).map((k) => ({ key: k, name: k === 'air' ? 'BY AIR' : k === 'road' ? 'BY ROAD' : 'BY RAIL', text: String(gettingThere[k]) }))
    : [];
  const activeWay = ways.find((w) => w.key === way) || ways[0];
  const nearby: any[] = Array.isArray(hotel.nearby) ? hotel.nearby : [];
  const destName = hotel.destination?.name || hotel.city;
  const place = [destName, hotel.state].filter(Boolean).join(' · ').toUpperCase();
  const { lead, last } = splitDisplayName(hotel.h1Title || hotel.name);
  const rating = hotel.verifiedRating ? Number(hotel.verifiedRating) : null;
  const reviewCount = Number(hotel.verifiedReviewCount || 0);
  const ratingDist = [5, 4, 3, 2, 1].map((s) => ({ s, n: reviews.filter((r) => Math.round(Number(r.rating)) === s).length }));
  const paragraphs = String(hotel.fullDescription || '').split(/\n{2,}|\r?\n/).filter((p) => p.trim());
  const hasOwnFilm = videoReviews.some((v) => v.hotel?.slug === hotel.slug || v.hotelId === hotel.id);
  const lat = hotel.latitude != null && hotel.latitude !== '' ? Number(hotel.latitude) : null;
  const lng = hotel.longitude != null && hotel.longitude !== '' ? Number(hotel.longitude) : null;
  const mapQuery = lat !== null && lng !== null ? `${lat},${lng}` : `${shortName(hotel.name)}, ${hotel.city}, ${hotel.state}`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapQuery)}`;

  const facts = [
    { k: 'CHECK-IN', v: hotel.checkInTime },
    { k: 'CHECK-OUT', v: hotel.checkOutTime },
    { k: 'DESTINATION', v: destName },
    { k: 'TYPE', v: hotel.category },
    { k: 'ROOM TYPES', v: rooms.length ? String(rooms.length) : '' },
    { k: 'FROM', v: hotel.startingPrice && !isComingSoon ? `${formatInr(hotel.startingPrice)} / night` : '' },
  ].filter((f) => f.v);

  const highlights = [
    { icon: HIGHLIGHT_ICONS.pin, t: destName, s: hotel.state },
    hotel.checkInTime ? { icon: HIGHLIGHT_ICONS.clock, t: `Check-in ${hotel.checkInTime}`, s: hotel.checkOutTime ? `Check-out ${hotel.checkOutTime}` : '' } : null,
    rooms.length ? { icon: HIGHLIGHT_ICONS.bed, t: `${rooms.length} room ${rooms.length === 1 ? 'type' : 'types'}`, s: 'Choose below' } : null,
    { icon: HIGHLIGHT_ICONS.chat, t: 'Book direct', s: 'Confirmed by our team' },
  ].filter(Boolean) as Array<{ icon: string; t: string; s: string }>;

  const policyRows = [
    { k: 'Check-in', v: hotel.checkInTime },
    { k: 'Check-out', v: hotel.checkOutTime },
    { k: 'Cancellation', v: policies.cancellation },
    { k: 'Children', v: policies.childPolicy },
    { k: 'Pets', v: policies.petPolicy },
    { k: 'ID proof', v: policies.idRequirement },
  ].filter((p) => p.v);

  const openGallery = (index = 0, category = 'ALL') => setLightbox({ index, category });

  const bookRoom = (roomName?: string) =>
    openBookingDrawer({
      hotelSlug: hotel.slug,
      hotelId: hotel.id,
      hotelName: hotel.name,
      roomName,
      sourcePage: 'HOTEL_DETAIL',
      prefillMessage: roomName ? `Room preference: ${roomName}` : undefined,
    });

  const visibleTabs = SECTION_TABS.filter((t) => {
    if (t.id === 'rooms') return rooms.length > 0;
    if (t.id === 'amenities') return amenities.length > 0;
    if (t.id === 'dining') return dining.length > 0 || experiences.length > 0;
    if (t.id === 'reviews') return reviews.length > 0 || videoReviews.length > 0;
    if (t.id === 'downloads') return downloads.length > 0;
    if (t.id === 'policies') return policyRows.length > 0 || faqs.length > 0;
    return true;
  });

  const mosaic = galleryList.slice(0, 5);

  return (
    <div className="hd">
      <SiteHeader solid={false} />

      {/* HERO */}
      <section className="hd-hero" aria-label={hotel.name}>
        <button type="button" className="hd-zoom hd-hero__bg" aria-label="Open photo gallery" onClick={() => openGallery(0)}>
          <img className="img" src={images[0]?.imageUrl} alt={images[0]?.altText || hotel.name} {...{ fetchpriority: 'high' }} />
        </button>
        <div className="hd-hero__shade" />
        <div className="hd-hero__txt pad">
          <div>
            <p className="hd-crumbs">
              <Link to="/">Home</Link> / <Link to="/hotels">Hotels</Link> / {shortName(hotel.name)}
            </p>
            <p className="hd-hero__place">{place}</p>
            <h1 className="serif hd-hero__h1">
              {lead ? `${lead} ` : ''}
              <em>{last}</em>
            </h1>
            <p className="hd-hero__by">
              BY TERRAA HOTELS
              {rating && reviewCount > 0 ? ` · ★ ${rating.toFixed(1)} · ${reviewCount} VERIFIED ${reviewCount === 1 ? 'REVIEW' : 'REVIEWS'}` : ''}
              {isComingSoon ? ' · OPENING SOON' : ''}
            </p>
          </div>
          <div className="hd-hero__btns">
            <button type="button" onClick={() => openGallery(0)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" />
                <rect x="14" y="3" width="7" height="7" />
                <rect x="3" y="14" width="7" height="7" />
                <rect x="14" y="14" width="7" height="7" />
              </svg>
              VIEW ALL {images.length} {images.length === 1 ? 'PHOTO' : 'PHOTOS'}
            </button>
            {hasOwnFilm && (
              <a href="#guest-films">
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M7 4l14 8-14 8z" fill="currentColor" />
                </svg>
                WATCH FILM
              </a>
            )}
          </div>
        </div>
        {!isComingSoon && (
          <div className="hd-hero__bar hide-md">
            <BookingWidget layout="bar" tone="dark" drop="up" sourcePage="HOTEL_DETAIL" defaultHotelSlug={hotel.slug} defaultHotelId={hotel.id} />
          </div>
        )}
      </section>

      {/* STICKY IN-PAGE NAV */}
      <nav aria-label="On this page" className="hd-tabs">
        <div className="pad hd-tabs__in">
          {visibleTabs.map((t) => (
            <a key={t.id} href={`#${t.id}`} aria-current={activeTab === t.id ? 'true' : undefined} className={activeTab === t.id ? 'is-on' : ''}>
              {t.name}
            </a>
          ))}
          {!isComingSoon && (
            <button type="button" className="hd-tabs__book hide-md" onClick={() => bookRoom()}>
              BOOK NOW
            </button>
          )}
        </div>
      </nav>

      {/* OVERVIEW */}
      <section id="overview" className="hd-sec">
        <div className="hd-hl">
          {highlights.map((h) => (
            <div key={h.t} className="hd-hl__item">
              <span className="hd-hl__icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#A8262C" strokeWidth="1.3" aria-hidden="true">
                  <path d={h.icon} />
                </svg>
              </span>
              <span>
                <span className="hd-hl__t">{h.t}</span>
                {h.s && <span className="hd-hl__s">{h.s}</span>}
              </span>
            </div>
          ))}
        </div>
        <div className="hd-over">
          <div>
            <p className="lbl">THE HOTEL</p>
            <h2 className="serif hd-h2">
              {hotel.shortDescription ? hotel.shortDescription.replace(/\.$/, '') : shortName(hotel.name)}
              <em>.</em>
            </h2>
            {paragraphs.slice(0, 1).map((p, i) => (
              <p key={i} className="hd-p">
                {p}
              </p>
            ))}
            {moreAbout &&
              paragraphs.slice(1).map((p, i) => (
                <p key={i} className="hd-p">
                  {p}
                </p>
              ))}
            {paragraphs.length > 1 && (
              <button type="button" className="ul hd-btnlink" onClick={() => setMoreAbout((v) => !v)} aria-expanded={moreAbout}>
                {moreAbout ? 'READ LESS' : 'READ MORE'}
              </button>
            )}
          </div>
          {facts.length > 0 && (
            <div>
              <p className="lbl">AT A GLANCE</p>
              <dl className="hd-facts">
                {facts.map((f) => (
                  <div key={f.k}>
                    <dt>{f.k}</dt>
                    <dd className="serif">{f.v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </section>

      {/* GALLERY */}
      <section id="gallery" className="hd-sec">
        <div className="hd-head">
          <div>
            <p className="lbl">GALLERY</p>
            <h2 className="serif hd-h2">
              See it <em>before you arrive.</em>
            </h2>
          </div>
          {galleryCats.length > 2 && (
            <div role="group" aria-label="Photo categories" className="hd-chips">
              {galleryCats.map((c) => (
                <button key={c.key} type="button" aria-pressed={galleryCat === c.key} className={galleryCat === c.key ? 'is-on' : ''} onClick={() => setGalleryCat(c.key)}>
                  {CATEGORY_LABEL[c.key].toUpperCase()} <span>{c.n}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={`hd-mos hd-mos--${Math.min(mosaic.length, 5)}`}>
          {mosaic.map((m, i) => (
            <div key={`${m.imageUrl}-${i}`} className="hd-mos__cell">
              <button type="button" className="hd-zoom" aria-label={`Open photo: ${m.altText || hotel.name}`} onClick={() => openGallery(i, galleryCat)}>
                <img className="img" src={m.imageUrl} alt={m.altText || hotel.name} loading="lazy" decoding="async" />
              </button>
              {i === mosaic.length - 1 && galleryList.length > mosaic.length && (
                <button type="button" className="hd-mos__more" onClick={() => openGallery(i, galleryCat)}>
                  + {galleryList.length - mosaic.length} MORE PHOTOS
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ROOMS */}
      {rooms.length > 0 && (
        <section id="rooms" className="hd-rooms">
          <div className="pad hd-wrap">
            <div className="hd-head">
              <div>
                <p className="hd-k">ROOMS &amp; SUITES</p>
                <h2 className="serif hd-h2 hd-h2--light">
                  Choose your <em>room.</em>
                </h2>
              </div>
              {pickedRoom && (
                <p className="hd-rooms__picked">
                  Selected: <strong>{pickedRoom}</strong>
                </p>
              )}
            </div>
            <div className="hd-rooms__list">
              {rooms.map((r, i) => {
                const open = openRoom === r.id;
                const roomImgs: GalleryImage[] = (r.images || []).map((x: any) => ({ ...x, category: 'ROOMS' }));
                const meal = Array.isArray(r.mealPlans) && r.mealPlans.length ? r.mealPlans.join(' / ') : '';
                return (
                  <article key={r.id} className="hd-room">
                    <div className="hd-room__row">
                      <div className="hd-room__img">
                        <button
                          type="button"
                          className="hd-zoom"
                          aria-label={`Open ${r.name} photos`}
                          onClick={() => {
                            const at = images.findIndex((im) => im.imageUrl === roomImgs[0]?.imageUrl);
                            openGallery(at >= 0 ? at : 0, at >= 0 ? 'ALL' : 'ROOMS');
                          }}
                        >
                          <img className="img" src={roomImgs[0]?.imageUrl || images.find((im) => im.category === 'ROOMS')?.imageUrl || images[0]?.imageUrl} alt={r.name} loading="lazy" />
                        </button>
                      </div>
                      <div className="hd-room__body">
                        <p className="hd-room__n">{String(i + 1).padStart(2, '0')}</p>
                        <h3 className="serif">{r.name}</h3>
                        <div className="hd-room__facts">
                          {r.roomSize && <span>⌂ {r.roomSize}</span>}
                          {r.bedType && <span>☾ {r.bedType}</span>}
                          {r.maxOccupancy && <span>✦ Sleeps {r.maxOccupancy}</span>}
                        </div>
                        {(meal || r.cancellationPolicy) && <p className="hd-room__meal">{[meal, r.cancellationPolicy].filter(Boolean).join(' · ')}</p>}
                        {(Array.isArray(r.amenities) && r.amenities.length > 0) || r.description ? (
                          <button type="button" className="hd-room__toggle" aria-expanded={open} onClick={() => setOpenRoom(open ? null : r.id)}>
                            {open ? 'HIDE ROOM DETAILS −' : 'ROOM DETAILS & AMENITIES +'}
                          </button>
                        ) : null}
                        <div className="hd-room__foot">
                          {r.baseRate && Number(r.baseRate) > 0 && !isComingSoon ? (
                            <span className="serif hd-room__rate">
                              {formatInr(r.baseRate)} <span>/ night + taxes</span>
                            </span>
                          ) : (
                            <span className="hd-room__ask">Rate confirmed by our team</span>
                          )}
                          {!isComingSoon && (
                            <button
                              type="button"
                              className={`hd-room__pick ${pickedRoom === r.name ? 'is-on' : ''}`}
                              onClick={() => {
                                setPickedRoom(r.name);
                                bookRoom(r.name);
                              }}
                            >
                              {pickedRoom === r.name ? 'SELECTED ✓' : 'SELECT ROOM'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    {open && (
                      <div className="hd-room__more">
                        {r.description && (
                          <div>
                            <p className="hd-k">ABOUT THE ROOM</p>
                            <div>{r.description}</div>
                          </div>
                        )}
                        {Array.isArray(r.amenities) && r.amenities.length > 0 && (
                          <div>
                            <p className="hd-k">IN THE ROOM</p>
                            <div>{r.amenities.join(' · ')}</div>
                          </div>
                        )}
                        <div>
                          <p className="hd-k">GOOD TO KNOW</p>
                          <div>Up to {r.maxAdults} adults{r.maxChildren ? ` and ${r.maxChildren} children` : ''}.</div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
            {!isComingSoon && (
              <div className="hd-rooms__cta">
                <button type="button" onClick={() => bookRoom(pickedRoom || undefined)}>
                  CONTINUE TO BOOK →
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* AMENITIES */}
      {amenities.length > 0 && (
        <section id="amenities" className="hd-sec">
          <div className="hd-head">
            <div>
              <p className="lbl">AMENITIES</p>
              <h2 className="serif hd-h2">
                Everything <em>you'll need.</em>
              </h2>
            </div>
            {amenities.length > 12 && (
              <button type="button" className="ul hd-btnlink" onClick={() => setAllAmenities((v) => !v)} aria-expanded={allAmenities}>
                {allAmenities ? 'SHOW FEWER' : `SHOW ALL ${amenities.length}`}
              </button>
            )}
          </div>
          <div className="hd-amen">
            {amenityGroups.map((g) => (
              <div key={g.title}>
                <p className="hd-k hd-k--dark">{g.title}</p>
                {g.items.map((a) => (
                  <div key={a} className="hd-chk">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#A8262C" strokeWidth="2" aria-hidden="true">
                      <path d="M5 12l4.5 4.5L19 7" />
                    </svg>
                    {a}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* DINING & EXPERIENCES */}
      {(dining.length > 0 || experiences.length > 0) && (
        <section id="dining" className="hd-sec">
          <div className="hd-dine">
            {dining.slice(0, experiences.length ? 1 : 2).map((d, i) => (
              <article key={`d-${i}`} className="hd-dine__card">
                <div className="hd-dine__img">
                  <img className="img" src={d.image || images.find((im) => im.category === 'DINING')?.imageUrl || images[0]?.imageUrl} alt={d.name} loading="lazy" />
                </div>
                <div className="hd-dine__body">
                  <p className="lbl">DINING</p>
                  <h3 className="serif">{d.name}</h3>
                  {d.description && <p className="hd-p">{d.description}</p>}
                  {(d.cuisine || d.timings) && <p className="hd-dine__meta">{[d.cuisine, d.timings].filter(Boolean).join(' · ')}</p>}
                </div>
              </article>
            ))}
            {experiences.slice(0, dining.length ? 1 : 2).map((e) => (
              <article key={e.id} className="hd-dine__card">
                <div className="hd-dine__img">
                  <img className="img" src={e.image || images.find((im) => im.category === 'VIEWS')?.imageUrl || images[0]?.imageUrl} alt={e.imageAlt || e.title} loading="lazy" />
                </div>
                <div className="hd-dine__body">
                  <p className="lbl">EXPERIENCES</p>
                  <h3 className="serif">{e.title}</h3>
                  {e.shortDescription && <p className="hd-p">{e.shortDescription}</p>}
                  <Link className="ul" to="/experiences">
                    ALL EXPERIENCES
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* LOCATION */}
      <section id="location" className="hd-sec">
        <div className="hd-loc">
          <div className="hd-loc__map">
            <iframe
              title={`Map showing ${shortName(hotel.name)}, ${hotel.city}`}
              src={`https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
          <div>
            <p className="lbl">LOCATION</p>
            <h2 className="serif hd-h2">
              In the heart <em>of {hotel.city}.</em>
            </h2>
            <p className="hd-p">
              {[hotel.address, hotel.postalCode].filter(Boolean).join(' ')} ·{' '}
              <a href={directionsUrl} target="_blank" rel="noopener noreferrer">
                Get directions
              </a>
            </p>
            {ways.length > 0 && (
              <>
                <div role="tablist" aria-label="Getting there" className="hd-ways">
                  {ways.map((w) => (
                    <button
                      key={w.key}
                      type="button"
                      role="tab"
                      aria-selected={activeWay?.key === w.key}
                      className={activeWay?.key === w.key ? 'is-on' : ''}
                      onClick={() => setWay(w.key)}
                    >
                      {w.name}
                    </button>
                  ))}
                </div>
                <p className="hd-p" role="tabpanel">
                  {activeWay?.text}
                </p>
              </>
            )}
            {nearby.length > 0 && (
              <>
                <p className="hd-k hd-k--dark">NEARBY</p>
                <ul className="hd-near">
                  {nearby.map((n: any, i: number) => (
                    <li key={i}>
                      <span>{typeof n === 'string' ? n : n.name}</span>
                      {typeof n === 'object' && n.distance && <span className="hd-near__d">{n.distance}</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      </section>

      {/* REVIEWS */}
      <div id="reviews">
        {rating && reviewCount > 0 && (
          <section className="hd-sec">
            <div className="hd-rate">
              <div className="hd-rate__big">
                <p className="lbl">GUEST RATING</p>
                <p className="serif hd-rate__n">{rating.toFixed(1)}</p>
                <p className="hd-rate__c">
                  From {reviewCount} verified {reviewCount === 1 ? 'review' : 'reviews'}
                </p>
              </div>
              <div className="hd-rate__bars">
                {ratingDist.map((d) => (
                  <div key={d.s}>
                    <div className="hd-rate__row">
                      <span>{d.s} ★</span>
                      <span>{d.n}</span>
                    </div>
                    <div className="hd-rate__track">
                      <span style={{ width: reviews.length ? `${(d.n / reviews.length) * 100}%` : '0%' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
        <div id="guest-films">
          <VideoReviewsSlider videos={videoReviews} />
        </div>
        <WrittenReviews reviews={reviews} showExternalBadges={false} />
      </div>

      {/* WHY BOOK DIRECT */}
      <section className="hd-direct">
        <div className="pad hd-wrap">
          <p className="lbl">WHY BOOK DIRECT WITH TERRAA</p>
          <div className="hd-direct__grid">
            <div>
              <p className="serif">Talk to the hotel</p>
              <p>Your request goes straight to our team on WhatsApp — no call centre.</p>
            </div>
            <div>
              <p className="serif">Requests noted</p>
              <p>Early arrival, room preference or celebrations — written on your booking.</p>
            </div>
            <div>
              <p className="serif">Direct offers</p>
              <p>Seasonal and long-stay offers for guests who book with us.</p>
            </div>
            <div>
              <p className="serif">Nothing to pay yet</p>
              <p>Send a request in seconds; we confirm availability before any payment.</p>
            </div>
          </div>
        </div>
      </section>

      {/* DOWNLOADS (brochures, tariffs, menus) */}
      {downloads.length > 0 && (
        <section id="downloads" className="hd-sec">
          <div className="hd-dl__head">
            <div>
              <p className="lbl">DOWNLOADS</p>
              <h2 className="serif hd-h2">
                Plan with <em>the details.</em>
              </h2>
              <p className="hd-dl__lead">
                Brochures, tariffs and menus for {shortName(hotel.name)}, free to download and share with your family or group.
              </p>
            </div>
          </div>
          <div className="hd-dl__grid">
            {downloads.map((d) => {
              const isPdf = /\.pdf($|\?)/i.test(d.fileUrl);
              const size = formatFileSize(d.fileSize);
              const meta = [d.description, [isPdf ? 'PDF' : 'File', size].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
              return (
                <div key={d.id} className="hd-dl">
                  <span className="hd-dl__icon" aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                      <path d="M14 3v5h5" />
                    </svg>
                    <span>{isPdf ? 'PDF' : 'FILE'}</span>
                  </span>
                  <span className="hd-dl__txt">
                    <span className="hd-dl__title">{d.title}</span>
                    {meta && <span className="hd-dl__meta">{meta}</span>}
                  </span>
                  <a
                    href={d.fileUrl}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hd-dl__btn"
                    aria-label={`Download ${d.title}${isPdf ? ' (PDF)' : ''}`}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
                    </svg>
                  </a>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* POLICIES + FAQ */}
      {(policyRows.length > 0 || faqs.length > 0) && (
        <section id="policies" className="hd-sec">
          <div className="hd-pol">
            {policyRows.length > 0 && (
              <div>
                <p className="lbl">HOUSE RULES &amp; POLICIES</p>
                <dl className="hd-pol__dl">
                  {policyRows.map((p) => (
                    <React.Fragment key={p.k}>
                      <dt>{p.k}</dt>
                      <dd>{p.v}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              </div>
            )}
            {faqs.length > 0 && (
              <div>
                <p className="lbl">FREQUENTLY ASKED</p>
                {faqs.map((f: any, i: number) => (
                  <div key={i} className="hd-faq">
                    <button type="button" aria-expanded={openFaq === i} onClick={() => setOpenFaq(openFaq === i ? null : i)}>
                      {f.question}
                      <span aria-hidden="true">{openFaq === i ? '−' : '+'}</span>
                    </button>
                    {openFaq === i && <p>{f.answer}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ALSO IN {DESTINATION} */}
      {similar.length > 0 && (
        <section className="hd-sec hd-also">
          <div className="hd-head">
            <div>
              <p className="lbl">{hotel.alsoInSameDestination !== false ? `ALSO IN ${String(destName).toUpperCase()}` : 'MORE TERRAA STAYS'}</p>
              <h2 className="serif hd-h2">
                You may <em>also love.</em>
              </h2>
            </div>
            <Link className="ul" to="/hotels">
              ALL HOTELS
            </Link>
          </div>
          <div className="hd-also__grid">
            {similar.map((s) => (
              <Link key={s.id} to={`/hotels/${s.slug}`} className="hm-tile lift">
                <img className="img" src={s.images?.[0]?.imageUrl || s.heroImage} alt={s.images?.[0]?.altText || s.name} loading="lazy" />
                <span className="hm-tile__shade" />
                <span className="hm-tile__txt">
                  <span className="hm-tile__place">{String(s.destination?.name || s.city || '').toUpperCase()}</span>
                  <span className="hm-tile__name serif">{shortName(s.name)}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="hd-spacer" />
      <SiteFooter />

      {/* STICKY MOBILE BOOK NOW */}
      {!isComingSoon && (
        <div className="hd-mbar">
          <div>
            {hotel.startingPrice ? (
              <>
                <p className="hd-mbar__k">FROM</p>
                <p className="serif hd-mbar__p">
                  {formatInr(hotel.startingPrice)} <span>/ night</span>
                </p>
              </>
            ) : (
              <>
                <p className="hd-mbar__k">{String(destName).toUpperCase()}</p>
                <p className="serif hd-mbar__p">{shortName(hotel.name)}</p>
              </>
            )}
          </div>
          <button type="button" onClick={() => bookRoom()}>
            BOOK NOW
          </button>
        </div>
      )}

      {lightbox && (
        <Lightbox
          title={shortName(hotel.name)}
          images={images}
          startIndex={lightbox.index}
          startCategory={lightbox.category}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
