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

const CARD_PIN = (
  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M8 15s5-4.6 5-8.5A5 5 0 0 0 3 6.5C3 10.4 8 15 8 15z" />
    <circle cx="8" cy="6.5" r="1.8" />
  </svg>
);

/** Hotel card (design-reference/pages/Hotels.dc.html): photo with type and place pills, details below. */
export function HotelCard({ hotel }: { hotel: any }) {
  const { openBookingDrawer } = useSiteData();
  const isComingSoon = hotel.status === 'COMING_SOON';
  const place: string = hotel.destination?.name || hotel.city || '';

  return (
    <article className="hc">
      <Link to={`/hotels/${hotel.slug}`} className="hc__img lift">
        <img
          className="img"
          loading="lazy"
          decoding="async"
          src={hotel.heroImage || hotel.images?.[0]?.imageUrl || '/images/hotel-tree-valley.jpg'}
          alt={hotel.heroAlt || hotel.images?.[0]?.altText || hotel.name}
          style={isComingSoon ? { filter: 'saturate(0.75) brightness(0.88)' } : undefined}
        />
        <span className="hc__shade" />
        {hotel.category && <span className="hc__type">{String(hotel.category).toUpperCase()}</span>}
        {isComingSoon && <span className="hc__soon">OPENING SOON</span>}
        {place && (
          <span className="hc__place">
            {CARD_PIN}
            {place.toUpperCase()}
          </span>
        )}
      </Link>

      <div className="hc__row">
        <div>
          <p className="hc__where">
            {CARD_PIN}
            <span>{hotel.city || place}</span>
            {hotel.state && <span className="hc__state">· {hotel.state}</span>}
          </p>
          <h2 className="hc__name serif">
            <Link to={`/hotels/${hotel.slug}`}>{String(hotel.name).replace(/\s+by\s+Terraa\s+Hotels\s*$/i, '')}</Link>
          </h2>
          <p className="hc__by">By Terraa Hotels</p>
          {hotel.shortDescription && <p className="hc__desc">{hotel.shortDescription}</p>}
        </div>
        {!isComingSoon && hotel.startingPrice ? (
          <div className="hc__price">
            <p>From</p>
            <p className="serif tabular">{formatInr(hotel.startingPrice)}</p>
            <p>per night</p>
          </div>
        ) : null}
      </div>

      <div className="hc__foot">
        <span className="hc__rating">
          {hotel.verifiedRating ? (
            <>
              Guest rating <strong>★ {hotel.verifiedRating}</strong> · {hotel.verifiedReviewCount} reviews
            </>
          ) : isComingSoon ? (
            'Register your interest'
          ) : !hotel.startingPrice ? (
            'Tariffs on request'
          ) : null}
        </span>
        <Link to={`/hotels/${hotel.slug}`} className="ul">
          View hotel
        </Link>
        {!isComingSoon && (
          <button
            type="button"
            className="hc__btn"
            onClick={() =>
              openBookingDrawer({
                hotelSlug: hotel.slug,
                hotelId: hotel.id,
                hotelName: hotel.name,
                sourcePage: 'HOTELS_LIST',
              })
            }
          >
            Check availability
          </button>
        )}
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
