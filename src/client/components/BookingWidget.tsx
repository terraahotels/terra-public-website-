import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  calculateNights,
  formatHumanDate,
  getTodayIsoDate,
  getTomorrowIsoDate,
  isValidIndianMobile,
} from '../../shared/validation/bookingRequest';
import { useSiteData, type SourcePageKey } from '../context/SiteDataContext';

export interface BookingWidgetProps {
  variant?: 'bar' | 'card' | 'page' | 'drawer';
  sourcePage?: SourcePageKey;
  defaultHotelSlug?: string;
  defaultHotelId?: string;
  lockHotel?: boolean;
  defaultDestination?: string;
  defaultRoomName?: string;
  defaultPromoCode?: string;
  defaultCheckIn?: string;
  defaultCheckOut?: string;
  defaultAdults?: number;
  defaultChildren?: number;
  defaultRooms?: number;
  defaultRequest?: string;
  enquiryType?: string;
  onClose?: () => void;
  onSuccess?: (result: BookingSubmitResult) => void;
}

export interface BookingSubmitResult {
  ref: string;
  leadId: string;
  whatsappUrl: string;
  waText: string;
  autoOpen: boolean;
  desktopMode: 'WEB' | 'QR';
  thankYouUrl: string;
  deduplicated?: boolean;
  hotelName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  rooms: number;
  fullName: string;
  phone: string;
  email: string;
}

export function BookingWidget({
  variant = 'card',
  sourcePage = 'HOME_HERO',
  defaultHotelSlug = '',
  defaultHotelId = '',
  lockHotel = false,
  defaultDestination = '',
  defaultRoomName = '',
  defaultPromoCode = '',
  defaultCheckIn,
  defaultCheckOut,
  defaultAdults = 2,
  defaultChildren = 0,
  defaultRooms = 1,
  defaultRequest = '',
  enquiryType = 'ROOM_BOOKING',
  onClose,
  onSuccess,
}: BookingWidgetProps) {
  const { bootstrap, attribution, trackEvent } = useSiteData();
  const navigate = useNavigate();

  const hotels = bootstrap.bookingConfig?.hotels || [];
  const formCfg = bootstrap.bookingConfig?.bookingForm || {
    maxRooms: 6,
    maxNights: 30,
    emailRequired: true,
    consentText:
      'By continuing you agree to be contacted about this request on email and WhatsApp. See our Privacy Policy.',
  };

  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const initialCheckIn = defaultCheckIn || getTomorrowIsoDate(todayIso);
  const initialCheckOut = defaultCheckOut || getTomorrowIsoDate(getTomorrowIsoDate(initialCheckIn));

  const [hotelSlug, setHotelSlug] = useState(defaultHotelSlug || 'any');
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [adults, setAdults] = useState(defaultAdults);
  const [children, setChildren] = useState(defaultChildren);
  const [rooms, setRooms] = useState(defaultRooms);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [specialRequest, setSpecialRequest] = useState(defaultRequest || '');
  const [companyHoneypot, setCompanyHoneypot] = useState('');

  // For 'bar' variant: Step 1 is compact horizontal bar; clicking "Request Stay" expands Step 2 inline
  const [stepTwoOpen, setStepTwoOpen] = useState(variant !== 'bar');
  const [guestPopoverOpen, setGuestPopoverOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (defaultHotelSlug) setHotelSlug(defaultHotelSlug);
  }, [defaultHotelSlug]);

  useEffect(() => {
    if (defaultRequest) setSpecialRequest(defaultRequest);
  }, [defaultRequest]);

  const nights = calculateNights(checkIn, checkOut);
  const selectedHotel = useMemo(
    () =>
      hotels.find(
        (h) =>
          (defaultHotelId && h.id === defaultHotelId) ||
          (hotelSlug && hotelSlug !== 'any' && h.slug === hotelSlug)
      ) || null,
    [hotels, hotelSlug, defaultHotelId]
  );

  const handleCheckInChange = (nextIn: string) => {
    setCheckIn(nextIn);
    if (calculateNights(nextIn, checkOut) <= 0) {
      setCheckOut(getTomorrowIsoDate(nextIn));
    }
  };

  const validateClient = (): boolean => {
    const errs: Record<string, string> = {};
    if (checkIn < todayIso) errs.checkIn = 'Check-in cannot be in the past.';
    if (nights <= 0) errs.checkOut = 'Check-out must be after check-in.';
    if (nights > (formCfg.maxNights || 30)) {
      errs.checkOut = `Maximum ${formCfg.maxNights || 30} nights per request.`;
    }
    if (fullName.trim().length < 2) errs.fullName = 'Please enter your full name.';
    if (!isValidIndianMobile(phone)) {
      errs.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    const emailReq = formCfg.emailRequired ?? formCfg.requireEmail ?? true;
    if (emailReq && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Please enter a valid email address.';
    } else if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (variant === 'bar' && !stepTwoOpen) {
      if (nights <= 0) {
        setErrorMsg('Please choose a check-out date after check-in.');
        return;
      }
      setStepTwoOpen(true);
      return;
    }

    if (!validateClient()) return;

    setSubmitting(true);
    try {
      const payload = {
        hotelSlug: hotelSlug === 'any' ? null : hotelSlug,
        hotelId: selectedHotel?.id || defaultHotelId || null,
        destination: selectedHotel?.destination?.name || defaultDestination || null,
        roomName: defaultRoomName || '',
        promoCode: defaultPromoCode || '',
        checkIn,
        checkOut,
        adults,
        children,
        rooms,
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        specialRequest: specialRequest.trim(),
        enquiryType,
        sourcePage,
        landingPage: attribution.landingPage || (typeof window !== 'undefined' ? window.location.pathname : '/'),
        utmSource: attribution.utmSource || undefined,
        utmMedium: attribution.utmMedium || undefined,
        utmCampaign: attribution.utmCampaign || undefined,
        company: companyHoneypot,
      };

      const resp = await fetch('/api/v1/booking-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await resp.json();
      if (!resp.ok || !json.success) {
        if (json.fieldErrors) {
          const flat: Record<string, string> = {};
          for (const [k, v] of Object.entries(json.fieldErrors)) {
            if (Array.isArray(v) && v[0]) flat[k] = String(v[0]);
          }
          setFieldErrors(flat);
        }
        setErrorMsg(json.error || 'Could not submit your booking request. Please check your details.');
        return;
      }

      const data = json.data;
      const result: BookingSubmitResult = {
        ref: data.ref,
        leadId: data.leadId,
        whatsappUrl: data.whatsappUrl || '',
        waText: data.waText || data.whatsappText || '',
        autoOpen: Boolean(data.autoOpen),
        desktopMode: data.desktopMode === 'QR' ? 'QR' : 'WEB',
        thankYouUrl: data.thankYouUrl || `/booking/thank-you?ref=${encodeURIComponent(data.ref)}`,
        deduplicated: Boolean(data.deduplicated),
        hotelName: selectedHotel?.name || defaultDestination || 'Any Terraa hotel',
        checkIn,
        checkOut,
        nights,
        adults,
        children,
        rooms,
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim(),
      };

      try {
        sessionStorage.setItem('terraa_last_request', JSON.stringify(result));
      } catch {}

      trackEvent('booking_request_submitted', {
        hotel_slug: hotelSlug,
        nights,
        rooms,
        adults,
        source_page: sourcePage,
      });

      if (result.autoOpen && result.whatsappUrl && typeof window !== 'undefined') {
        window.open(result.whatsappUrl, '_blank', 'noopener,noreferrer');
      }

      if (onSuccess) {
        onSuccess(result);
      } else {
        if (onClose) onClose();
        navigate(result.thankYouUrl);
      }
    } catch {
      setErrorMsg('Network error while sending your request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const maxRooms = formCfg.maxRooms || 6;

  // =========================================================================
  // VARIANT 1: HORIZONTAL BAR (Hero / Listing)
  // =========================================================================
  if (variant === 'bar') {
    return (
      <form onSubmit={handleSubmit} noValidate style={{ width: '100%' }}>
        <div className="booking-bar-grid">
          <div className="booking-bar-cell">
            <label htmlFor="bw-bar-hotel">Property</label>
            <select
              id="bw-bar-hotel"
              value={hotelSlug}
              onChange={(e) => setHotelSlug(e.target.value)}
              disabled={lockHotel}
            >
              <option value="any">Any Terraa hotel (Himachal)</option>
              {hotels.map((h) => (
                <option key={h.id} value={h.slug} disabled={h.status === 'COMING_SOON'}>
                  {h.name} — {h.city}
                  {h.status === 'COMING_SOON' ? ' (Opening Soon)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="booking-bar-cell">
            <label htmlFor="bw-bar-in">Check-in</label>
            <input
              id="bw-bar-in"
              type="date"
              min={todayIso}
              value={checkIn}
              onChange={(e) => handleCheckInChange(e.target.value)}
              className="tabular"
            />
          </div>

          <div className="booking-bar-cell">
            <label htmlFor="bw-bar-out">
              Check-out {nights > 0 ? `· ${nights}N` : ''}
            </label>
            <input
              id="bw-bar-out"
              type="date"
              min={getTomorrowIsoDate(checkIn)}
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="tabular"
            />
          </div>

          <div className="booking-bar-cell" style={{ position: 'relative' }}>
            <label>Guests &amp; Rooms</label>
            <button
              type="button"
              onClick={() => setGuestPopoverOpen((v) => !v)}
              style={{
                border: 0,
                background: 'none',
                padding: 0,
                textAlign: 'left',
                font: '600 14px/1.4 Manrope, sans-serif',
                color: '#0E1A22',
                cursor: 'pointer',
              }}
            >
              {adults} Adult{adults !== 1 ? 's' : ''}
              {children > 0 ? `, ${children} Child${children !== 1 ? 'ren' : ''}` : ''} · {rooms} Room
              {rooms !== 1 ? 's' : ''}
            </button>

            {guestPopoverOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  minWidth: '240px',
                  background: '#FFFFFF',
                  border: '1px solid #DAD3C4',
                  boxShadow: '0 16px 36px rgba(14,26,34,0.18)',
                  padding: '16px',
                  zIndex: 30,
                }}
              >
                <StepperRow label="Adults" value={adults} min={1} max={12} onChange={setAdults} />
                <StepperRow label="Children" value={children} min={0} max={8} onChange={setChildren} />
                <StepperRow label="Rooms" value={rooms} min={1} max={maxRooms} onChange={setRooms} />
                <button
                  type="button"
                  onClick={() => setGuestPopoverOpen(false)}
                  className="btn-ink"
                  style={{ width: '100%', padding: '10px', marginTop: '10px', fontSize: '11px' }}
                >
                  Done
                </button>
              </div>
            )}
          </div>

          <div className="booking-bar-submit" style={{ display: 'flex' }}>
            <button
              type="submit"
              disabled={submitting}
              className="btn-crimson"
              style={{
                width: '100%',
                minHeight: '64px',
                padding: '0 28px',
                whiteSpace: 'nowrap',
              }}
            >
              {stepTwoOpen ? (submitting ? 'Sending...' : 'Send & Open WhatsApp') : 'Request Stay'}
            </button>
          </div>
        </div>

        {/* Step 2 Drawer Expansion below Bar */}
        {stepTwoOpen && (
          <div
            style={{
              background: '#FFFFFF',
              border: '1px solid #DAD3C4',
              borderTop: 0,
              padding: '22px 24px',
              boxShadow: '0 24px 60px rgba(14, 26, 34, 0.2)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '14px',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <p style={{ margin: 0, fontSize: '13px', fontWeight: 600, color: '#0E1A22' }}>
                Complete your details — we will email your reference and open WhatsApp with our reservations desk.
              </p>
              <button
                type="button"
                onClick={() => setStepTwoOpen(false)}
                style={{
                  border: 0,
                  background: 'none',
                  color: '#6B6B63',
                  fontSize: '12px',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                Collapse
              </button>
            </div>

            <div
              className="grid-2-mobile-1"
              style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}
            >
              <div>
                <label style={labelStyle}>Full Name *</label>
                <input
                  className="input-terraa"
                  placeholder="Your full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
                {fieldErrors.fullName && <p style={errStyle}>{fieldErrors.fullName}</p>}
              </div>
              <div>
                <label style={labelStyle}>Mobile Number (India) *</label>
                <input
                  className="input-terraa"
                  type="tel"
                  placeholder="+91 98XXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
                {fieldErrors.phone && <p style={errStyle}>{fieldErrors.phone}</p>}
              </div>
              <div>
                <label style={labelStyle}>
                  Email Address {formCfg.emailRequired !== false ? '*' : '(Optional)'}
                </label>
                <input
                  className="input-terraa"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required={formCfg.emailRequired !== false}
                />
                {fieldErrors.email && <p style={errStyle}>{fieldErrors.email}</p>}
              </div>
            </div>

            <div style={{ marginTop: '12px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div style={{ flex: '1 1 280px' }}>
                <label style={labelStyle}>Special Request (Optional)</label>
                <input
                  className="input-terraa"
                  placeholder="Mountain view room, early check-in, meal preference..."
                  value={specialRequest}
                  onChange={(e) => setSpecialRequest(e.target.value)}
                  maxLength={500}
                />
              </div>
              <button type="submit" disabled={submitting} className="btn-crimson" style={{ minHeight: '46px' }}>
                {submitting ? 'Submitting...' : 'Confirm & Continue to WhatsApp'}
              </button>
            </div>

            {/* Honeypot */}
            <input
              type="text"
              name="company"
              value={companyHoneypot}
              onChange={(e) => setCompanyHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px' }}
            />

            {errorMsg && (
              <p role="alert" style={{ margin: '12px 0 0', fontSize: '13px', color: '#A8262C', fontWeight: 600 }}>
                {errorMsg}
              </p>
            )}

            <p style={{ margin: '12px 0 0', fontSize: '11px', color: '#6B6B63', lineHeight: 1.5 }}>
              {formCfg.consentText ||
                'By continuing you agree to be contacted about this request on email and WhatsApp.'}{' '}
              <Link to="/legal/privacy-policy" style={{ color: '#0E1A22' }}>
                Privacy Policy
              </Link>
              . Booking request only — no advance payment collected online.
            </p>
          </div>
        )}
      </form>
    );
  }

  // =========================================================================
  // VARIANTS 2, 3, 4: CARD (Sidebar) / PAGE (/book) / DRAWER (Header Modal)
  // =========================================================================
  return (
    <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {(defaultRoomName || defaultPromoCode) && (
        <div
          style={{
            padding: '10px 14px',
            background: '#F4F0E8',
            border: '1px solid #DAD3C4',
            fontSize: '12px',
            color: '#0E1A22',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          {defaultRoomName && (
            <span>
              <strong>Room:</strong> {defaultRoomName}
            </span>
          )}
          {defaultPromoCode && (
            <span>
              <strong>Offer:</strong> {defaultPromoCode}
            </span>
          )}
        </div>
      )}

      <div>
        <label style={labelStyle} htmlFor={`bw-hotel-${variant}`}>
          Property
        </label>
        <select
          id={`bw-hotel-${variant}`}
          className="input-terraa"
          value={hotelSlug}
          onChange={(e) => setHotelSlug(e.target.value)}
          disabled={lockHotel}
        >
          <option value="any">Any Terraa hotel (help me choose)</option>
          {hotels.map((h) => (
            <option key={h.id} value={h.slug} disabled={h.status === 'COMING_SOON'}>
              {h.name} — {h.city}
              {h.status === 'COMING_SOON' ? ' (Opening Soon)' : ''}
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
        <div>
          <label style={labelStyle} htmlFor={`bw-in-${variant}`}>
            Check-in *
          </label>
          <input
            id={`bw-in-${variant}`}
            className="input-terraa tabular"
            type="date"
            min={todayIso}
            value={checkIn}
            onChange={(e) => handleCheckInChange(e.target.value)}
            required
          />
          {fieldErrors.checkIn && <p style={errStyle}>{fieldErrors.checkIn}</p>}
        </div>
        <div>
          <label style={labelStyle} htmlFor={`bw-out-${variant}`}>
            Check-out * {nights > 0 ? `(${nights}N)` : ''}
          </label>
          <input
            id={`bw-out-${variant}`}
            className="input-terraa tabular"
            type="date"
            min={getTomorrowIsoDate(checkIn)}
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            required
          />
          {fieldErrors.checkOut && <p style={errStyle}>{fieldErrors.checkOut}</p>}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
        <div>
          <label style={labelStyle} htmlFor={`bw-adults-${variant}`}>
            Adults
          </label>
          <select
            id={`bw-adults-${variant}`}
            className="input-terraa"
            value={adults}
            onChange={(e) => setAdults(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label style={labelStyle} htmlFor={`bw-children-${variant}`}>
            Children
          </label>
          <select
            id={`bw-children-${variant}`}
            className="input-terraa"
            value={children}
            onChange={(e) => setChildren(Number(e.target.value))}
          >
            {Array.from({ length: 9 }, (_, i) => i).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label style={labelStyle} htmlFor={`bw-rooms-${variant}`}>
            Rooms
          </label>
          <select
            id={`bw-rooms-${variant}`}
            className="input-terraa"
            value={rooms}
            onChange={(e) => setRooms(Number(e.target.value))}
          >
            {Array.from({ length: maxRooms }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label style={labelStyle} htmlFor={`bw-name-${variant}`}>
          Full Name *
        </label>
        <input
          id={`bw-name-${variant}`}
          className="input-terraa"
          placeholder="Your full name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
        {fieldErrors.fullName && <p style={errStyle}>{fieldErrors.fullName}</p>}
      </div>

      <div className={variant === 'page' ? 'grid-2-mobile-1' : ''} style={{ display: 'grid', gridTemplateColumns: variant === 'page' ? '1fr 1fr' : '1fr', gap: '10px' }}>
        <div>
          <label style={labelStyle} htmlFor={`bw-phone-${variant}`}>
            Mobile Number (India) *
          </label>
          <input
            id={`bw-phone-${variant}`}
            className="input-terraa"
            type="tel"
            placeholder="+91 98XXXXXXXX"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          {fieldErrors.phone && <p style={errStyle}>{fieldErrors.phone}</p>}
        </div>
        <div>
          <label style={labelStyle} htmlFor={`bw-email-${variant}`}>
            Email Address {formCfg.emailRequired !== false ? '*' : '(Optional)'}
          </label>
          <input
            id={`bw-email-${variant}`}
            className="input-terraa"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required={formCfg.emailRequired !== false}
          />
          {fieldErrors.email && <p style={errStyle}>{fieldErrors.email}</p>}
        </div>
      </div>

      <div>
        <label style={labelStyle} htmlFor={`bw-req-${variant}`}>
          Special Request (Optional)
        </label>
        <textarea
          id={`bw-req-${variant}`}
          className="input-terraa"
          rows={variant === 'card' ? 2 : 3}
          maxLength={500}
          placeholder="Room preference, airport transfer, celebration, dietary notes..."
          value={specialRequest}
          onChange={(e) => setSpecialRequest(e.target.value)}
        />
      </div>

      {/* Honeypot */}
      <input
        type="text"
        name="company"
        value={companyHoneypot}
        onChange={(e) => setCompanyHoneypot(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px' }}
      />

      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '10px 12px',
            background: '#FDF2F2',
            border: '1px solid #F2C4C6',
            color: '#8A1E23',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {errorMsg}
        </div>
      )}

      <button type="submit" disabled={submitting} className="btn-crimson" style={{ width: '100%', padding: '16px 20px' }}>
        {submitting ? 'Sending Request...' : 'Send Request & Open WhatsApp'}
      </button>

      <div
        style={{
          fontSize: '11px',
          color: '#6B6B63',
          lineHeight: 1.55,
          borderTop: '1px solid #E6E0D4',
          paddingTop: '10px',
        }}
      >
        <strong style={{ color: '#0E1A22' }}>
          {nights > 0 ? `${formatHumanDate(checkIn)} – ${formatHumanDate(checkOut)} (${nights} night${nights !== 1 ? 's' : ''})` : 'Select dates'}
        </strong>
        <br />
        {formCfg.consentText ||
          'By continuing you agree to be contacted about this request on email and WhatsApp.'}{' '}
        <Link to="/legal/privacy-policy" style={{ color: '#0E1A22' }}>
          Privacy Policy
        </Link>
        . Request only — no online payment collected.
      </div>
    </form>
  );
}

function StepperRow({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '8px 0',
        borderBottom: '1px solid #E6E0D4',
      }}
    >
      <span style={{ fontSize: '13px', fontWeight: 600, color: '#0E1A22' }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          style={stepperBtnStyle}
          aria-label={`Decrease ${label}`}
        >
          −
        </button>
        <span className="tabular" style={{ minWidth: '20px', textAlign: 'center', fontSize: '14px', fontWeight: 700 }}>
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          style={stepperBtnStyle}
          aria-label={`Increase ${label}`}
        >
          +
        </button>
      </div>
    </div>
  );
}

const stepperBtnStyle: React.CSSProperties = {
  width: '28px',
  height: '28px',
  border: '1px solid #DAD3C4',
  background: '#FFFFFF',
  color: '#0E1A22',
  fontSize: '15px',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  color: '#7A6334',
  marginBottom: '6px',
};

const errStyle: React.CSSProperties = {
  margin: '4px 0 0',
  fontSize: '11px',
  color: '#A8262C',
  fontWeight: 600,
};

/**
 * Global Slide-Over Drawer hosting <BookingWidget variant="drawer" />.
 * Mounted once in App.tsx and controlled via useSiteData().openBookingDrawer().
 */
export function BookingDrawer() {
  const { bookingDrawer, closeBookingDrawer } = useSiteData();

  useEffect(() => {
    if (!bookingDrawer.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeBookingDrawer();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [bookingDrawer.open, closeBookingDrawer]);

  if (!bookingDrawer.open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Request a Stay"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeBookingDrawer();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(14, 26, 34, 0.72)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '460px',
          height: '100%',
          background: '#FFFFFF',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-16px 0 48px rgba(14, 26, 34, 0.35)',
        }}
      >
        <div
          style={{
            background: '#0E1A22',
            color: '#F4F0E8',
            padding: '22px 26px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '2px solid #E6BE55',
          }}
        >
          <div>
            <p className="eyebrow-light" style={{ margin: '0 0 4px', fontSize: '10px' }}>
              DIRECT RESERVATIONS
            </p>
            <h2 className="serif" style={{ margin: 0, fontSize: '28px', color: '#F4F0E8' }}>
              Request Your Stay
            </h2>
          </div>
          <button
            type="button"
            onClick={closeBookingDrawer}
            aria-label="Close booking drawer"
            style={{
              width: '38px',
              height: '38px',
              border: '1px solid rgba(244,240,232,0.3)',
              background: 'none',
              color: '#F4F0E8',
              fontSize: '20px',
              cursor: 'pointer',
            }}
          >
            ×
          </button>
        </div>

        <div style={{ padding: '24px 26px 32px', flex: 1 }}>
          <BookingWidget
            variant="drawer"
            sourcePage={bookingDrawer.sourcePage || 'HOME_DRAWER'}
            defaultHotelSlug={bookingDrawer.hotelSlug}
            defaultHotelId={bookingDrawer.hotelId}
            defaultDestination={bookingDrawer.destination}
            defaultRoomName={bookingDrawer.roomName}
            defaultPromoCode={bookingDrawer.promoCode}
            defaultCheckIn={bookingDrawer.checkIn}
            defaultCheckOut={bookingDrawer.checkOut}
            defaultAdults={bookingDrawer.adults}
            defaultChildren={bookingDrawer.children}
            defaultRooms={bookingDrawer.rooms}
            defaultRequest={bookingDrawer.prefillMessage}
            enquiryType={bookingDrawer.enquiryType}
            onClose={closeBookingDrawer}
          />
        </div>
      </div>
    </div>
  );
}
