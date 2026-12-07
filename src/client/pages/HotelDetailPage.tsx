import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { BookingWidget } from '../components/BookingWidget';
import { HotelCard, formatInr } from '../components/SharedWidgets';
import { VideoReviewsSlider } from '../components/VideoReviewsSlider';
import { WrittenReviews } from '../components/WrittenReviews';
import { useSiteData } from '../context/SiteDataContext';

const GALLERY_TABS = ['ALL', 'EXTERIOR', 'ROOMS', 'DINING', 'VIEWS', 'SURROUNDINGS', 'WELLNESS'] as const;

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

  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    if (preloaded && !isPreviewQuery) {
      setHotel(preloaded);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setNotFound(false);

    fetch(`/api/v1/hotels/${encodeURIComponent(slug || '')}${isPreviewQuery ? '?preview=true' : ''}`)
      .then((r) => {
        if (r.status === 404) {
          if (active) setNotFound(true);
          return null;
        }
        return r.json();
      })
      .then((res) => {
        if (!active || !res) return;
        if (res.success && res.data) {
          setHotel(res.data);
          if (Array.isArray(res.data.videoReviews)) {
            setVideoReviews(res.data.videoReviews);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetch(`/api/v1/video-reviews?hotelSlug=${encodeURIComponent(slug || '')}`)
      .then((r) => r.json())
      .then((res) => {
        if (active && res.success && Array.isArray(res.data)) {
          setVideoReviews(res.data);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [slug, isPreviewQuery]);

  const allImages: Array<{ imageUrl: string; altText?: string; caption?: string; category?: string }> =
    useMemo(() => {
      if (!hotel) return [];
      const imgs = Array.isArray(hotel.images) ? hotel.images : [];
      if (imgs.length > 0) return imgs;
      return [{ imageUrl: hotel.heroImage || '/images/hotel-tree-valley.jpg', altText: hotel.name, category: 'EXTERIOR' }];
    }, [hotel]);

  const availableCategories = useMemo(() => {
    const present = new Set(allImages.map((i) => i.category || 'EXTERIOR'));
    return GALLERY_TABS.filter((tab) => tab === 'ALL' || present.has(tab));
  }, [allImages]);

  const visibleImages = useMemo(() => {
    if (activeCategory === 'ALL') return allImages;
    return allImages.filter((i) => (i.category || 'EXTERIOR') === activeCategory);
  }, [allImages, activeCategory]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') setLightboxIdx((i) => (i === null ? 0 : (i + 1) % visibleImages.length));
      if (e.key === 'ArrowLeft')
        setLightboxIdx((i) => (i === null ? 0 : (i - 1 + visibleImages.length) % visibleImages.length));
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [lightboxIdx, visibleImages.length]);

  if (loading) {
    return (
      <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
        <SiteHeader />
        <div className="container-terraa" style={{ padding: '100px 40px', textAlign: 'center', color: '#6B6B63' }}>
          Loading property details...
        </div>
        <SiteFooter />
      </div>
    );
  }

  if (notFound || !hotel) {
    return (
      <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
        <SiteHeader />
        <div className="container-terraa" style={{ padding: '110px 40px', textAlign: 'center' }}>
          <p className="eyebrow">PROPERTY NOT FOUND</p>
          <h1 className="serif" style={{ margin: '0 0 16px', fontSize: '46px', color: '#0E1A22' }}>
            We could not find this property
          </h1>
          <Link to="/hotels" className="btn-crimson">
            Browse All Terraa Hotels
          </Link>
        </div>
        <SiteFooter />
      </div>
    );
  }

  const isComingSoon = hotel.status === 'COMING_SOON';
  const amenities: string[] = Array.isArray(hotel.amenities) ? hotel.amenities : [];
  const rooms: any[] = Array.isArray(hotel.rooms) ? hotel.rooms : [];
  const dining: any[] = Array.isArray(hotel.dining) ? hotel.dining : [];
  const faqs: any[] = Array.isArray(hotel.faqs) ? hotel.faqs : [];
  const reviews: any[] = Array.isArray(hotel.reviews) ? hotel.reviews : [];
  const similarHotels: any[] = Array.isArray(hotel.similarHotels) ? hotel.similarHotels : [];
  const policies = hotel.policies || {};
  const gettingThere = hotel.gettingThere || null;
  const nearby = Array.isArray(hotel.nearby) ? hotel.nearby : [];

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh', paddingBottom: '64px' }}>
      <SiteHeader />

      {/* HERO GALLERY BANNER */}
      <section style={{ background: '#0E1A22', color: '#F4F0E8' }}>
        <div style={{ position: 'relative', height: '480px', overflow: 'hidden' }}>
          <img
            src={allImages[0]?.imageUrl || '/images/hotel-tree-valley.jpg'}
            alt={allImages[0]?.altText || hotel.name}
            className="img"
            style={{ opacity: 0.68 }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(180deg, rgba(14,26,34,0.35) 0%, rgba(14,26,34,0.4) 45%, rgba(14,26,34,0.92) 100%)',
            }}
          />

          <div
            className="container-terraa"
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
              paddingBottom: '44px',
            }}
          >
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <Link to="/hotels" style={{ color: '#E6BE55', textDecoration: 'none', fontSize: '12px', fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase' }}>
                ← All Properties
              </Link>
              <span style={{ color: 'rgba(244,240,232,0.4)' }}>/</span>
              <span style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#F4F0E8' }}>
                {hotel.city}, {hotel.state}
              </span>
              {hotel.category && <span className="badge-dark">{hotel.category}</span>}
              {isComingSoon && (
                <span style={{ background: '#E6BE55', color: '#0E1A22', padding: '4px 10px', fontSize: '10px', fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase' }}>
                  Opening Soon
                </span>
              )}
            </div>

            <h1 className="serif hero-title" style={{ margin: '0 0 12px', fontSize: '56px', lineHeight: 1.05, color: '#F4F0E8' }}>
              {hotel.h1Title || hotel.name}
            </h1>
            <p style={{ margin: 0, maxWidth: '720px', fontSize: '16px', color: 'rgba(244,240,232,0.85)', lineHeight: 1.6 }}>
              {hotel.shortDescription}
            </p>
          </div>
        </div>

        {/* Categorized Photo Strip */}
        {allImages.length > 1 && (
          <div style={{ borderTop: '1px solid rgba(244,240,232,0.12)', background: '#14232E', padding: '18px 0' }}>
            <div className="container-terraa">
              {availableCategories.length > 2 && (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
                  {availableCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      style={{
                        padding: '6px 12px',
                        fontSize: '11px',
                        fontWeight: 700,
                        letterSpacing: '0.14em',
                        textTransform: 'uppercase',
                        cursor: 'pointer',
                        border: activeCategory === cat ? '1px solid #E6BE55' : '1px solid rgba(244,240,232,0.2)',
                        background: activeCategory === cat ? '#E6BE55' : 'transparent',
                        color: activeCategory === cat ? '#0E1A22' : '#F4F0E8',
                      }}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '4px' }}>
                {visibleImages.map((img, idx) => (
                  <button
                    key={`${img.imageUrl}-${idx}`}
                    type="button"
                    onClick={() => setLightboxIdx(idx)}
                    style={{
                      flex: '0 0 156px',
                      height: '98px',
                      padding: 0,
                      border: '1px solid rgba(244,240,232,0.18)',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      background: '#0E1A22',
                    }}
                  >
                    <img src={img.imageUrl} alt={img.altText || hotel.name} className="img" loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* MAIN 2-COLUMN EDITORIAL CONTENT + STICKY BOOKING CARD */}
      <section style={{ padding: '56px 0' }}>
        <div
          className="container-terraa grid-2-mobile-1"
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) 390px',
            gap: '44px',
            alignItems: 'start',
          }}
        >
          {/* LEFT COLUMN */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '48px' }}>
            {/* Quick Facts Strip */}
            <div
              className="card-terraa"
              style={{
                padding: '22px 24px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '16px',
              }}
            >
              <div>
                <div className="eyebrow" style={{ marginBottom: '4px' }}>Check-in</div>
                <div style={{ fontWeight: 700, color: '#0E1A22' }}>{hotel.checkInTime || '14:00'}</div>
              </div>
              <div>
                <div className="eyebrow" style={{ marginBottom: '4px' }}>Check-out</div>
                <div style={{ fontWeight: 700, color: '#0E1A22' }}>{hotel.checkOutTime || '11:00'}</div>
              </div>
              <div>
                <div className="eyebrow" style={{ marginBottom: '4px' }}>Location</div>
                <div style={{ fontWeight: 700, color: '#0E1A22' }}>{hotel.city}, {hotel.state}</div>
              </div>
              {hotel.startingPrice && !isComingSoon && (
                <div>
                  <div className="eyebrow" style={{ marginBottom: '4px' }}>Indicative Rate</div>
                  <div className="tabular" style={{ fontWeight: 700, color: '#0E1A22' }}>
                    {formatInr(hotel.startingPrice)} / night
                  </div>
                </div>
              )}
            </div>

            {/* Overview */}
            <div>
              <p className="eyebrow">THE PROPERTY</p>
              <h2 className="serif" style={{ margin: '0 0 14px', fontSize: '36px', color: '#0E1A22' }}>
                About {hotel.name}
              </h2>
              <p style={{ margin: 0, fontSize: '15.5px', lineHeight: 1.8, color: '#24251F', whiteSpace: 'pre-line' }}>
                {hotel.fullDescription}
              </p>
            </div>

            {/* Amenities */}
            {amenities.length > 0 && (
              <div>
                <p className="eyebrow">AMENITIES</p>
                <h2 className="serif" style={{ margin: '0 0 18px', fontSize: '34px', color: '#0E1A22' }}>
                  What to Expect
                </h2>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                    gap: '12px',
                  }}
                >
                  {amenities.map((am) => (
                    <div
                      key={am}
                      className="card-terraa"
                      style={{ padding: '12px 16px', fontSize: '13.5px', fontWeight: 600, color: '#0E1A22' }}
                    >
                      · {am}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Rooms & Suites */}
            {rooms.length > 0 && (
              <div>
                <p className="eyebrow">ACCOMMODATION</p>
                <h2 className="serif" style={{ margin: '0 0 20px', fontSize: '36px', color: '#0E1A22' }}>
                  Rooms &amp; Stay Categories
                </h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {rooms.map((room) => (
                    <article
                      key={room.id}
                      className="card-terraa grid-2-mobile-1"
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '240px 1fr',
                        overflow: 'hidden',
                      }}
                    >
                      <div style={{ minHeight: '200px', background: '#0E1A22' }}>
                        <img
                          className="img"
                          loading="lazy"
                          src={room.images?.[0]?.imageUrl || allImages[0]?.imageUrl}
                          alt={room.name}
                        />
                      </div>
                      <div style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap' }}>
                            <h3 className="serif" style={{ margin: '0 0 6px', fontSize: '26px', color: '#0E1A22' }}>
                              {room.name}
                            </h3>
                            {room.baseRate && !isComingSoon && (
                              <span className="tabular" style={{ fontSize: '16px', fontWeight: 700, color: '#0E1A22' }}>
                                From {formatInr(room.baseRate)} / night
                              </span>
                            )}
                          </div>
                          <p style={{ margin: '0 0 10px', fontSize: '12px', color: '#7A6334', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                            {room.roomSize} · {room.bedType} · Up to {room.maxOccupancy} guests
                          </p>
                          <p style={{ margin: '0 0 16px', fontSize: '14px', lineHeight: 1.65, color: '#4A4B44' }}>
                            {room.description}
                          </p>
                        </div>
                        {!isComingSoon && (
                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                openBookingDrawer({
                                  hotelSlug: hotel.slug,
                                  hotelId: hotel.id,
                                  hotelName: hotel.name,
                                  roomName: room.name,
                                  sourcePage: 'HOTEL_DETAIL',
                                })
                              }
                              className="btn-crimson"
                              style={{ padding: '10px 18px', fontSize: '11px' }}
                            >
                              Request This Room
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* Dining */}
            {dining.length > 0 && (
              <div>
                <p className="eyebrow">DINING</p>
                <h2 className="serif" style={{ margin: '0 0 18px', fontSize: '34px', color: '#0E1A22' }}>
                  Kitchen &amp; Tables
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '18px' }}>
                  {dining.map((d, idx) => (
                    <div key={idx} className="card-terraa" style={{ padding: '22px' }}>
                      <h3 className="serif" style={{ margin: '0 0 6px', fontSize: '24px', color: '#0E1A22' }}>{d.name}</h3>
                      {(d.cuisine || d.timings) && (
                        <p style={{ margin: '0 0 10px', fontSize: '12px', color: '#7A6334', fontWeight: 700 }}>
                          {[d.cuisine, d.timings].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      <p style={{ margin: 0, fontSize: '14px', color: '#4A4B44', lineHeight: 1.6 }}>{d.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Getting There & Nearby */}
            {(gettingThere || nearby.length > 0 || hotel.address) && (
              <div className="card-terraa" style={{ padding: '28px' }}>
                <p className="eyebrow">LOCATION &amp; ACCESS</p>
                <h2 className="serif" style={{ margin: '0 0 14px', fontSize: '32px', color: '#0E1A22' }}>
                  Getting Here
                </h2>
                {hotel.address && (
                  <p style={{ margin: '0 0 14px', fontSize: '14px', color: '#24251F' }}>
                    <strong>Address:</strong> {hotel.address}, {hotel.city}, {hotel.state}
                  </p>
                )}
                {typeof gettingThere === 'string' && (
                  <p style={{ margin: '0 0 14px', fontSize: '14px', color: '#4A4B44', lineHeight: 1.65 }}>
                    {gettingThere}
                  </p>
                )}
                {gettingThere && typeof gettingThere === 'object' && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '14px' }}>
                    {Object.entries(gettingThere).map(([k, v]) => (
                      <div key={k} style={{ fontSize: '13.5px', color: '#4A4B44' }}>
                        <strong style={{ color: '#0E1A22', textTransform: 'capitalize' }}>{k.replace(/([A-Z])/g, ' $1')}:</strong>{' '}
                        {String(v)}
                      </div>
                    ))}
                  </div>
                )}
                {nearby.length > 0 && (
                  <div style={{ borderTop: '1px solid #E6E0D4', paddingTop: '14px' }}>
                    <div className="eyebrow" style={{ marginBottom: '8px' }}>Nearby Highlights</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {nearby.map((n: any, idx: number) => (
                        <span key={idx} className="badge-terraa">
                          {typeof n === 'string' ? n : `${n.name}${n.distance ? ` (${n.distance})` : ''}`}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Policies & FAQs */}
            {(Object.keys(policies).length > 0 || faqs.length > 0) && (
              <div>
                <p className="eyebrow">HOUSE POLICIES &amp; FAQS</p>
                <h2 className="serif" style={{ margin: '0 0 18px', fontSize: '34px', color: '#0E1A22' }}>
                  Good to Know
                </h2>
                {Object.keys(policies).length > 0 && (
                  <div className="card-terraa" style={{ padding: '22px', marginBottom: '20px', display: 'grid', gap: '10px', fontSize: '14px' }}>
                    {policies.cancellation && <div><strong>Cancellation:</strong> {policies.cancellation}</div>}
                    {policies.childPolicy && <div><strong>Children:</strong> {policies.childPolicy}</div>}
                    {policies.petPolicy && <div><strong>Pets:</strong> {policies.petPolicy}</div>}
                    {policies.idRequirement && <div><strong>ID Proof:</strong> {policies.idRequirement}</div>}
                  </div>
                )}

                {faqs.map((f: any, idx: number) => (
                  <div key={idx} style={{ borderBottom: '1px solid #DAD3C4', padding: '14px 0' }}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      style={{
                        width: '100%',
                        border: 0,
                        background: 'none',
                        padding: 0,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        textAlign: 'left',
                        fontSize: '15px',
                        fontWeight: 700,
                        color: '#0E1A22',
                        cursor: 'pointer',
                      }}
                    >
                      <span>{f.question}</span>
                      <span style={{ color: '#7A6334', fontSize: '18px' }}>{openFaq === idx ? '−' : '+'}</span>
                    </button>
                    {openFaq === idx && (
                      <p style={{ margin: '10px 0 0', fontSize: '14px', color: '#4A4B44', lineHeight: 1.65 }}>
                        {f.answer}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT STICKY BOOKING CARD */}
          <aside style={{ position: 'sticky', top: '96px' }}>
            <div className="card-terraa" style={{ borderTop: '3px solid #A8262C' }}>
              <div style={{ background: '#0E1A22', color: '#F4F0E8', padding: '22px 24px' }}>
                <p className="eyebrow-light" style={{ marginBottom: '6px' }}>
                  {isComingSoon ? 'REGISTER INTEREST' : 'DIRECT RESERVATION REQUEST'}
                </p>
                <h2 className="serif" style={{ margin: 0, fontSize: '28px', color: '#F4F0E8' }}>
                  {hotel.name}
                </h2>
                {hotel.startingPrice && !isComingSoon && (
                  <p className="tabular" style={{ margin: '6px 0 0', fontSize: '13px', color: '#E6BE55' }}>
                    Indicative tariffs from {formatInr(hotel.startingPrice)} / night
                  </p>
                )}
              </div>
              <div style={{ padding: '22px 24px' }}>
                <BookingWidget
                  variant="card"
                  sourcePage="HOTEL_DETAIL"
                  defaultHotelSlug={hotel.slug}
                  defaultHotelId={hotel.id}
                  lockHotel
                />
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* HOTEL VIDEO REVIEWS (falls back to all published videos if < 3 for this hotel) */}
      <VideoReviewsSlider
        videos={videoReviews}
        eyebrow="GUEST STORIES"
        heading={`Moments from ${hotel.name} & Terraa`}
      />

      {/* WRITTEN REVIEWS */}
      <WrittenReviews reviews={reviews} showExternalBadges={false} />

      {/* SIMILAR PROPERTIES */}
      {similarHotels.length > 0 && (
        <section style={{ padding: '72px 0', background: '#FFFFFF', borderTop: '1px solid #E6E0D4' }}>
          <div className="container-terraa">
            <p className="eyebrow">MORE IN HIMACHAL PRADESH</p>
            <h2 className="serif" style={{ margin: '0 0 28px', fontSize: '38px', color: '#0E1A22' }}>
              Explore Other Terraa Stays
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px' }}>
              {similarHotels.map((sh) => (
                <HotelCard key={sh.id} hotel={sh} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* MOBILE STICKY CTA */}
      <div className="mobile-sticky-cta">
        <div>
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#F4F0E8' }}>{hotel.name}</div>
          <div style={{ fontSize: '11px', color: '#E6BE55' }}>
            {hotel.startingPrice && !isComingSoon ? `From ${formatInr(hotel.startingPrice)} / night` : `${hotel.city}, ${hotel.state}`}
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            openBookingDrawer({
              hotelSlug: hotel.slug,
              hotelId: hotel.id,
              hotelName: hotel.name,
              sourcePage: 'HOTEL_DETAIL',
            })
          }
          className="btn-crimson"
          style={{ padding: '11px 16px', fontSize: '11px' }}
        >
          Request Stay
        </button>
      </div>

      {/* FULLSCREEN PHOTO LIGHTBOX */}
      {lightboxIdx !== null && visibleImages[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Property photo lightbox"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxIdx(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 75,
            background: 'rgba(14, 26, 34, 0.94)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Close lightbox"
            style={{
              position: 'absolute',
              top: '20px',
              right: '24px',
              width: '44px',
              height: '44px',
              border: '1px solid rgba(244,240,232,0.35)',
              background: '#0E1A22',
              color: '#F4F0E8',
              fontSize: '22px',
              cursor: 'pointer',
            }}
          >
            ×
          </button>

          <img
            src={visibleImages[lightboxIdx].imageUrl}
            alt={visibleImages[lightboxIdx].altText || hotel.name}
            style={{ maxWidth: '92vw', maxHeight: '78vh', objectFit: 'contain' }}
          />

          <div style={{ marginTop: '16px', display: 'flex', alignItems: 'center', gap: '18px', color: '#F4F0E8' }}>
            <button
              type="button"
              onClick={() => setLightboxIdx((lightboxIdx - 1 + visibleImages.length) % visibleImages.length)}
              className="btn-outline-light"
              style={{ padding: '8px 14px' }}
            >
              ← Prev
            </button>
            <span className="tabular" style={{ fontSize: '13px', color: '#E6BE55' }}>
              {lightboxIdx + 1} / {visibleImages.length}
            </span>
            <button
              type="button"
              onClick={() => setLightboxIdx((lightboxIdx + 1) % visibleImages.length)}
              className="btn-outline-light"
              style={{ padding: '8px 14px' }}
            >
              Next →
            </button>
          </div>
        </div>
      )}

      <SiteFooter />
    </div>
  );
}
