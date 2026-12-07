import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { BookingWidget } from '../components/BookingWidget';
import { HotelCard } from '../components/SharedWidgets';
import { VideoReviewsSlider } from '../components/VideoReviewsSlider';
import { WrittenReviews } from '../components/WrittenReviews';
import { useSiteData } from '../context/SiteDataContext';

const PILLARS = [
  {
    num: '01',
    title: 'Direct Mountain Reservations',
    desc: 'Speak directly with our Himachal Pradesh reservations team on WhatsApp and email — no aggregator markups.',
  },
  {
    num: '02',
    title: 'Eight Distinct Settings',
    desc: 'From cedar-lined slopes in Manali and apple orchards in Kullu to riverside stays in Kasol, Jibhi, and Sissu.',
  },
  {
    num: '03',
    title: 'Warm Himachali Kitchens',
    desc: 'Seasonal local produce, wood-fired evenings, and unhurried breakfasts looking out onto snow-dusted ridges.',
  },
  {
    num: '04',
    title: 'Flexible Stay Planning',
    desc: 'No online advance payment required to request availability — confirm rooms, transfers, and meals directly.',
  },
];

export function HomePage() {
  const { initialData, bootstrap, openBookingDrawer } = useSiteData();
  const [homeData, setHomeData] = useState<any>(initialData?.homeData || null);
  const [selectedDest, setSelectedDest] = useState<string>('ALL');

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
        setHomeData({
          hotels: h.data || [],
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

  const cms = bootstrap?.homeCms || {};
  const hotels: any[] = homeData?.hotels || [];
  const destinations: any[] = homeData?.destinations || [];
  const offers: any[] = homeData?.offers || [];
  const experiences: any[] = homeData?.experiences || [];
  const reviews: any[] = homeData?.reviews || [];
  const videoReviews: any[] = homeData?.videoReviews || [];
  const blogs: any[] = homeData?.blogs || [];

  const destFilters = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of hotels) {
      if (h.destination?.slug && h.destination?.name) {
        map.set(h.destination.slug, h.destination.name);
      } else if (h.city) {
        map.set(h.city.toLowerCase(), h.city);
      }
    }
    return Array.from(map.entries()).map(([slug, name]) => ({ slug, name }));
  }, [hotels]);

  const filteredHotels = useMemo(() => {
    if (selectedDest === 'ALL') return hotels;
    return hotels.filter(
      (h) =>
        h.destination?.slug === selectedDest ||
        (h.city && h.city.toLowerCase() === selectedDest)
    );
  }, [hotels, selectedDest]);

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />

      {/* 1. FULL-BLEED HIMALAYAN HERO + DOCKED BOOKING BAR */}
      <section
        style={{
          position: 'relative',
          background: '#0E1A22',
          color: '#F4F0E8',
          overflow: 'visible',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url('${cms?.hero?.image || '/images/hero-himalayas.jpg'}')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            opacity: 0.44,
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(14,26,34,0.55) 0%, rgba(14,26,34,0.62) 55%, rgba(14,26,34,0.92) 100%)',
          }}
        />

        <div
          className="container-terraa"
          style={{
            position: 'relative',
            zIndex: 2,
            paddingTop: '96px',
            paddingBottom: '64px',
          }}
        >
          <div style={{ maxWidth: '780px', marginBottom: '48px' }}>
            <p className="eyebrow-light">
              {cms?.hero?.eyebrow || 'HIMACHAL PRADESH · MANALI · KULLU · KASOL · JIBHI · SISSU'}
            </p>
            <h1
              className="serif hero-title"
              style={{
                margin: '0 0 20px',
                fontSize: '64px',
                lineHeight: 1.04,
                fontWeight: 500,
                color: '#F4F0E8',
              }}
            >
              {cms?.hero?.title || 'Mountain stays shaped by pine valleys, riverbanks, and quiet warmth.'}
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: '17px',
                lineHeight: 1.65,
                color: 'rgba(244, 240, 232, 0.85)',
                maxWidth: '600px',
              }}
            >
              {cms?.hero?.subtitle ||
                'Eight boutique hotels, riverside retreats, and high-altitude camps across Himachal Pradesh. Request your dates directly with our team.'}
            </p>
          </div>

          <BookingWidget variant="bar" sourcePage="HOME_HERO" />
        </div>
      </section>

      {/* 2. EDITORIAL BRAND PILLARS */}
      <section style={{ background: '#FFFFFF', borderBottom: '1px solid #E6E0D4' }}>
        <div
          className="container-terraa"
          style={{
            paddingTop: '56px',
            paddingBottom: '56px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
            gap: '30px',
          }}
        >
          {PILLARS.map((p) => (
            <div key={p.num} style={{ borderTop: '1px solid #DAD3C4', paddingTop: '18px' }}>
              <span className="tabular" style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.2em', color: '#7A6334' }}>
                {p.num}
              </span>
              <h2 className="serif" style={{ margin: '8px 0 8px', fontSize: '24px', color: '#0E1A22' }}>
                {p.title}
              </h2>
              <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.65, color: '#6B6B63' }}>
                {p.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. OUR HOTELS COLLECTION (ALL 8 PROPERTIES WITH DESTINATION FILTER) */}
      <section style={{ padding: '80px 0', background: '#F4F0E8' }}>
        <div className="container-terraa">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: '20px',
              flexWrap: 'wrap',
              marginBottom: '28px',
            }}
          >
            <div>
              <p className="eyebrow">THE COLLECTION</p>
              <h2 className="serif" style={{ margin: 0, fontSize: '46px', lineHeight: 1.08, color: '#0E1A22' }}>
                Our Hotels &amp; Mountain Stays
              </h2>
            </div>
            <Link to="/hotels" className="btn-outline">
              Explore All Properties
            </Link>
          </div>

          {destFilters.length > 0 && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '30px' }}>
              <button
                type="button"
                onClick={() => setSelectedDest('ALL')}
                style={filterPillStyle(selectedDest === 'ALL')}
              >
                All ({hotels.length})
              </button>
              {destFilters.map((d) => (
                <button
                  key={d.slug}
                  type="button"
                  onClick={() => setSelectedDest(d.slug)}
                  style={filterPillStyle(selectedDest === d.slug)}
                >
                  {d.name}
                </button>
              ))}
            </div>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
              gap: '24px',
            }}
          >
            {filteredHotels.map((hotel) => (
              <HotelCard key={hotel.id} hotel={hotel} />
            ))}
          </div>
        </div>
      </section>

      {/* 4. DESTINATIONS ACROSS HIMACHAL */}
      {destinations.length > 0 && (
        <section style={{ padding: '80px 0', background: '#0E1A22', color: '#F4F0E8' }}>
          <div className="container-terraa">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: '20px',
                flexWrap: 'wrap',
                marginBottom: '36px',
              }}
            >
              <div>
                <p className="eyebrow-light">VALLEYS &amp; PASSES</p>
                <h2 className="serif" style={{ margin: 0, fontSize: '44px', lineHeight: 1.1, color: '#F4F0E8' }}>
                  Destinations Across Himachal Pradesh
                </h2>
              </div>
              <Link to="/destinations" className="btn-outline-light">
                All Destinations
              </Link>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '20px',
              }}
            >
              {destinations.map((dest) => (
                <Link
                  key={dest.id}
                  to={`/destinations/${dest.slug}`}
                  className="lift"
                  style={{
                    position: 'relative',
                    display: 'block',
                    height: '330px',
                    overflow: 'hidden',
                    textDecoration: 'none',
                    border: '1px solid rgba(244,240,232,0.12)',
                  }}
                >
                  <img
                    className="img"
                    loading="lazy"
                    src={dest.heroImage || '/images/hotel-tree-valley.jpg'}
                    alt={dest.heroImageAlt || dest.name}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background:
                        'linear-gradient(180deg, rgba(14,26,34,0.12) 0%, rgba(14,26,34,0.88) 100%)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-end',
                      padding: '22px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '10px',
                        letterSpacing: '0.2em',
                        textTransform: 'uppercase',
                        color: '#E6BE55',
                        fontWeight: 700,
                      }}
                    >
                      {dest.hotelCount ? `${dest.hotelCount} Stay${dest.hotelCount > 1 ? 's' : ''}` : 'Himachal Pradesh'}
                    </span>
                    <h3 className="serif" style={{ margin: '6px 0 4px', fontSize: '30px', color: '#F4F0E8' }}>
                      {dest.name}
                    </h3>
                    {dest.shortDescription && (
                      <p style={{ margin: 0, fontSize: '13px', color: 'rgba(244,240,232,0.8)', lineHeight: 1.5 }}>
                        {dest.shortDescription.slice(0, 95)}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. VIDEO GUEST STORIES */}
      <VideoReviewsSlider videos={videoReviews} />

      {/* 6. CURATED EXPERIENCES */}
      {experiences.length > 0 && (
        <section style={{ padding: '80px 0', background: '#FFFFFF' }}>
          <div className="container-terraa">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: '20px',
                flexWrap: 'wrap',
                marginBottom: '36px',
              }}
            >
              <div>
                <p className="eyebrow">BEYOND THE ROOM</p>
                <h2 className="serif" style={{ margin: 0, fontSize: '44px', lineHeight: 1.1, color: '#0E1A22' }}>
                  Himalayan Experiences
                </h2>
              </div>
              <Link to="/experiences" className="btn-outline">
                All Experiences
              </Link>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '24px',
              }}
            >
              {experiences.slice(0, 3).map((exp) => (
                <article key={exp.id} className="card-terraa lift" style={{ display: 'flex', flexDirection: 'column' }}>
                  <div style={{ height: '220px', overflow: 'hidden', background: '#0E1A22' }}>
                    <img
                      className="img"
                      loading="lazy"
                      src={exp.image || '/images/hotel-tree-valley.jpg'}
                      alt={exp.imageAlt || exp.title}
                    />
                  </div>
                  <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                    <p className="eyebrow" style={{ marginBottom: '8px' }}>
                      {exp.category}
                      {exp.duration ? ` · ${exp.duration}` : ''}
                    </p>
                    <h3 className="serif" style={{ margin: '0 0 10px', fontSize: '26px', color: '#0E1A22' }}>
                      {exp.title}
                    </h3>
                    <p style={{ margin: '0 0 20px', fontSize: '14px', lineHeight: 1.65, color: '#4A4B44', flex: 1 }}>
                      {exp.shortDescription}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        openBookingDrawer({
                          hotelId: exp.hotel?.id,
                          hotelSlug: exp.hotel?.slug,
                          hotelName: exp.hotel?.name,
                          enquiryType: 'EXPERIENCE',
                          sourcePage: 'EXPERIENCES',
                          prefillMessage: `Interested in experience: ${exp.title}`,
                        })
                      }
                      className="btn-outline"
                      style={{ alignSelf: 'flex-start', padding: '10px 16px', fontSize: '11px' }}
                    >
                      {exp.ctaText || 'Plan This Experience'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7. SEASONAL DIRECT OFFERS */}
      {offers.length > 0 && (
        <section style={{ padding: '72px 0', background: '#14232E', color: '#F4F0E8' }}>
          <div className="container-terraa">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: '20px',
                flexWrap: 'wrap',
                marginBottom: '32px',
              }}
            >
              <div>
                <p className="eyebrow-light">DIRECT PRIVILEGES</p>
                <h2 className="serif" style={{ margin: 0, fontSize: '42px', color: '#F4F0E8' }}>
                  Seasonal Stay Offers
                </h2>
              </div>
              <Link to="/offers" className="btn-outline-light">
                View All Offers
              </Link>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '22px',
              }}
            >
              {offers.slice(0, 3).map((offer) => (
                <article
                  key={offer.id}
                  style={{
                    background: '#0E1A22',
                    border: '1px solid rgba(230, 190, 85, 0.25)',
                    padding: '28px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    {offer.promoCode && (
                      <span className="badge-dark" style={{ marginBottom: '12px' }}>
                        CODE: {offer.promoCode}
                      </span>
                    )}
                    <h3 className="serif" style={{ margin: '0 0 10px', fontSize: '28px', color: '#F4F0E8' }}>
                      {offer.title}
                    </h3>
                    <p style={{ margin: '0 0 20px', fontSize: '14px', lineHeight: 1.65, color: 'rgba(244,240,232,0.78)' }}>
                      {offer.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openBookingDrawer({
                        promoCode: offer.promoCode || '',
                        sourcePage: 'OFFERS',
                        prefillMessage: `Requesting offer: ${offer.title}`,
                      })
                    }
                    className="btn-gold"
                    style={{ alignSelf: 'flex-start', padding: '11px 18px', fontSize: '11px' }}
                  >
                    Request With This Offer
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. WRITTEN GUEST REVIEWS */}
      <WrittenReviews reviews={reviews} />

      {/* 9. TRAVEL JOURNAL PREVIEW */}
      {blogs.length > 0 && (
        <section style={{ padding: '76px 0', background: '#FFFFFF', borderTop: '1px solid #E6E0D4' }}>
          <div className="container-terraa">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                gap: '20px',
                flexWrap: 'wrap',
                marginBottom: '34px',
              }}
            >
              <div>
                <p className="eyebrow">THE TERRAA JOURNAL</p>
                <h2 className="serif" style={{ margin: 0, fontSize: '42px', color: '#0E1A22' }}>
                  Travel Notes &amp; Mountain Guides
                </h2>
              </div>
              <Link to="/blogs" className="btn-outline">
                Read All Stories
              </Link>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '24px',
              }}
            >
              {blogs.slice(0, 3).map((post) => (
                <article key={post.id} className="card-terraa lift" style={{ display: 'flex', flexDirection: 'column' }}>
                  <Link to={`/blogs/${post.slug}`} style={{ display: 'block', height: '210px', overflow: 'hidden' }}>
                    <img
                      className="img"
                      loading="lazy"
                      src={post.featuredImage || '/images/hotel-tree-valley.jpg'}
                      alt={post.featuredImageAlt || post.title}
                    />
                  </Link>
                  <div style={{ padding: '22px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <p className="eyebrow" style={{ marginBottom: '8px' }}>
                      {post.category?.name || 'Journal'} · {post.readingTimeMinutes || 5} min read
                    </p>
                    <h3 className="serif" style={{ margin: '0 0 10px', fontSize: '25px', lineHeight: 1.2 }}>
                      <Link to={`/blogs/${post.slug}`} style={{ color: '#0E1A22', textDecoration: 'none' }}>
                        {post.title}
                      </Link>
                    </h3>
                    <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.6, color: '#6B6B63', flex: 1 }}>
                      {post.excerpt}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <SiteFooter />
    </div>
  );
}

function filterPillStyle(active: boolean): React.CSSProperties {
  return {
    padding: '9px 16px',
    fontSize: '12px',
    fontWeight: 700,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    cursor: 'pointer',
    border: active ? '1px solid #0E1A22' : '1px solid #DAD3C4',
    background: active ? '#0E1A22' : '#FFFFFF',
    color: active ? '#E6BE55' : '#24251F',
  };
}
