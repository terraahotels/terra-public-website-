import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { BookingSearchBar, HotelCard, formatInr } from '../components/SharedWidgets';
import { useSiteData } from '../context/SiteDataContext';

export function HotelDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const preview = searchParams.get('preview') === 'true';
  const { initialData, openEnquiryModal, trackEvent } = useSiteData();

  const matchesInitial =
    initialData?.hotelDetail && initialData.hotelDetail.slug === slug;

  const [hotel, setHotel] = useState<any>(() =>
    matchesInitial ? initialData.hotelDetail : null
  );
  const [loading, setLoading] = useState(!matchesInitial);
  const [notFound, setNotFound] = useState(Boolean(initialData?.notFound && !matchesInitial));
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  useEffect(() => {
    if (matchesInitial && hotel?.slug === slug) {
      trackEvent('hotel_view', { hotel_id: hotel.id, hotel_name: hotel.name });
      return;
    }

    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    fetch(`/api/v1/hotels/${encodeURIComponent(slug || '')}${preview ? '?preview=true' : ''}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('Not found');
        return r.json();
      })
      .then((res) => {
        if (cancelled) return;
        setHotel({ ...res.data, isPreview: res.isPreview });
        setActiveImageIdx(0);
        setLoading(false);
        trackEvent('hotel_view', { hotel_id: res.data.id, hotel_name: res.data.name });
      })
      .catch(() => {
        if (!cancelled) {
          setNotFound(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug, preview]);

  if (loading) {
    return (
      <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
        <SiteHeader />
        <div className="container-terraa" style={{ padding: '100px 40px', textAlign: 'center' }}>
          <p className="lbl">LOADING SANCTUARY</p>
          <h1 className="serif" style={{ fontSize: '42px' }}>Preparing property details...</h1>
        </div>
        <SiteFooter />
      </div>
    );
  }

  if (notFound || !hotel) {
    return (
      <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
        <SiteHeader />
        <div className="container-terraa" style={{ padding: '100px 40px', textAlign: 'center' }}>
          <p className="lbl">404 · PROPERTY UNAVAILABLE</p>
          <h1 className="serif" style={{ margin: '0 0 16px', fontSize: '48px' }}>
            This Sanctuary Could Not Be Found
          </h1>
          <p style={{ margin: '0 0 28px', color: '#4A4B44' }}>
            The property may be unpublished or the address may have changed.
          </p>
          <Link to="/hotels" className="btn-primary">
            Explore All Terraa Hotels
          </Link>
        </div>
        <SiteFooter />
      </div>
    );
  }

  const images: any[] =
    Array.isArray(hotel.images) && hotel.images.length > 0
      ? hotel.images
      : [{ imageUrl: hotel.heroImage || '/images/hero-udaipur-palace.jpg', altText: hotel.name }];

  const activeImage = images[activeImageIdx] || images[0];
  const amenities: string[] = Array.isArray(hotel.amenities) ? hotel.amenities : [];
  const rooms: any[] = Array.isArray(hotel.rooms) ? hotel.rooms : [];
  const dining: any[] = Array.isArray(hotel.dining) ? hotel.dining : [];
  const experiences: any[] = Array.isArray(hotel.experiences) ? hotel.experiences : [];
  const reviews: any[] = Array.isArray(hotel.reviews) ? hotel.reviews : [];
  const offers: any[] = Array.isArray(hotel.offers) ? hotel.offers : [];
  const policies: any = hotel.policies || {};
  const faqs: any[] = Array.isArray(hotel.faqs) ? hotel.faqs : [];
  const similarHotels: any[] = Array.isArray(hotel.similarHotels) ? hotel.similarHotels : [];

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />

      {hotel.isPreview && (
        <div
          style={{
            background: '#D9B779',
            color: '#172A20',
            padding: '10px 24px',
            textAlign: 'center',
            fontSize: '13px',
            fontWeight: 700,
          }}
        >
          ADMIN PREVIEW MODE — Status: {hotel.status} (Not visible to public visitors)
        </div>
      )}

      {/* 1. Breadcrumb & 3. Hotel Name and Location */}
      <section className="container-terraa" style={{ paddingTop: '36px', paddingBottom: '28px' }}>
        <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#6B6B63' }}>
          <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>Home</Link> /{' '}
          <Link to="/hotels" style={{ color: 'inherit', textDecoration: 'none' }}>Hotels</Link> /{' '}
          <span>{hotel.name}</span>
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '20px' }}>
          <div>
            <p className="lbl">
              {hotel.category} · {hotel.city}, {hotel.state}
            </p>
            <h1 className="serif" style={{ margin: '0 0 8px', fontSize: '54px', lineHeight: 1.05 }}>
              {hotel.h1Title || hotel.name}
            </h1>
            <p style={{ margin: 0, fontSize: '14px', color: '#4A4B44' }}>
              {hotel.address}, {hotel.city}, {hotel.state} {hotel.postalCode || ''}
              {hotel.verifiedRating && (
                <strong style={{ marginLeft: '14px', color: '#203B2A' }}>
                  ★ {hotel.verifiedRating} ({hotel.verifiedReviewCount} verified reviews)
                </strong>
              )}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() =>
                openEnquiryModal({
                  hotelId: hotel.id,
                  hotelName: hotel.name,
                  destination: hotel.city,
                  source: 'HOTEL_DETAIL',
                })
              }
              className="btn-outline"
            >
              Enquire Directly
            </button>
            <a href="#rooms-section" className="btn-primary">
              Select Room
            </a>
          </div>
        </div>
      </section>

      {/* 2. Image Gallery */}
      <section className="container-terraa" style={{ paddingBottom: '44px' }}>
        <div className="card-terraa" style={{ overflow: 'hidden' }}>
          <div style={{ height: '480px', overflow: 'hidden', background: '#172A20' }}>
            <img
              className="img"
              src={activeImage.imageUrl}
              alt={activeImage.altText || hotel.name}
            />
          </div>
          {images.length > 1 && (
            <div style={{ display: 'flex', gap: '10px', padding: '12px', overflowX: 'auto', background: '#FFFFFF' }}>
              {images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  style={{
                    border: idx === activeImageIdx ? '2px solid #203B2A' : '1px solid #E6E0D4',
                    padding: 0,
                    width: '120px',
                    height: '74px',
                    flexShrink: 0,
                    cursor: 'pointer',
                    overflow: 'hidden',
                    background: 'none',
                  }}
                >
                  <img className="img" src={img.imageUrl} alt={img.altText || `Photo ${idx + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 5. Booking Widget */}
      <section className="container-terraa" style={{ paddingBottom: '56px' }}>
        <p className="lbl" style={{ marginBottom: '10px' }}>RESERVE YOUR STAY AT {hotel.name.toUpperCase()}</p>
        <BookingSearchBar defaultHotelId={hotel.id} compact />
      </section>

      {/* 4. Description & 6. Amenities */}
      <section className="container-terraa" style={{ paddingBottom: '68px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '48px' }}>
          <div>
            <p className="lbl">ABOUT THE SANCTUARY</p>
            <h2 className="serif" style={{ margin: '0 0 16px', fontSize: '38px' }}>
              A Sense of Place in {hotel.city}
            </h2>
            <p style={{ margin: '0 0 18px', fontSize: '16px', lineHeight: 1.8, color: '#24251F' }}>
              {hotel.shortDescription}
            </p>
            <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.8, color: '#4A4B44', whiteSpace: 'pre-line' }}>
              {hotel.fullDescription}
            </p>
          </div>

          <div className="card-terraa" style={{ padding: '32px' }}>
            <p className="lbl">PROPERTY AMENITIES</p>
            <h3 className="serif" style={{ margin: '0 0 20px', fontSize: '30px' }}>
              Thoughtful Comforts
            </h3>
            <ul
              style={{
                listStyle: 'none',
                margin: 0,
                padding: 0,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '14px',
              }}
            >
              {amenities.map((am) => (
                <li key={am} style={{ fontSize: '14px', color: '#24251F', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ color: '#7F6432', fontWeight: 700 }}>◆</span> {am}
                </li>
              ))}
            </ul>

            <div style={{ marginTop: '28px', paddingTop: '20px', borderTop: '1px solid #E6E0D4', display: 'flex', gap: '28px', fontSize: '13px', color: '#4A4B44' }}>
              <div>
                <span className="lbl" style={{ display: 'block', marginBottom: '4px' }}>CHECK-IN</span>
                <strong>{hotel.checkInTime}</strong>
              </div>
              <div>
                <span className="lbl" style={{ display: 'block', marginBottom: '4px' }}>CHECK-OUT</span>
                <strong>{hotel.checkOutTime}</strong>
              </div>
              {hotel.destination && (
                <div>
                  <span className="lbl" style={{ display: 'block', marginBottom: '4px' }}>DESTINATION</span>
                  <Link to={`/destinations/${hotel.destination.slug}`} style={{ fontWeight: 700 }}>
                    {hotel.destination.name}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 7. Rooms and Suites */}
      <section id="rooms-section" style={{ background: '#ECE6DA', paddingTop: '72px', paddingBottom: '72px' }}>
        <div className="container-terraa">
          <p className="lbl">ACCOMMODATIONS</p>
          <h2 className="serif" style={{ margin: '0 0 32px', fontSize: '44px' }}>
            Rooms &amp; Suites
          </h2>

          {rooms.length === 0 ? (
            <div className="card-terraa" style={{ padding: '36px', textAlign: 'center' }}>
              <p style={{ margin: '0 0 16px', color: '#4A4B44' }}>
                Room inventory is currently managed via bespoke reservation desk for this sanctuary.
              </p>
              <button
                type="button"
                onClick={() => openEnquiryModal({ hotelId: hotel.id, hotelName: hotel.name, source: 'HOTEL_DETAIL' })}
                className="btn-primary"
              >
                Request Room Availability
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '24px' }}>
              {rooms.map((rm) => (
                <article
                  key={rm.id}
                  className="card-terraa"
                  onMouseEnter={() => trackEvent('room_view', { room_id: rm.id, room_name: rm.name })}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                  }}
                >
                  <div style={{ minHeight: '260px', overflow: 'hidden' }}>
                    <img
                      className="img"
                      loading="lazy"
                      src={rm.images?.[0]?.imageUrl || hotel.heroImage}
                      alt={rm.images?.[0]?.altText || rm.name}
                    />
                  </div>
                  <div style={{ padding: '32px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <p className="lbl" style={{ marginBottom: '8px' }}>
                        {rm.roomSize} · {rm.bedType} · UP TO {rm.maxOccupancy} GUESTS
                      </p>
                      <h3 className="serif" style={{ margin: '0 0 10px', fontSize: '32px' }}>
                        {rm.name}
                      </h3>
                      <p style={{ margin: '0 0 16px', fontSize: '14px', lineHeight: 1.65, color: '#4A4B44' }}>
                        {rm.description}
                      </p>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
                        {(Array.isArray(rm.amenities) ? rm.amenities : []).map((a: string) => (
                          <span key={a} style={{ fontSize: '11px', background: '#F4F0E8', padding: '4px 10px', color: '#4A4B44' }}>
                            {a}
                          </span>
                        ))}
                      </div>
                      <p style={{ margin: 0, fontSize: '12px', color: '#6B6B63' }}>
                        Meal plans: {(Array.isArray(rm.mealPlans) ? rm.mealPlans : ['CP']).join(', ')} · {rm.cancellationPolicy}
                      </p>
                    </div>

                    <div
                      style={{
                        marginTop: '20px',
                        paddingTop: '16px',
                        borderTop: '1px solid #E6E0D4',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                      }}
                    >
                      <div>
                        <span style={{ fontSize: '11px', color: '#6B6B63', textTransform: 'uppercase', letterSpacing: '.08em', display: 'block' }}>
                          Base Tariff
                        </span>
                        <strong style={{ fontSize: '22px', color: '#172A20' }}>
                          {formatInr(rm.baseRate)}
                        </strong>
                        <span style={{ fontSize: '12px', color: '#6B6B63' }}> / night + taxes</span>
                      </div>
                      <Link
                        to={`/book?hotelId=${encodeURIComponent(hotel.id)}&roomId=${encodeURIComponent(rm.id)}`}
                        className="btn-primary"
                      >
                        Book This Suite
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 8. Dining & 9. Experiences */}
      {(dining.length > 0 || experiences.length > 0) && (
        <section className="container-terraa" style={{ paddingTop: '72px', paddingBottom: '56px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '40px' }}>
            {dining.length > 0 && (
              <div>
                <p className="lbl">CULINARY</p>
                <h2 className="serif" style={{ margin: '0 0 24px', fontSize: '38px' }}>
                  Dining &amp; Lounges
                </h2>
                <div style={{ display: 'grid', gap: '18px' }}>
                  {dining.map((d: any, i: number) => (
                    <div key={i} className="card-terraa" style={{ padding: '24px' }}>
                      <p className="lbl" style={{ marginBottom: '6px' }}>
                        {d.cuisine || 'REGIONAL TABLE'} {d.timings ? `· ${d.timings}` : ''}
                      </p>
                      <h3 className="serif" style={{ margin: '0 0 8px', fontSize: '26px' }}>{d.name}</h3>
                      <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.65, color: '#4A4B44' }}>
                        {d.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {experiences.length > 0 && (
              <div>
                <p className="lbl">CURATED BY OUR HOSTS</p>
                <h2 className="serif" style={{ margin: '0 0 24px', fontSize: '38px' }}>
                  Property Experiences
                </h2>
                <div style={{ display: 'grid', gap: '18px' }}>
                  {experiences.map((exp: any) => (
                    <div key={exp.id} className="card-terraa" style={{ padding: '24px' }}>
                      <p className="lbl" style={{ marginBottom: '6px' }}>
                        {exp.category} {exp.duration ? `· ${exp.duration}` : ''}
                      </p>
                      <h3 className="serif" style={{ margin: '0 0 8px', fontSize: '26px' }}>{exp.title}</h3>
                      <p style={{ margin: '0 0 14px', fontSize: '14px', lineHeight: 1.65, color: '#4A4B44' }}>
                        {exp.shortDescription}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          openEnquiryModal({
                            hotelId: hotel.id,
                            hotelName: hotel.name,
                            enquiryType: 'EXPERIENCE',
                            source: 'HOTEL_DETAIL',
                            prefillMessage: `Enquiry for ${exp.title}`,
                          })
                        }
                        className="btn-outline"
                        style={{ padding: '9px 16px', fontSize: '12px' }}
                      >
                        {exp.ctaText || 'Enquire'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 12. Offers at this Property */}
      {offers.length > 0 && (
        <section className="container-terraa" style={{ paddingBottom: '56px' }}>
          <p className="lbl">DIRECT PRIVILEGES</p>
          <h2 className="serif" style={{ margin: '0 0 24px', fontSize: '38px' }}>
            Applicable Offers
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px' }}>
            {offers.map((o: any) => (
              <div key={o.id} className="card-terraa" style={{ padding: '26px' }}>
                {o.promoCode && <p className="lbl">PROMO CODE: {o.promoCode}</p>}
                <h3 className="serif" style={{ margin: '0 0 8px', fontSize: '26px' }}>{o.title}</h3>
                <p style={{ margin: '0 0 16px', fontSize: '14px', color: '#4A4B44', lineHeight: 1.6 }}>
                  {o.description}
                </p>
                <Link
                  to={`/book?hotelId=${encodeURIComponent(hotel.id)}${o.promoCode ? `&promo=${encodeURIComponent(o.promoCode)}` : ''}`}
                  className="btn-primary"
                  style={{ padding: '10px 18px', fontSize: '12px' }}
                >
                  Apply Offer
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 10. Location & Property Contact + 13. Policies */}
      <section className="container-terraa" style={{ paddingBottom: '64px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '32px' }}>
          <div className="card-terraa" style={{ padding: '32px' }}>
            <p className="lbl">LOCATION &amp; DIRECT DESK</p>
            <h2 className="serif" style={{ margin: '0 0 14px', fontSize: '32px' }}>
              Getting Here
            </h2>
            <p style={{ margin: '0 0 12px', fontSize: '15px', lineHeight: 1.65 }}>
              <strong>{hotel.name}</strong><br />
              {hotel.address}, {hotel.city}, {hotel.state} {hotel.postalCode || ''}, {hotel.country}
            </p>
            <p style={{ margin: '0 0 8px', fontSize: '14px' }}>
              <strong>Property Phone:</strong>{' '}
              <a href={`tel:${hotel.phone}`}>{hotel.phone}</a>
            </p>
            <p style={{ margin: '0 0 18px', fontSize: '14px' }}>
              <strong>Property Email:</strong>{' '}
              <a href={`mailto:${hotel.email}`}>{hotel.email}</a>
            </p>
            {hotel.latitude && hotel.longitude && (
              <a
                href={`https://maps.google.com/?q=${hotel.latitude},${hotel.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="btn-outline"
                style={{ fontSize: '12px', padding: '10px 16px' }}
              >
                Open in Google Maps ↗
              </a>
            )}
          </div>

          <div className="card-terraa" style={{ padding: '32px' }}>
            <p className="lbl">GOOD TO KNOW</p>
            <h2 className="serif" style={{ margin: '0 0 14px', fontSize: '32px' }}>
              Resident Policies
            </h2>
            <div style={{ display: 'grid', gap: '12px', fontSize: '14px', lineHeight: 1.6, color: '#4A4B44' }}>
              {policies.cancellation && (
                <p style={{ margin: 0 }}><strong>Cancellation:</strong> {policies.cancellation}</p>
              )}
              {policies.childPolicy && (
                <p style={{ margin: 0 }}><strong>Child Policy:</strong> {policies.childPolicy}</p>
              )}
              {policies.petPolicy && (
                <p style={{ margin: 0 }}><strong>Pet Policy:</strong> {policies.petPolicy}</p>
              )}
              {policies.idRequirement && (
                <p style={{ margin: 0 }}><strong>Identification:</strong> {policies.idRequirement}</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 11. Verified Guest Reviews & 14. FAQs */}
      {(reviews.length > 0 || faqs.length > 0) && (
        <section className="container-terraa" style={{ paddingBottom: '68px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '40px' }}>
            {reviews.length > 0 && (
              <div>
                <p className="lbl">VERIFIED STAYS</p>
                <h2 className="serif" style={{ margin: '0 0 20px', fontSize: '36px' }}>
                  Guest Reviews
                </h2>
                <div style={{ display: 'grid', gap: '16px' }}>
                  {reviews.map((r: any) => (
                    <div key={r.id} className="card-terraa" style={{ padding: '24px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <strong style={{ fontSize: '14px' }}>{r.guestName}</strong>
                        <span style={{ color: '#7F6432', fontSize: '13px' }}>{'★'.repeat(r.rating)}</span>
                      </div>
                      <p style={{ margin: '0 0 8px', fontSize: '14px', lineHeight: 1.65, color: '#4A4B44' }}>
                        “{r.review}”
                      </p>
                      <span style={{ fontSize: '12px', color: '#6B6B63' }}>
                        Verified Resident {r.stayDate ? `· ${r.stayDate}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {faqs.length > 0 && (
              <div>
                <p className="lbl">QUESTIONS</p>
                <h2 className="serif" style={{ margin: '0 0 20px', fontSize: '36px' }}>
                  Property FAQs
                </h2>
                <div style={{ display: 'grid', gap: '14px' }}>
                  {faqs.map((f: any, idx: number) => (
                    <details key={idx} className="card-terraa" style={{ padding: '18px 22px' }}>
                      <summary style={{ fontWeight: 700, cursor: 'pointer', fontSize: '15px' }}>
                        {f.question}
                      </summary>
                      <p style={{ margin: '12px 0 0', fontSize: '14px', lineHeight: 1.65, color: '#4A4B44' }}>
                        {f.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 15. Similar Hotels */}
      {similarHotels.length > 0 && (
        <section className="container-terraa" style={{ paddingBottom: '72px' }}>
          <p className="lbl">CONTINUE EXPLORING</p>
          <h2 className="serif" style={{ margin: '0 0 28px', fontSize: '38px' }}>
            Other Terraa Sanctuaries
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '28px' }}>
            {similarHotels.map((sh: any) => (
              <HotelCard key={sh.id} hotel={sh} />
            ))}
          </div>
        </section>
      )}

      {/* 16. Final Booking CTA */}
      <section style={{ background: '#203B2A', color: '#F4F0E8', padding: '64px 0', borderBottom: '1px solid rgba(244,240,232,0.12)' }}>
        <div className="container-terraa" style={{ textAlign: 'center' }}>
          <p className="lbl" style={{ color: '#D9B779' }}>BEGIN YOUR JOURNEY</p>
          <h2 className="serif" style={{ margin: '0 0 16px', fontSize: '44px', color: '#F4F0E8' }}>
            Ready to Experience {hotel.name}?
          </h2>
          <p style={{ margin: '0 auto 28px', maxWidth: '540px', color: 'rgba(244,240,232,0.85)', lineHeight: 1.7 }}>
            Reserve online with instant direct privileges, or speak with our concierge for multi-room celebrations and private buyouts.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <Link to={`/book?hotelId=${encodeURIComponent(hotel.id)}`} className="btn-gold">
              Reserve Your Stay
            </Link>
            <button
              type="button"
              onClick={() =>
                openEnquiryModal({
                  hotelId: hotel.id,
                  hotelName: hotel.name,
                  enquiryType: 'WEDDING_EVENT',
                  source: 'WEDDING_EVENTS',
                })
              }
              style={{
                background: 'transparent',
                color: '#F4F0E8',
                border: '1px solid rgba(244,240,232,0.45)',
                padding: '14px 24px',
                font: '700 13px/1 Manrope, sans-serif',
                letterSpacing: '.08em',
                textTransform: 'uppercase',
                cursor: 'pointer',
              }}
            >
              Weddings &amp; Events Enquiry
            </button>
          </div>
        </div>
      </section>

      <SiteFooter showNewsletter={false} />
    </div>
  );
}
