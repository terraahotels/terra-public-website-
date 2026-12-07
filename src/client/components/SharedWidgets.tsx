import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSiteData } from '../context/SiteDataContext';
import { BookingWidget, BookingDrawer } from './BookingWidget';

export function formatInr(amount?: number | null): string {
  if (amount === undefined || amount === null || Number.isNaN(Number(amount))) return '';
  return `₹${Number(amount).toLocaleString('en-IN')}`;
}

/**
 * Compatibility wrapper — renders the single unified BookingWidget bar.
 */
export function BookingSearchBar({
  defaultDestination = '',
  defaultHotelId = '',
}: {
  defaultDestination?: string;
  defaultHotelId?: string;
  compact?: boolean;
}) {
  return (
    <BookingWidget
      layout="bar"
      tone="light"
      sourcePage="HOME_HERO"
      defaultDestination={defaultDestination}
      defaultHotelId={defaultHotelId}
    />
  );
}

export function HotelCard({ hotel }: { hotel: any }) {
  const { openBookingDrawer } = useSiteData();
  const amenities: string[] = Array.isArray(hotel.amenities) ? hotel.amenities.slice(0, 4) : [];
  const isComingSoon = hotel.status === 'COMING_SOON';

  return (
    <article
      className="card-terraa lift"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      <Link
        to={`/hotels/${hotel.slug}`}
        style={{ display: 'block', height: '250px', overflow: 'hidden', position: 'relative', background: '#0E1A22' }}
      >
        <img
          className="img"
          loading="lazy"
          src={hotel.heroImage || hotel.images?.[0]?.imageUrl || '/images/hotel-tree-valley.jpg'}
          alt={hotel.heroAlt || hotel.name}
          style={isComingSoon ? { filter: 'saturate(0.75) brightness(0.88)' } : undefined}
        />
        <div
          style={{
            position: 'absolute',
            top: '14px',
            left: '14px',
            right: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          {hotel.category && <span className="badge-dark">{hotel.category}</span>}
          {isComingSoon && (
            <span
              style={{
                background: '#E6BE55',
                color: '#0E1A22',
                padding: '5px 10px',
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
              }}
            >
              Opening Soon
            </span>
          )}
        </div>
      </Link>

      <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '8px',
          }}
        >
          <p className="eyebrow" style={{ margin: 0 }}>
            {hotel.city}, {hotel.state}
          </p>
          {hotel.verifiedRating && (
            <span
              title={`${hotel.verifiedReviewCount} verified guest review(s)`}
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#0E1A22',
                background: '#F4F0E8',
                padding: '4px 8px',
                border: '1px solid #DAD3C4',
              }}
            >
              ★ {hotel.verifiedRating} ({hotel.verifiedReviewCount})
            </span>
          )}
        </div>

        <h3 className="serif" style={{ margin: '0 0 10px', fontSize: '28px', lineHeight: 1.15 }}>
          <Link to={`/hotels/${hotel.slug}`} style={{ color: '#0E1A22', textDecoration: 'none' }}>
            {hotel.name}
          </Link>
        </h3>

        <p style={{ margin: '0 0 16px', fontSize: '14px', lineHeight: 1.65, color: '#4A4B44', flex: 1 }}>
          {hotel.shortDescription}
        </p>

        {amenities.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '18px' }}>
            {amenities.map((am) => (
              <span
                key={am}
                style={{
                  fontSize: '11px',
                  color: '#4A4B44',
                  background: '#F4F0E8',
                  border: '1px solid #E6E0D4',
                  padding: '4px 9px',
                }}
              >
                {am}
              </span>
            ))}
          </div>
        )}

        <div
          style={{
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
            {isComingSoon ? (
              <span style={{ fontSize: '12px', color: '#7A6334', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                Register Interest
              </span>
            ) : hotel.startingPrice ? (
              <>
                <span style={{ display: 'block', fontSize: '10px', color: '#6B6B63', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                  Indicative from
                </span>
                <strong className="tabular" style={{ fontSize: '18px', color: '#0E1A22' }}>
                  {formatInr(hotel.startingPrice)}
                </strong>
                <span style={{ fontSize: '12px', color: '#6B6B63' }}> / night</span>
              </>
            ) : (
              <span style={{ fontSize: '12px', color: '#6B6B63' }}>Tariffs on request</span>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <Link to={`/hotels/${hotel.slug}`} className="btn-outline" style={{ padding: '10px 14px', fontSize: '11px' }}>
              Explore
            </Link>
            {!isComingSoon && (
              <button
                type="button"
                onClick={() =>
                  openBookingDrawer({
                    hotelSlug: hotel.slug,
                    hotelId: hotel.id,
                    hotelName: hotel.name,
                    sourcePage: 'HOTELS_LIST',
                  })
                }
                className="btn-crimson"
                style={{ padding: '10px 14px', fontSize: '11px' }}
              >
                Request Stay
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Compatibility alias — renders the unified V4 BookingDrawer.
 */
export function EnquiryModal() {
  return <BookingDrawer />;
}

export function ConsentBanner() {
  const { consentGranted, setConsent, bootstrap } = useSiteData();
  const { pathname } = useLocation();
  const [hydrated, setHydrated] = useState(false);

  React.useEffect(() => {
    setHydrated(true);
  }, []);

  if (!hydrated || pathname.startsWith('/admin') || consentGranted !== null || bootstrap?.analytics?.consentBannerEnabled === false) {
    return null;
  }

  return (
    <aside
      aria-label="Cookie preferences"
      style={{
        position: 'fixed',
        bottom: '20px',
        left: '20px',
        right: '20px',
        maxWidth: '680px',
        margin: '0 auto',
        zIndex: 55,
        background: '#0E1A22',
        color: '#F4F0E8',
        border: '1px solid rgba(230, 190, 85, 0.35)',
        padding: '18px 24px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.32)',
      }}
    >
      <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.55, flex: '1 1 320px', color: 'rgba(244,240,232,0.88)' }}>
        We use essential cookies for booking requests and optional analytics cookies to improve your experience.{' '}
        <Link to="/legal/cookie-policy" style={{ color: '#E6BE55' }}>
          Cookie Policy
        </Link>
      </p>
      <div style={{ display: 'flex', gap: '10px' }}>
        <button
          type="button"
          onClick={() => setConsent(false)}
          className="btn-outline-light"
          style={{ padding: '9px 14px', fontSize: '11px' }}
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={() => setConsent(true)}
          className="btn-gold"
          style={{ padding: '9px 14px', fontSize: '11px' }}
        >
          Accept All
        </button>
      </div>
    </aside>
  );
}
