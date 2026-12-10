import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { VideoReviewsSlider } from '../components/VideoReviewsSlider';
import { WrittenReviews } from '../components/WrittenReviews';
import { BookingWidget } from '../components/BookingWidget';
import { useSiteData } from '../context/SiteDataContext';

/**
 * Home — "Hero A glass" (design-reference/pages/Main.dc.html): full-screen hotel slider,
 * overlapping booking card, location filter and hotel cards.
 * All hotels, destinations, counts, reviews and posts come from the database (SSR preload or API).
 */

const AUTO_ADVANCE_MS = 6500;

function shortHotelName(name: string): string {
  return String(name || '').replace(/\s+by Terraa Hotels$/i, '');
}

function hotelImage(h: any): string {
  return h?.images?.[0]?.imageUrl || h?.heroImage || '/images/hotel-tree-valley.jpg';
}

const PIN = (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M8 15s5-4.6 5-8.5A5 5 0 0 0 3 6.5C3 10.4 8 15 8 15z" />
    <circle cx="8" cy="6.5" r="1.8" />
  </svg>
);

function placeName(h: any): string {
  return String(h?.destination?.name || h?.city || '');
}

export function HomePage() {
  const { initialData, openBookingDrawer, bookingDrawer } = useSiteData();
  const [homeData, setHomeData] = useState<any>(initialData?.homeData || null);
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [filter, setFilter] = useState<string>('ALL');
  const touchedRef = useRef(false);

  useEffect(() => {
    if (homeData) return;
    Promise.all([
      fetch('/api/v1/hotels?limit=20&includeComingSoon=true').then((r) => r.json()),
      fetch('/api/v1/destinations').then((r) => r.json()),
      fetch('/api/v1/offers').then((r) => r.json()),
      fetch('/api/v1/experiences').then((r) => r.json()),
      fetch('/api/v1/reviews?featured=true').then((r) => r.json()),
      fetch('/api/v1/video-reviews').then((r) => r.json()),
      fetch('/api/v1/blogs?limit=3').then((r) => r.json()),
    ])
      .then(([h, d, o, e, r, vr, b]) => {
        const all = h.data || [];
        setHomeData({
          hotels: all.filter((x: any) => x.status !== 'COMING_SOON'),
          comingSoonHotels: all.filter((x: any) => x.status === 'COMING_SOON'),
          destinations: d.data || [],
          offers: o.data || [],
          experiences: e.data || [],
          reviews: r.data || [],
          videoReviews: vr.data || [],
          blogs: b.data || [],
        });
      })
      .catch(() => {});
  }, [homeData]);

  const hotels: any[] = useMemo(
    () => (homeData?.hotels || []).filter((h: any) => h.status !== 'COMING_SOON'),
    [homeData]
  );
  const comingSoon: any[] = homeData?.comingSoonHotels || [];
  const offers: any[] = homeData?.offers || [];
  const experiences: any[] = homeData?.experiences || [];
  const reviews: any[] = homeData?.reviews || [];
  const videoReviews: any[] = homeData?.videoReviews || [];
  const blogs: any[] = homeData?.blogs || [];

  // Destinations that actually have published stays, in hotel order
  const destinations = useMemo(() => {
    const raw: any[] = (homeData?.destinations || []).filter((d: any) => !d.status || d.status === 'PUBLISHED');
    const order = new Map<string, number>();
    hotels.forEach((h, i) => {
      const s = h.destination?.slug;
      if (s && !order.has(s)) order.set(s, i);
    });
    return raw
      .map((d) => {
        const stays = hotels.filter((h) => h.destination?.slug === d.slug);
        return { ...d, stays };
      })
      .filter((d) => d.stays.length > 0 || raw.length <= 5)
      .sort((a, b) => (order.get(a.slug) ?? 99) - (order.get(b.slug) ?? 99))
      .slice(0, 5);
  }, [homeData, hotels]);

  const destCount = destinations.length;
  const slides = hotels.slice(0, 8);
  const slideCount = slides.length;
  const cur = slides[active] || null;

  // Auto-advance every 6.5s until the visitor interacts; paused while the drawer is open
  useEffect(() => {
    if (!auto || slideCount < 2 || bookingDrawer.open) return;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const t = window.setInterval(() => setActive((i) => (i + 1) % slideCount), AUTO_ADVANCE_MS);
    return () => window.clearInterval(t);
  }, [auto, slideCount, bookingDrawer.open]);

  const pick = (i: number) => {
    if (!touchedRef.current) touchedRef.current = true;
    setAuto(false);
    setActive(((i % slideCount) + slideCount) % slideCount);
  };

  const filterTabs = useMemo(() => {
    const seen = new Map<string, { name: string; count: number }>();
    for (const h of hotels) {
      const slug = h.destination?.slug;
      if (!slug) continue;
      const e = seen.get(slug) || { name: h.destination.name, count: 0 };
      e.count += 1;
      seen.set(slug, e);
    }
    return [
      { slug: 'ALL', name: 'All locations', count: hotels.length },
      ...Array.from(seen.entries()).map(([slug, v]) => ({ slug, name: v.name, count: v.count })),
    ];
  }, [hotels]);
  const filterLabel = (filterTabs.find((t) => t.slug === filter)?.name || 'All locations').toUpperCase();

  const visibleHotels = filter === 'ALL' ? hotels : hotels.filter((h) => h.destination?.slug === filter);

  const experienceTiles =
    experiences.length > 0
      ? experiences.slice(0, 3).map((e) => ({
          key: e.id,
          img: e.image || hotelImage(e.hotel),
          alt: e.imageAlt || e.title,
          kicker: (e.hotel?.city || e.category || 'Himachal').toUpperCase(),
          title: e.title,
        }))
      : hotels
          .filter((h) => /camp|riverside/i.test(h.category || '') || h.destination?.slug === 'manali')
          .slice(0, 3)
          .map((h) => ({
            key: h.id,
            img: hotelImage(h),
            alt: h.images?.[0]?.altText || h.name,
            kicker: (h.destination?.name || h.city || '').toUpperCase(),
            title: shortHotelName(h.name),
          }));

  return (
    <div className="hm">
      <SiteHeader solid={false} />

      {/* 1. HERO A — full-screen hotel slider */}
      <section className="ha-hero" aria-roledescription="carousel" aria-label="Terraa hotels">
        {slides.map((h, i) => (
          <img
            key={h.id}
            className={`ha-hero__img ${i === active ? 'is-on' : ''}`}
            src={hotelImage(h)}
            alt={i === active ? h.images?.[0]?.altText || `${shortHotelName(h.name)}, ${placeName(h)}` : ''}
            aria-hidden={i === active ? undefined : true}
            {...(i === 0 ? { fetchpriority: 'high', loading: 'eager' as const } : { loading: 'lazy' as const })}
            decoding="async"
          />
        ))}
        <div className="ha-hero__shade" />
        <div className="ha-hero__glow" />

        <div className="ha-hero__content" aria-live={auto ? 'off' : 'polite'}>
          {cur ? (
            <>
              <p className="ha-hero__pill">{String(cur.category || 'Hotel').toUpperCase()} · TERRAA HOTELS</p>
              <h1 className="ha-hero__title serif">{shortHotelName(cur.name)}</h1>
              {cur.shortDescription && <p className="ha-hero__line">{cur.shortDescription}</p>}
              <div className="ha-hero__row">
                {placeName(cur) && (
                  <span className="ha-hero__place">
                    <span className="ha-hero__pin">{PIN}</span>
                    {placeName(cur)}
                  </span>
                )}
                <Link to={`/hotels/${cur.slug}`} className="ha-hero__btn">
                  EXPLORE HOTEL
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="ha-hero__pill">TERRAA HOTELS</p>
              <h1 className="ha-hero__title serif">Stays across Himachal Pradesh</h1>
            </>
          )}
        </div>

        {slideCount > 1 && (
          <>
            <button type="button" className="ha-hero__arrow is-prev" aria-label="Previous hotel" onClick={() => pick(active - 1)}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M10 3L5 8l5 5" />
              </svg>
            </button>
            <button type="button" className="ha-hero__arrow is-next" aria-label="Next hotel" onClick={() => pick(active + 1)}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M6 3l5 5-5 5" />
              </svg>
            </button>
            <div className="ha-hero__nav">
              <div className="ha-hero__thumbs hide-md">
                {slides.map((h, i) => (
                  <button
                    key={h.id}
                    type="button"
                    className={i === active ? 'is-on' : ''}
                    aria-label={`Show ${shortHotelName(h.name)}`}
                    aria-current={i === active ? 'true' : undefined}
                    onClick={() => pick(i)}
                  >
                    <img src={hotelImage(h)} alt="" loading="lazy" decoding="async" />
                  </button>
                ))}
              </div>
              <div className="ha-hero__dots" aria-hidden="true">
                {slides.map((h, i) => (
                  <span key={h.id} className={i === active ? 'is-on' : ''} />
                ))}
              </div>
            </div>
            <p className="ha-hero__count" aria-hidden="true">
              {String(active + 1).padStart(2, '0')} / {String(slideCount).padStart(2, '0')}
            </p>
          </>
        )}
      </section>

      <div className="ha-book pad">
        <div className="ha-book__card">
          <BookingWidget layout="bar" tone="light" sourcePage="HOME_HERO" />
        </div>
      </div>

      {/* 2. INTRO + STATS (counts from the database) */}
      <section className="hm-intro pad">
        <p className="lbl">TERRAA HOTELS</p>
        <p className="hm-intro__text serif">
          {hotels.length > 0
            ? `${hotels.length} stays across ${destCount} Himalayan destinations — from riverside camps in Kasol to cedar-lined lanes in Dalhousie — run with one standard of care.`
            : 'Stays across Himachal Pradesh, run with one standard of care.'}
        </p>
        {hotels.length > 0 && (
          <div className="hm-stats">
            <div>
              <p className="serif">{hotels.length}</p>
              <p>HOTELS &amp; CAMPS</p>
            </div>
            <div>
              <p className="serif">{destCount}</p>
              <p>DESTINATIONS</p>
            </div>
            <div>
              <p className="serif">1</p>
              <p>TRUSTED STANDARD</p>
            </div>
          </div>
        )}
      </section>

      {/* 3. LOCATION FILTER + HOTEL CARDS + COMING SOON */}
      <section id="hotels" className="hm-hotels pad">
        {filterTabs.length > 2 && (
          <div className="ha-loc">
            <span className="ha-loc__label">
              <span className="ha-loc__pin">{PIN}</span>
              Choose a location
            </span>
            <div role="group" aria-label="Filter hotels by location" className="ha-loc__pills">
              {filterTabs.map((t) => (
                <button
                  key={t.slug}
                  type="button"
                  aria-pressed={filter === t.slug}
                  className={filter === t.slug ? 'is-on' : ''}
                  onClick={() => setFilter(t.slug)}
                >
                  {t.name}
                  <span>{t.count}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="hm-head">
          <div>
            <p className="lbl">OUR HOTELS · {filterLabel}</p>
            <h2 className="serif hm-h2">
              Terraa <em>accommodations.</em>
            </h2>
          </div>
          <Link className="ul" to="/hotels">
            VIEW ALL HOTELS
          </Link>
        </div>
        <div className="ha-grid">
          {visibleHotels.map((h) => (
            <Link key={h.id} to={`/hotels/${h.slug}`} className="ha-card lift">
              <img className="img" src={hotelImage(h)} alt={h.images?.[0]?.altText || h.name} loading="lazy" decoding="async" />
              <span className="ha-card__shade" />
              {h.category && <span className="ha-card__type">{String(h.category).toUpperCase()}</span>}
              <span className="ha-card__txt">
                {placeName(h) && (
                  <span className="ha-card__place">
                    {PIN}
                    {placeName(h).toUpperCase()}
                  </span>
                )}
                <span className="ha-card__name">{shortHotelName(h.name)}</span>
                <span className="ha-card__foot">
                  <span>By Terraa Hotels · {h.state || 'Himachal Pradesh'}</span>
                  <span className="ha-card__arr" aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M4 12L12 4M6 4h6v6" />
                    </svg>
                  </span>
                </span>
              </span>
            </Link>
          ))}
          {filter === 'ALL' &&
            (comingSoon.length > 0 ? comingSoon : [null]).map((h: any, i: number) => (
              <div key={h?.id || `soon-${i}`} className="hm-soon">
                <img src="/logo/mark.png" alt="" width={96} height={96} />
                <p className="lbl">COMING SOON</p>
                <p className="serif hm-soon__t">
                  {h ? (
                    <>
                      {shortHotelName(h.name)}
                      <br />
                      <em>{h.destination?.name || h.city}</em>
                    </>
                  ) : (
                    <>
                      A new Terraa stay
                      <br />
                      <em>is on its way.</em>
                    </>
                  )}
                </p>
              </div>
            ))}
        </div>
        <div className="hm-center">
          <Link className="ul" to="/hotels">
            VIEW ALL HOTELS
          </Link>
        </div>
      </section>

      {/* 4. EXPERIENCES */}
      {experienceTiles.length > 0 && (
        <section className="hm-exp">
          <div className="pad hm-wrap">
            <div className="hm-exp__head">
              <h2 className="serif hm-h2">
                Mountain days,
                <br />
                <em>riverside nights.</em>
              </h2>
              <p>Experiences arranged by our teams in each valley — only what the property genuinely offers.</p>
            </div>
            <div className="hm-exp__grid">
              {experienceTiles.map((t, i) => (
                <Link key={t.key} to="/experiences" className={`hm-exp__tile lift ${i === 0 ? 'is-wide' : ''}`}>
                  <img className="img" src={t.img} alt={t.alt} loading="lazy" decoding="async" />
                  <span className="hm-tile__shade" />
                  <span className="hm-exp__txt">
                    <span className="hm-tile__place">{t.kicker}</span>
                    <span className="serif">{t.title}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. OFFERS BANNER */}
      <section className="hm-offer">
        <img className="img" src={hotelImage(hotels.find((h) => /mountain-nest/.test(h.slug)) || hotels[0])} alt="" loading="lazy" decoding="async" />
        <div className="hm-offer__shade" />
        <div className="hm-offer__txt pad">
          <p className="hm-hero__k">EXCLUSIVE OFFERS</p>
          <h2 className="serif hm-h2 hm-h2--light">
            Special stays,
            <br />
            <em>greater value.</em>
          </h2>
          <p>
            {offers.length > 0
              ? 'Book direct for weekend escapes, early-booking savings and long-stay rates across Terraa hotels.'
              : 'Book direct with our reservations team for the best available rate at every Terraa hotel.'}
          </p>
          <Link to="/offers" className="hm-offer__btn">
            EXPLORE OFFERS
          </Link>
        </div>
      </section>

      {/* 6. VIDEO REVIEWS (published rows only) */}
      <VideoReviewsSlider videos={videoReviews} />

      {/* 7. WRITTEN REVIEWS (published + verified rows only) */}
      <WrittenReviews reviews={reviews} />

      {/* 8. JOURNAL */}
      {blogs.length > 0 && (
        <section className="hm-journal">
          <div className="pad hm-wrap">
            <div className="hm-head">
              <div>
                <p className="lbl">THE TERRAA JOURNAL</p>
                <h2 className="serif hm-h2">
                  Travel <em>inspiration.</em>
                </h2>
              </div>
              <Link className="ul" to="/blogs">
                ALL STORIES
              </Link>
            </div>
            <div className="hm-journal__grid">
              {blogs.slice(0, 3).map((post) => (
                <Link key={post.id} to={`/blogs/${post.slug}`} className="hm-post lift">
                  <div className="hm-post__img">
                    <img className="img" src={post.featuredImage || '/images/himalayan-mist.jpg'} alt={post.featuredImageAlt || ''} loading="lazy" decoding="async" />
                  </div>
                  <p className="lbl">{String(post.category?.name || 'Journal').toUpperCase()}</p>
                  <h3 className="serif">{post.title}</h3>
                  {post.excerpt && <p className="hm-post__ex">{post.excerpt}</p>}
                  <span className="ul">READ MORE</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <SiteFooter />
    </div>
  );
}
