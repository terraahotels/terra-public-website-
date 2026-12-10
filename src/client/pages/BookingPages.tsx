import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { BookingWidget } from '../components/BookingWidget';
import { useSiteData } from '../context/SiteDataContext';

export function BookingCheckoutPage() {
  const [searchParams] = useSearchParams();
  const hotelSlug = searchParams.get('hotel') || '';
  const hotelId = searchParams.get('hotelId') || '';
  const destination = searchParams.get('destination') || '';
  const roomName = searchParams.get('room') || '';
  const promoCode = searchParams.get('promo') || '';
  const checkIn = searchParams.get('checkIn') || undefined;
  const checkOut = searchParams.get('checkOut') || undefined;
  const adults = searchParams.get('adults') ? Number(searchParams.get('adults')) : 2;
  const children = searchParams.get('children') ? Number(searchParams.get('children')) : 0;
  const rooms = searchParams.get('rooms') ? Number(searchParams.get('rooms')) : 1;

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />

      <section style={{ background: '#0E1A22', color: '#F4F0E8', padding: '56px 0 48px' }}>
        <div className="container-terraa">
          <p className="eyebrow-light">DIRECT RESERVATION REQUEST</p>
          <h1 className="serif hero-title" style={{ margin: '0 0 12px', fontSize: '41px', lineHeight: 1.08 }}>
            Request Your Stay at Terraa Hotels
          </h1>
          <p style={{ margin: 0, maxWidth: '640px', color: 'rgba(244,240,232,0.8)', fontSize: '15.5px' }}>
            Submit your preferred dates and property below. We immediately email your reference number and open a pre-filled WhatsApp chat with our Himachal Pradesh reservations team.
          </p>
        </div>
      </section>

      <section style={{ padding: '48px 0 88px' }}>
        <div
          className="container-terraa grid-2-mobile-1"
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.35fr) 360px',
            gap: '36px',
            alignItems: 'start',
          }}
        >
          <div className="card-terraa" style={{ padding: '32px', borderTop: '3px solid #A8262C' }}>
            <BookingWidget
              layout="stack"
              tone="light"
              sourcePage="BOOK_PAGE"
              defaultHotelSlug={hotelSlug}
              defaultHotelId={hotelId}
              defaultDestination={destination}
              defaultRoomName={roomName}
              defaultPromoCode={promoCode}
              defaultCheckIn={checkIn}
              defaultCheckOut={checkOut}
              defaultAdults={adults}
              defaultChildren={children}
              defaultRooms={rooms}
            />
          </div>

          <aside style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="card-terraa" style={{ padding: '26px', background: '#0E1A22', color: '#F4F0E8' }}>
              <p className="eyebrow-light">HOW IT WORKS</p>
              <ol style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '12px', fontSize: '13.5px', lineHeight: 1.6, color: 'rgba(244,240,232,0.85)' }}>
                <li>Choose your Terraa property, dates, and guest count.</li>
                <li>Receive an instant reference number (<code style={{ color: '#E6BE55' }}>TH-REQ-XXXXXX</code>) by email.</li>
                <li>Continue directly on WhatsApp with our reservations desk to confirm room availability, meal plans, and transfers.</li>
              </ol>
            </div>
            <div className="card-terraa" style={{ padding: '24px', fontSize: '13.5px', color: '#4A4B44', lineHeight: 1.65 }}>
              <strong style={{ color: '#0E1A22', display: 'block', marginBottom: '6px' }}>
                No online advance payment required
              </strong>
              Submitting a request does not charge your card. Your booking is confirmed only after our team confirms room availability and tariff with you.
            </div>
          </aside>
        </div>
      </section>

      <SiteFooter showNewsletter={false} />
    </div>
  );
}

export function BookingThankYouPage() {
  const [searchParams] = useSearchParams();
  const ref = searchParams.get('ref') || '';
  const { bootstrap } = useSiteData();

  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // 1. Hydrate immediately from sessionStorage if just submitted
    try {
      const saved = sessionStorage.getItem('terraa_last_request');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!ref || parsed.ref === ref) {
          setSummary(parsed);
          setLoading(false);
        }
      }
    } catch {}

    // 2. Always verify / fetch safe summary from server when ref is present
    if (!ref) {
      setLoading(false);
      return;
    }

    fetch(`/api/v1/booking-requests/${encodeURIComponent(ref)}/summary`)
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res?.success && res.data) {
          setSummary((prev: any) => ({
            ...prev,
            ...res.data,
            waText: prev?.waText || res.data.waText || '',
          }));
        }
      })
      .finally(() => setLoading(false));
  }, [ref]);

  const handleWhatsAppClick = () => {
    if (ref) {
      fetch(`/api/v1/booking-requests/${encodeURIComponent(ref)}/whatsapp-click`, {
        method: 'POST',
      }).catch(() => {});
    }
  };

  const handleCopy = async () => {
    const text = summary?.waText || `Booking Request Ref: ${ref}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  };

  const headline = bootstrap?.bookingConfig?.bookingForm?.thankYouHeadline || 'Booking request received';
  const subtext =
    bootstrap?.bookingConfig?.bookingForm?.thankYouSubtext ||
    'Our reservations team has received your request and will confirm room availability shortly.';

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />

      <section style={{ padding: '64px 0 96px' }}>
        <div className="container-terraa" style={{ maxWidth: '760px' }}>
          <div className="card-terraa" style={{ borderTop: '3px solid #A8262C', overflow: 'hidden' }}>
            <div style={{ background: '#0E1A22', color: '#F4F0E8', padding: '32px 34px' }}>
              <p className="eyebrow-light">REQUEST CONFIRMED IN OUR SYSTEM</p>
              <h1 className="serif" style={{ margin: '0 0 10px', fontSize: '34px', lineHeight: 1.1, color: '#F4F0E8' }}>
                {headline}
              </h1>
              <p style={{ margin: 0, fontSize: '15px', color: 'rgba(244,240,232,0.82)', lineHeight: 1.6 }}>
                {subtext}
              </p>
              {ref && (
                <div
                  style={{
                    marginTop: '18px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 14px',
                    background: '#14232E',
                    border: '1px solid rgba(230, 190, 85, 0.4)',
                  }}
                >
                  <span style={{ fontSize: '11px', letterSpacing: '0.16em', textTransform: 'uppercase', color: '#E6BE55' }}>
                    Reference
                  </span>
                  <strong className="tabular" style={{ fontSize: '16px', color: '#FFFFFF', letterSpacing: '0.06em' }}>
                    {ref}
                  </strong>
                </div>
              )}
            </div>

            <div style={{ padding: '32px 34px' }}>
              {loading ? (
                <p style={{ color: '#6B6B63' }}>Loading your request summary...</p>
              ) : summary ? (
                <>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                      gap: '16px',
                      paddingBottom: '22px',
                      borderBottom: '1px solid #E6E0D4',
                      marginBottom: '24px',
                    }}
                  >
                    <div>
                      <div className="eyebrow" style={{ marginBottom: '4px' }}>Property</div>
                      <div style={{ fontWeight: 700, color: '#0E1A22' }}>{summary.hotelName}</div>
                    </div>
                    <div>
                      <div className="eyebrow" style={{ marginBottom: '4px' }}>Dates</div>
                      <div className="tabular" style={{ fontWeight: 700, color: '#0E1A22' }}>
                        {summary.checkInFormatted || summary.checkIn} → {summary.checkOutFormatted || summary.checkOut} ({summary.nights}N)
                      </div>
                    </div>
                    <div>
                      <div className="eyebrow" style={{ marginBottom: '4px' }}>Guests &amp; Rooms</div>
                      <div style={{ fontWeight: 700, color: '#0E1A22' }}>
                        {summary.adults} Adult(s), {summary.children} Child(ren) · {summary.rooms} Room(s)
                      </div>
                    </div>
                  </div>

                  {/* Primary WhatsApp Action */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '22px' }}>
                    {summary.whatsappUrl && (
                      <a
                        href={summary.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleWhatsAppClick}
                        className="btn-whatsapp"
                      >
                        Open WhatsApp Chat →
                      </a>
                    )}
                    <button type="button" onClick={handleCopy} className="btn-outline">
                      {copied ? 'Copied Request Details ✓' : 'Copy Request Message'}
                    </button>
                  </div>

                  {summary.desktopMode === 'QR' && summary.whatsappUrl && (
                    <div
                      style={{
                        padding: '18px',
                        background: '#F4F0E8',
                        border: '1px solid #DAD3C4',
                        marginBottom: '22px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '18px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=132x132&data=${encodeURIComponent(summary.whatsappUrl)}`}
                        alt="Scan to open WhatsApp on your phone"
                        width={132}
                        height={132}
                        style={{ background: '#FFFFFF', padding: '6px', border: '1px solid #DAD3C4' }}
                      />
                      <div style={{ flex: '1 1 220px' }}>
                        <div style={{ fontWeight: 700, color: '#0E1A22', marginBottom: '4px' }}>
                          Continue on your phone
                        </div>
                        <p style={{ margin: 0, fontSize: '13px', color: '#6B6B63', lineHeight: 1.55 }}>
                          Scan this QR code with your phone camera to open WhatsApp with your pre-filled stay request.
                        </p>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p style={{ color: '#4A4B44', marginBottom: '20px' }}>
                  Your booking request has been logged. Please check your email inbox for confirmation details.
                </p>
              )}

              <div
                style={{
                  padding: '14px 16px',
                  background: '#F4F0E8',
                  borderLeft: '3px solid #7A6334',
                  fontSize: '13px',
                  color: '#4A4B44',
                  lineHeight: 1.6,
                  marginBottom: '24px',
                }}
              >
                <strong>Please note:</strong> This is a booking request, not a confirmed reservation. Your stay is confirmed only after our reservations desk verifies room availability and sends your final confirmation.
              </div>

              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <Link to="/hotels" className="btn-ink">
                  Explore More Stays
                </Link>
                <Link to="/" className="btn-outline">
                  Return Home
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <SiteFooter showNewsletter={false} />
    </div>
  );
}

export function ManageBookingPage() {
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<any>(null);
  const { openBookingDrawer } = useSiteData();

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setBooking(null);
    try {
      const resp = await fetch('/api/v1/bookings/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingReference: reference.trim(), email: email.trim() }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        setError(json.error || 'Reservation not found. Please check your reference number and email.');
      } else {
        setBooking(json.data);
      }
    } catch {
      setError('Could not look up reservation right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />

      <section style={{ background: '#0E1A22', color: '#F4F0E8', padding: '56px 0' }}>
        <div className="container-terraa">
          <p className="eyebrow-light">RESERVATION LOOKUP</p>
          <h1 className="serif" style={{ margin: '0 0 10px', fontSize: '38px', color: '#F4F0E8' }}>
            Manage Your Confirmed Stay
          </h1>
          <p style={{ margin: 0, color: 'rgba(244,240,232,0.8)', maxWidth: '600px' }}>
            Enter your confirmed booking reference and email address, or submit a new stay request.
          </p>
        </div>
      </section>

      <section style={{ padding: '56px 0 88px' }}>
        <div className="container-terraa" style={{ maxWidth: '680px' }}>
          <form onSubmit={handleLookup} className="card-terraa" style={{ padding: '32px', display: 'grid', gap: '16px' }}>
            <div>
              <label className="eyebrow" style={{ display: 'block', marginBottom: '6px' }}>
                Booking Reference
              </label>
              <input
                required
                className="input-terraa"
                placeholder="TR-BK-..."
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
            <div>
              <label className="eyebrow" style={{ display: 'block', marginBottom: '6px' }}>
                Guest Email
              </label>
              <input
                required
                type="email"
                className="input-terraa"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {error && <p style={{ margin: 0, color: '#A8262C', fontSize: '13px', fontWeight: 600 }}>{error}</p>}
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button type="submit" disabled={loading} className="btn-crimson">
                {loading ? 'Searching...' : 'Look Up Reservation'}
              </button>
              <button
                type="button"
                onClick={() => openBookingDrawer({ sourcePage: 'BOOK_PAGE' })}
                className="btn-outline"
              >
                New Stay Request
              </button>
            </div>
          </form>

          {booking && (
            <div className="card-terraa" style={{ marginTop: '24px', padding: '28px' }}>
              <p className="eyebrow">{booking.bookingStatus}</p>
              <h2 className="serif" style={{ margin: '0 0 8px', fontSize: '25px', color: '#0E1A22' }}>
                {booking.hotel?.name}
              </h2>
              <p style={{ margin: '0 0 12px', fontSize: '14px', color: '#4A4B44' }}>
                Guest: <strong>{booking.guestName}</strong> · Ref: <strong>{booking.bookingReference}</strong>
              </p>
              <p style={{ margin: 0, fontSize: '14px', color: '#4A4B44' }}>
                Dates: {String(booking.checkIn).slice(0, 10)} to {String(booking.checkOut).slice(0, 10)} ({booking.nights} nights)
              </p>
            </div>
          )}
        </div>
      </section>

      <SiteFooter showNewsletter={false} />
    </div>
  );
}
