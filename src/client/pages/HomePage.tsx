import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { VideoReviewsSlider } from '../components/VideoReviewsSlider';
import { WrittenReviews } from '../components/WrittenReviews';
import { useSiteData } from '../context/SiteDataContext';

/**
 * Home — Variation 4 "Destination Index" (design-reference/pages/Main.dc.html).
 * All hotels, destinations, counts, reviews and posts come from the database (SSR preload or API).
 */

const AUTO_ADVANCE_MS = 6500;

function shortHotelName(name: string): string {
  return String(name || '').replace(/\s+by Terraa Hotels$/i, '');
}

function hotelImage(h: any): string {
  return h?.images?.[0]?.imageUrl || h?.heroImage || '/images/hotel-tree-valley.jpg';
}

function stayCountLabel(items: any[]): string {
  const n = items.length;
  if (!n) return '';
  const allCamps = items.every((h) => /camp/i.test(h.category || ''));
  if (allCamps) return `${n} ${n === 1 ? 'CAMP' : 'CAMPS'}`;
  return `${n} ${n === 1 ? 'HOTEL' : 'HOTELS'}`;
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
  const current = destinations[active] || null;

  // Auto-advance every 6.5s until the visitor interacts; paused while the drawer is open
  useEffect(() => {
    if (!auto || destCount < 2 || bookingDrawer.open) return;
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    const t = window.setInterval(() => setActive((i) => (i + 1) % destCount), AUTO_ADVANCE_MS);
    return () => window.clearInterval(t);
  }, [auto, destCount, bookingDrawer.open]);

  const pick = (i: number) => {
    if (!touchedRef.current) touchedRef.current = true;
    setAuto(false);
    setActive(i);
  };

  const filterTabs = useMemo(() => {
    const seen = new Map<string, string>();
    for (const h of hotels) {
      if (h.destination?.slug) seen.set(h.destination.slug, h.destination.name);
    }
    return [{ slug: 'ALL', name: 'All' }, ...Array.from(seen.entries()).map(([slug, name]) => ({ slug, name }))];
  }, [hotels]);

  const visibleHotels = filter === 'ALL' ? hotels : hotels.filter((h) => h.destination?.slug === filter);

  const checkRates = () =>
    openBookingDrawer({
      sourcePage: 'HOME_DRAWER',
      hotelSlug: current?.stays?.length === 1 ? current.stays[0].slug : undefined,
      destination: current?.name,
    });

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

      {/* 1. DESTINATION INDEX HERO */}
      <section className="hm-hero" aria-label="Terraa destinations">
        {destinations.map((d, i) => (
          <img
            key={d.slug}
            className={`hm-hero__img ${i === active ? 'is-on' : ''}`}
            src={d.heroImage || hotelImage(d.stays?.[0])}
            alt={i === active ? d.heroImageAlt || d.name : ''}
            aria-hidden={i === active ? undefined : true}
            {...(i === 0 ? { fetchpriority: 'high', loading: 'eager' as const } : { loading: 'eager' as const })}
            decoding="async"
          />
        ))}
        <div className="hm-hero__shade" />

        <div className="hm-hero__index pad">
          <p className="hm-hero__k">MULTIPLE DESTINATIONS. ONE TRUSTED STAY.</p>
          <p className="hm-hero__lead serif">Choose where you wake up in the Himalaya —</p>
          <h1 className="sr-only">Terraa Hotels — stays across Himachal Pradesh</h1>
          <ul className="hm-hero__list" aria-label="Destinations">
            {destinations.map((d, i) => (
              <li key={d.slug}>
                <button
                  type="button"
                  className={`hm-hero__dest ${i === active ? 'is-on' : ''}`}
                  aria-current={i === active ? 'true' : undefined}
                  onMouseEnter={() => pick(i)}
                  onFocus={() => pick(i)}
                  onClick={() => pick(i)}
                >
                  <span className="hm-hero__n">{`0${i + 1}`}</span>
                  <span className="hm-hero__name serif">{d.name}</span>
                  <span className="hm-hero__count hide-md">{stayCountLabel(d.stays)}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="hm-hero__mobile-cta" onClick={checkRates}>
            CHECK RATES
          </button>
        </div>

        {current && (
          <div className="hm-hero__card hide-md" aria-live="polite">
            {current.state && <p className="hm-hero__region">{String(current.state).toUpperCase()}</p>}
            <p className="hm-hero__cname serif">{current.name}</p>
            {current.shortDescription && <p className="hm-hero__line">{current.shortDescription}</p>}
            {current.stays?.length > 0 && (
              <p className="hm-hero__stays">{current.stays.map((h: any) => shortHotelName(h.name)).join(' · ')}</p>
            )}
            <div className="hm-hero__links">
              <Link to={`/destinations/${current.slug}`}>EXPLORE {String(current.name).toUpperCase()}</Link>
              <button type="button" onClick={checkRates}>
                CHECK RATES
              </button>
            </div>
          </div>
        )}

        <div className="hm-hero__prog" aria-hidden="true">
          <span style={{ width: destCount ? `${((active + 1) / destCount) * 100}%` : '0%' }} />
        </div>
        <a href="#hotels" className="hm-hero__scroll hide-md">
          <span />
          SCROLL TO DISCOVER
        </a>
      </section>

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

      {/* 3. HOTEL GRID + DESTINATION FILTER + COMING SOON */}
      <section id="hotels" className="hm-hotels pad">
        <div className="hm-head">
          <div>
            <p className="lbl">OUR HOTELS</p>
            <h2 className="serif hm-h2">
              Terraa <em>accommodations.</em>
            </h2>
          </div>
          {filterTabs.length > 2 && (
            <div role="group" aria-label="Filter hotels" className="hm-tabs">
              {filterTabs.map((t) => (
                <button
                  key={t.slug}
                  type="button"
                  aria-pressed={filter === t.slug}
                  className={filter === t.slug ? 'is-on' : ''}
                  onClick={() => setFilter(t.slug)}
                >
                  {t.name.toUpperCase()}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="hm-grid">
          {visibleHotels.map((h) => (
            <Link key={h.id} to={`/hotels/${h.slug}`} className="hm-tile lift">
              <img className="img" src={hotelImage(h)} alt={h.images?.[0]?.altText || h.name} loading="lazy" decoding="async" />
              <span className="hm-tile__shade" />
              {h.category && <span className="hm-tile__type">{String(h.category).toUpperCase()}</span>}
              <span className="hm-tile__txt">
                <span className="hm-tile__place">{String(h.destination?.name || h.city || '').toUpperCase()}</span>
                <span className="hm-tile__name serif">{shortHotelName(h.name)}</span>
                <span className="hm-tile__by">BY TERRAA HOTELS</span>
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
