import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  calculateNights,
  createGuestDetailsSchema,
  getTodayIsoDate,
  getTomorrowIsoDate,
  type GuestDetailsInput,
} from '../../shared/validation/bookingRequest';
import { useSiteData, type BookingHotelOption, type SourcePageKey } from '../context/SiteDataContext';

/**
 * The one booking widget used everywhere on the site (spec §3, design-reference/components/BookingWidget.dc.html).
 *
 * Step 1  stay details  (hotel / dates / guests popover) — `bar` (one row) or `stack` layout
 * Step 2  guest details in a focus-trapped modal, validated with the shared zod schema
 * Step 3  success: reference, WhatsApp preview, Continue on WhatsApp (#25D366)
 *
 * A booking request is never presented as a confirmed booking.
 */

export type BookingLayout = 'bar' | 'stack';
export type BookingTone = 'light' | 'ivory' | 'dark';

export interface BookingWidgetProps {
  layout?: BookingLayout;
  tone?: BookingTone;
  drop?: 'down' | 'up';
  sourcePage?: SourcePageKey;
  defaultHotelSlug?: string;
  defaultHotelId?: string;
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
  /** Label on the step 1 button. */
  submitLabel?: string;
  /** @deprecated legacy alias: 'bar' → bar, anything else → stack */
  variant?: 'bar' | 'card' | 'page' | 'drawer';
  /** @deprecated kept for older callers */
  lockHotel?: boolean;
  onClose?: () => void;
  onSuccess?: (result: BookingSubmitResult) => void;
}

export interface BookingSubmitResult {
  ref: string;
  leadId?: string;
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

const AUTO_OPEN_DELAY_MS = 1200;

function formatShortDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function guestSummaryLabel(adults: number, children: number, rooms: number): string {
  return (
    `${adults} ${adults === 1 ? 'Adult' : 'Adults'}` +
    (children ? ` · ${children} ${children === 1 ? 'Child' : 'Children'}` : '') +
    ` · ${rooms} ${rooms === 1 ? 'Room' : 'Rooms'}`
  );
}

/** Adds one day to an ISO date (used for check-out `min`). */
export function nextDay(iso: string): string {
  return getTomorrowIsoDate(iso);
}

/** Groups bookable hotels by destination for <optgroup>s; coming-soon hotels are excluded. */
export function groupHotelsByDestination(hotels: BookingHotelOption[]) {
  const groups = new Map<string, BookingHotelOption[]>();
  for (const h of hotels) {
    if (h.status && h.status !== 'PUBLISHED') continue;
    const key = h.destination?.name || h.city || 'Himachal Pradesh';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(h);
  }
  return Array.from(groups.entries()).map(([destination, items]) => ({ destination, items }));
}

function isLikelyDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  return !coarse && window.innerWidth >= 900;
}

function sendWhatsAppClickBeacon(ref: string) {
  if (!ref || typeof window === 'undefined') return;
  const url = `/api/v1/booking-requests/${encodeURIComponent(ref)}/whatsapp-click`;
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob(['{}'], { type: 'application/json' }));
      return;
    }
  } catch {
    // fall through to fetch
  }
  fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Guest stepper popover
// ---------------------------------------------------------------------------
interface StepperRow {
  key: 'adults' | 'children' | 'rooms';
  name: string;
  hint: string;
  value: number;
  min: number;
  max: number;
}

function GuestPopover({
  rows,
  onChange,
  onDone,
  drop,
  labelId,
}: {
  rows: StepperRow[];
  onChange: (key: StepperRow['key'], value: number) => void;
  onDone: () => void;
  drop: 'down' | 'up';
  labelId: string;
}) {
  return (
    <div role="dialog" aria-labelledby={labelId} className={`bw-pop ${drop === 'up' ? 'is-up' : ''}`}>
      {rows.map((r) => (
        <div key={r.key} className="bw-pop__row">
          <span>
            <span className="bw-pop__name">{r.name}</span>
            <span className="bw-pop__hint">{r.hint}</span>
          </span>
          <span className="bw-pop__ctl">
            <button
              type="button"
              aria-label={`Fewer ${r.name.toLowerCase()}`}
              disabled={r.value <= r.min}
              onClick={() => onChange(r.key, Math.max(r.min, r.value - 1))}
              className="bw-step bw-step--minus"
            >
              −
            </button>
            <span className="bw-pop__val" aria-live="polite" data-testid={`stepper-${r.key}`}>
              {r.value}
            </span>
            <button
              type="button"
              aria-label={`More ${r.name.toLowerCase()}`}
              disabled={r.value >= r.max}
              onClick={() => onChange(r.key, Math.min(r.max, r.value + 1))}
              className="bw-step bw-step--plus"
            >
              +
            </button>
          </span>
        </div>
      ))}
      <button type="button" className="bw-pop__done" onClick={onDone}>
        DONE
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// QR code (desktop mode) — lazily loads the qrcode library only when needed
// ---------------------------------------------------------------------------
function WhatsAppQr({ url }: { url: string }) {
  const [src, setSrc] = useState<string>('');
  useEffect(() => {
    let alive = true;
    import('qrcode')
      .then((mod) => (mod.default || mod).toDataURL(url, { margin: 1, width: 180, color: { dark: '#0E1A22', light: '#FFFFFF' } }))
      .then((data: string) => {
        if (alive) setSrc(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [url]);
  if (!src) return null;
  return (
    <div className="bw-qr">
      <img src={src} alt="QR code that opens WhatsApp with your request" width={180} height={180} />
      <p>Scan with your phone to continue on WhatsApp.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Widget
// ---------------------------------------------------------------------------
export function BookingWidget({
  layout,
  tone,
  drop = 'down',
  sourcePage = 'HOME_HERO',
  defaultHotelSlug = '',
  defaultHotelId = '',
  defaultDestination = '',
  defaultRoomName = '',
  defaultPromoCode = '',
  defaultCheckIn = '',
  defaultCheckOut = '',
  defaultAdults = 2,
  defaultChildren = 0,
  defaultRooms = 1,
  defaultRequest = '',
  enquiryType = 'ROOM_BOOKING',
  submitLabel = 'BOOK NOW',
  variant,
  onClose,
  onSuccess,
}: BookingWidgetProps) {
  const { bootstrap, attribution, trackEvent } = useSiteData();
  const navigate = useNavigate();
  const uid = useId().replace(/:/g, '');

  const resolvedLayout: BookingLayout = layout || (variant === 'bar' ? 'bar' : variant ? 'stack' : 'bar');
  const resolvedTone: BookingTone = tone || (variant === 'drawer' ? 'ivory' : 'light');

  const hotels: BookingHotelOption[] = bootstrap.bookingConfig?.hotels || [];
  const formCfg = bootstrap.bookingConfig?.bookingForm || ({} as any);
  const waCfg = bootstrap.bookingConfig?.whatsapp || ({} as any);
  const maxRooms = Number(formCfg.maxRooms) || 6;
  const maxNights = Number(formCfg.maxNights) || 30;
  const emailRequired = (formCfg.emailRequired ?? formCfg.requireEmail ?? true) !== false;
  const consentText: string =
    formCfg.consentText ||
    'By continuing you agree to be contacted about this request on email and WhatsApp. See our Privacy Policy.';

  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const groups = useMemo(() => groupHotelsByDestination(hotels), [hotels]);

  const presetSlug = useMemo(() => {
    if (defaultHotelSlug) return defaultHotelSlug;
    if (defaultHotelId) return hotels.find((h) => h.id === defaultHotelId)?.slug || '';
    return '';
  }, [defaultHotelSlug, defaultHotelId, hotels]);

  // ---- Step 1 state
  const [hotelSlug, setHotelSlug] = useState(presetSlug);
  const [checkIn, setCheckIn] = useState(defaultCheckIn);
  const [checkOut, setCheckOut] = useState(defaultCheckOut);
  const [adults, setAdults] = useState(defaultAdults);
  const [children, setChildren] = useState(defaultChildren);
  const [rooms, setRooms] = useState(defaultRooms);
  const [guestOpen, setGuestOpen] = useState(false);
  const [step1Error, setStep1Error] = useState('');

  useEffect(() => {
    if (presetSlug) setHotelSlug(presetSlug);
  }, [presetSlug]);

  // ---- Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState<2 | 3>(2);
  const [serverError, setServerError] = useState('');
  const [result, setResult] = useState<BookingSubmitResult | null>(null);
  const [redirectCancelled, setRedirectCancelled] = useState(false);

  const guestRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const openedRef = useRef(false);
  const submittedRefs = useRef<Set<string>>(new Set());
  const redirectTimer = useRef<number | null>(null);

  const nights = checkIn && checkOut ? calculateNights(checkIn, checkOut) : 0;
  const selectedHotel = hotels.find((h) => h.slug === hotelSlug) || null;
  const hotelLabel = selectedHotel ? selectedHotel.name : defaultDestination || 'Any Terraa hotel';
  const guestLabel = guestSummaryLabel(adults, children, rooms);
  const datesLabel =
    checkIn && checkOut && nights > 0
      ? `${formatShortDate(checkIn)} — ${formatShortDate(checkOut)} · ${nights} ${nights === 1 ? 'night' : 'nights'}`
      : 'Dates to confirm';

  const markOpened = useCallback(() => {
    if (openedRef.current) return;
    openedRef.current = true;
    trackEvent('booking_widget_open', { source_page: sourcePage });
  }, [trackEvent, sourcePage]);

  // ---- Date logic
  const handleCheckIn = (v: string) => {
    markOpened();
    setCheckIn(v);
    setStep1Error('');
    // A check-in on/after the current check-out clears the check-out
    if (checkOut && v && checkOut <= v) setCheckOut('');
  };
  const handleCheckOut = (v: string) => {
    markOpened();
    setCheckOut(v);
    setStep1Error('');
  };
  const checkOutMin = checkIn ? nextDay(checkIn) : nextDay(todayIso);

  // ---- Guest popover: Escape + outside click close
  useEffect(() => {
    if (!guestOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (guestRef.current && !guestRef.current.contains(e.target as Node)) setGuestOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setGuestOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [guestOpen]);

  const stepperRows: StepperRow[] = [
    { key: 'adults', name: 'Adults', hint: 'Age 13+', value: adults, min: 1, max: 12 },
    { key: 'children', name: 'Children', hint: 'Age 0–12', value: children, min: 0, max: 8 },
    { key: 'rooms', name: 'Rooms', hint: `Up to ${maxRooms} online`, value: rooms, min: 1, max: maxRooms },
  ];
  const onStepper = (key: StepperRow['key'], value: number) => {
    markOpened();
    if (key === 'adults') setAdults(value);
    if (key === 'children') setChildren(value);
    if (key === 'rooms') setRooms(value);
  };

  // ---- Step 1 submit
  const submitStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    markOpened();
    if (!checkIn || !checkOut) {
      setStep1Error('Please choose your check-in and check-out dates.');
      return;
    }
    if (checkIn < todayIso) {
      setStep1Error('Check-in cannot be in the past.');
      return;
    }
    if (nights < 1) {
      setStep1Error('Check-out must be after check-in.');
      return;
    }
    if (nights > maxNights) {
      setStep1Error(`Stays longer than ${maxNights} nights need a direct group enquiry.`);
      return;
    }
    setStep1Error('');
    setGuestOpen(false);
    setServerError('');
    setStep(2);
    setModalOpen(true);
    trackEvent('booking_step1_complete', { source_page: sourcePage, hotel: hotelSlug || 'any', nights });
  };

  // ---- Step 2 form (react-hook-form + shared zod schema)
  const guestSchema = useMemo(
    () => createGuestDetailsSchema({ maxRooms, maxNights, requireEmail: emailRequired }),
    [maxRooms, maxNights, emailRequired]
  );
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<GuestDetailsInput>({
    resolver: zodResolver(guestSchema),
    defaultValues: { fullName: '', phone: '', email: '', specialRequest: defaultRequest || '', company: '' },
    mode: 'onSubmit',
  });

  useEffect(() => {
    if (defaultRequest) setValue('specialRequest', defaultRequest);
  }, [defaultRequest, setValue]);

  const goToWhatsApp = useCallback(
    (r: BookingSubmitResult) => {
      if (!r.whatsappUrl) return;
      sendWhatsAppClickBeacon(r.ref);
      trackEvent('whatsapp_redirect', { ref: r.ref, hotel: hotelSlug || 'any' });
      window.location.href = r.whatsappUrl;
    },
    [trackEvent, hotelSlug]
  );

  const onSubmitStep2 = async (values: GuestDetailsInput) => {
    setServerError('');
    const phoneDigits = String(values.phone || '').replace(/\D/g, '').slice(-10);
    const payload = {
      hotelSlug: hotelSlug || null,
      hotelId: selectedHotel?.id || null,
      destination: selectedHotel?.destination?.name || defaultDestination || null,
      roomName: defaultRoomName || '',
      promoCode: defaultPromoCode || '',
      checkIn,
      checkOut,
      adults,
      children,
      rooms,
      fullName: values.fullName.trim(),
      phone: phoneDigits,
      email: (values.email || '').trim(),
      specialRequest: (values.specialRequest || '').trim(),
      enquiryType,
      sourcePage,
      landingPage: attribution.landingPage || (typeof window !== 'undefined' ? window.location.pathname : '/'),
      utmSource: attribution.utmSource || undefined,
      utmMedium: attribution.utmMedium || undefined,
      utmCampaign: attribution.utmCampaign || undefined,
      company: values.company || '',
    };

    let json: any;
    let ok = false;
    try {
      const resp = await fetch('/api/v1/booking-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      json = await resp.json().catch(() => ({}));
      ok = resp.ok && json?.success !== false;
    } catch {
      setServerError('Network error while sending your request. Please try again.');
      return;
    }

    if (!ok) {
      setServerError(json?.error || 'We could not send your request. Please check your details and try again.');
      return;
    }

    const data = json.data || json;
    const r: BookingSubmitResult = {
      ref: data.ref,
      leadId: data.leadId,
      whatsappUrl: data.whatsappUrl || '',
      waText: data.whatsappText || data.waText || '',
      autoOpen: Boolean(data.autoOpen),
      desktopMode: data.desktopMode === 'QR' ? 'QR' : 'WEB',
      thankYouUrl: data.thankYouUrl || `/booking/thank-you?ref=${encodeURIComponent(data.ref)}`,
      deduplicated: Boolean(data.deduplicated),
      hotelName: hotelLabel,
      checkIn,
      checkOut,
      nights,
      adults,
      children,
      rooms,
      fullName: payload.fullName,
      phone: payload.phone,
      email: payload.email,
    };

    try {
      sessionStorage.setItem('terraa_last_request', JSON.stringify({ ref: r.ref, thankYouUrl: r.thankYouUrl }));
    } catch {
      // storage unavailable
    }

    // Fire once per request (no duplicates on dedupe / re-render)
    if (!submittedRefs.current.has(r.ref)) {
      submittedRefs.current.add(r.ref);
      trackEvent('booking_request_submitted', { ref: r.ref, hotel: hotelSlug || 'any', nights });
    }

    setResult(r);
    setStep(3);
    setRedirectCancelled(false);
    onSuccess?.(r);

    const showQr = r.desktopMode === 'QR' && isLikelyDesktop();
    if (r.autoOpen && r.whatsappUrl && !showQr) {
      // Same-tab navigation (never window.open after await — blocked on iOS Safari).
      redirectTimer.current = window.setTimeout(() => goToWhatsApp(r), AUTO_OPEN_DELAY_MS);
    }
  };

  useEffect(
    () => () => {
      if (redirectTimer.current) window.clearTimeout(redirectTimer.current);
    },
    []
  );

  // ---- Modal: focus trap, Escape, return focus
  const closeModal = useCallback(() => {
    if (redirectTimer.current) {
      window.clearTimeout(redirectTimer.current);
      redirectTimer.current = null;
    }
    const wasDone = step === 3 && result;
    setModalOpen(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
    if (wasDone && result) {
      onClose?.();
      // Thank-you page doubles as the analytics conversion page
      navigate(result.thankYouUrl);
    }
  }, [step, result, navigate, onClose]);

  useEffect(() => {
    if (!modalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFirst = window.setTimeout(() => {
      const el = dialogRef.current?.querySelector<HTMLElement>('input:not([type="hidden"]):not([tabindex="-1"]), [data-autofocus]');
      el?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const f = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), textarea, select'
          )
        );
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusFirst);
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [modalOpen, closeModal, step]);

  const firstName = result?.fullName.split(/\s+/)[0] || '';
  const showQr = Boolean(result && result.desktopMode === 'QR' && isLikelyDesktop() && result.whatsappUrl);
  const phoneReg = register('phone', {
    onChange: (e) => {
      const digits = String(e.target.value || '').replace(/\D/g, '').slice(0, 10);
      if (digits !== e.target.value) setValue('phone', digits);
    },
  });

  const guestLabelId = `bw-guests-${uid}`;

  return (
    <div className={`bw bw--${resolvedLayout} bw--${resolvedTone}`} data-testid="booking-widget" data-layout={resolvedLayout}>
      <form className="bw__form" aria-label="Book your stay" noValidate onSubmit={submitStep1} onFocus={markOpened}>
        <label className="bw__cell bw__cell--hotel">
          <span className="bw__lab">HOTEL OR DESTINATION</span>
          <select
            className="bw__ctl"
            value={hotelSlug}
            onChange={(e) => {
              markOpened();
              setHotelSlug(e.target.value);
            }}
            aria-label="Hotel or destination"
          >
            <option value="">Any Terraa hotel</option>
            {groups.map((g) => (
              <optgroup key={g.destination} label={g.destination}>
                {g.items.map((h) => (
                  <option key={h.slug} value={h.slug}>
                    {h.name.replace(/\s+by Terraa Hotels$/i, '')}, {g.destination}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <label className="bw__cell bw__cell--date">
          <span className="bw__lab">CHECK-IN</span>
          <input
            type="date"
            className="bw__ctl"
            value={checkIn}
            min={todayIso}
            onChange={(e) => handleCheckIn(e.target.value)}
            aria-label="Check-in date"
            data-testid="bw-checkin"
          />
        </label>

        <label className="bw__cell bw__cell--date">
          <span className="bw__lab">
            CHECK-OUT{' '}
            {nights > 0 && (
              <span className="bw__acc" data-testid="bw-nights">
                · {nights} {nights === 1 ? 'NIGHT' : 'NIGHTS'}
              </span>
            )}
          </span>
          <input
            type="date"
            className="bw__ctl"
            value={checkOut}
            min={checkOutMin}
            onChange={(e) => handleCheckOut(e.target.value)}
            aria-label="Check-out date"
            data-testid="bw-checkout"
          />
        </label>

        <div className="bw__cell bw__cell--guests" ref={guestRef}>
          <button
            type="button"
            className="bw__guestbtn"
            aria-expanded={guestOpen}
            aria-haspopup="dialog"
            onClick={() => {
              markOpened();
              setGuestOpen((v) => !v);
            }}
          >
            <span className="bw__lab" id={guestLabelId}>
              GUESTS &amp; ROOMS
            </span>
            <span className="bw__ctl">{guestLabel}</span>
          </button>
          {guestOpen && (
            <GuestPopover rows={stepperRows} onChange={onStepper} onDone={() => setGuestOpen(false)} drop={drop} labelId={guestLabelId} />
          )}
        </div>

        <button type="submit" className="bw__submit" ref={triggerRef}>
          {submitLabel}
        </button>

        {step1Error && (
          <p role="alert" className="bw__err">
            {step1Error}
          </p>
        )}
      </form>

      {modalOpen && (
        <div
          className="bw-modal"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={step === 2 ? 'Complete your booking request' : 'Booking request sent'}
            className="bw-modal__box"
          >
            <aside className="bw-modal__side">
              <p className="bw-modal__k">YOUR STAY</p>
              <p className="bw-modal__hotel">{hotelLabel}</p>
              <dl className="bw-modal__dl">
                <div>
                  <dt>DATES</dt>
                  <dd>{datesLabel}</dd>
                </div>
                <div>
                  <dt>GUESTS</dt>
                  <dd>{guestLabel}</dd>
                </div>
              </dl>
              <ol className="bw-modal__how">
                <li>
                  <span>1</span>We email your request to our reservations team and to you.
                </li>
                <li>
                  <span>2</span>WhatsApp opens with your details ready to send.
                </li>
                <li>
                  <span>3</span>We confirm availability and the best rate there.
                </li>
              </ol>
            </aside>

            <div className="bw-modal__main">
              <button type="button" className="bw-modal__close" aria-label="Close" onClick={closeModal}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M5 5l14 14M19 5L5 19" />
                </svg>
              </button>

              {step === 2 && (
                <form onSubmit={handleSubmit(onSubmitStep2)} noValidate>
                  <h2 className="bw-modal__h">Almost there</h2>
                  <p className="bw-modal__sub">Three details and we'll take it from here.</p>

                  <label className="bw-f">
                    FULL NAME *
                    <input
                      {...register('fullName')}
                      autoComplete="name"
                      aria-invalid={Boolean(errors.fullName)}
                      className={errors.fullName ? 'is-bad' : ''}
                    />
                  </label>
                  {errors.fullName && (
                    <p role="alert" className="bw-f__err">
                      {errors.fullName.message}
                    </p>
                  )}

                  <label className="bw-f">
                    MOBILE (WHATSAPP) *
                    <span className={`bw-f__tel ${errors.phone ? 'is-bad' : ''}`}>
                      <span className="bw-f__cc">+91</span>
                      <input
                        {...phoneReg}
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        placeholder="10-digit number"
                        maxLength={10}
                        aria-invalid={Boolean(errors.phone)}
                      />
                    </span>
                  </label>
                  {errors.phone && (
                    <p role="alert" className="bw-f__err">
                      {errors.phone.message}
                    </p>
                  )}

                  <label className="bw-f">
                    EMAIL {emailRequired ? '*' : '(OPTIONAL)'}
                    <input
                      {...register('email')}
                      type="email"
                      autoComplete="email"
                      aria-invalid={Boolean(errors.email)}
                      className={errors.email ? 'is-bad' : ''}
                    />
                  </label>
                  {errors.email && (
                    <p role="alert" className="bw-f__err">
                      {errors.email.message}
                    </p>
                  )}

                  <label className="bw-f">
                    SPECIAL REQUESTS (OPTIONAL)
                    <textarea
                      {...register('specialRequest')}
                      rows={2}
                      maxLength={500}
                      placeholder="Early check-in, room preference…"
                    />
                  </label>
                  {errors.specialRequest && (
                    <p role="alert" className="bw-f__err">
                      {errors.specialRequest.message}
                    </p>
                  )}

                  {/* Honeypot — hidden from people, filled by bots */}
                  <div className="bw-hp" aria-hidden="true">
                    <label>
                      Company
                      <input {...register('company')} tabIndex={-1} autoComplete="off" />
                    </label>
                  </div>

                  {serverError && (
                    <p role="alert" className="bw-f__err bw-f__err--block">
                      {serverError}
                    </p>
                  )}

                  <p className="bw-modal__consent">{consentText}</p>

                  <button type="submit" className="bw-modal__send" disabled={isSubmitting}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E6BE55" strokeWidth="1.6" aria-hidden="true">
                      <path d="M3 21l1.6-4.8A8.5 8.5 0 1 1 8 19.7z" />
                    </svg>
                    {isSubmitting ? 'SENDING…' : 'SEND REQUEST & OPEN WHATSAPP'}
                  </button>
                </form>
              )}

              {step === 3 && result && (
                <div role="status" data-testid="bw-success">
                  <div className="bw-done__tick" aria-hidden="true">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#E6BE55" strokeWidth="2">
                      <path d="M5 12l4.5 4.5L19 7" />
                    </svg>
                  </div>
                  <h2 className="bw-modal__h">Request sent, {firstName}.</h2>
                  <p className="bw-done__p">
                    Reference <strong data-testid="bw-ref">{result.ref}</strong>
                    {result.email ? <> · confirmation emailed to {result.email}.</> : '.'}
                  </p>
                  {result.whatsappUrl && (
                    <p className="bw-done__p">
                      {result.autoOpen && !showQr && !redirectCancelled
                        ? 'Opening WhatsApp so you can send your details to our reservations team…'
                        : 'Send your details to our reservations team on WhatsApp.'}
                    </p>
                  )}
                  {result.waText && <div className="bw-done__wa">{result.waText}</div>}
                  {showQr && <WhatsAppQr url={result.whatsappUrl} />}
                  {result.whatsappUrl && (
                    <a
                      href={result.whatsappUrl}
                      className="bw-done__btn"
                      data-autofocus
                      onClick={(e) => {
                        e.preventDefault();
                        if (redirectTimer.current) window.clearTimeout(redirectTimer.current);
                        goToWhatsApp(result);
                      }}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                        <path d="M3 21l1.6-4.8A8.5 8.5 0 1 1 8 19.7z" />
                      </svg>
                      CONTINUE ON WHATSAPP
                    </a>
                  )}
                  <p className="bw-done__note">
                    {result.whatsappUrl ? "Didn't open? Tap the button above. " : ''}Booking is confirmed only after our team
                    confirms availability.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Global "Book your stay" drawer (home hero "Check rates", header CTA, offers, room Select buttons).
 * Mounted once in App.tsx and controlled via useSiteData().openBookingDrawer().
 */
export function BookingDrawer() {
  const { bookingDrawer, closeBookingDrawer } = useSiteData();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!bookingDrawer.open) return;
    const onKey = (e: KeyboardEvent) => {
      // The step-2 modal handles its own Escape; only close the drawer when no modal is open
      if (e.key === 'Escape' && !document.querySelector('.bw-modal')) closeBookingDrawer();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => closeRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [bookingDrawer.open, closeBookingDrawer]);

  if (!bookingDrawer.open) return null;

  return (
    <div
      className="bw-drawer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeBookingDrawer();
      }}
    >
      <aside role="dialog" aria-modal="true" aria-label="Book your stay" className="bw-drawer__panel">
        <div className="bw-drawer__head">
          <h2 className="serif">Book your stay</h2>
          <button ref={closeRef} type="button" onClick={closeBookingDrawer} aria-label="Close" className="bw-drawer__x">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <BookingWidget
          layout="stack"
          tone="ivory"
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
          defaultRequest={
            [bookingDrawer.prefillMessage, bookingDrawer.promoCode ? `Offer code: ${bookingDrawer.promoCode}` : '']
              .filter(Boolean)
              .join(' · ')
          }
          enquiryType={bookingDrawer.enquiryType}
          onClose={closeBookingDrawer}
        />
        <p className="bw-drawer__foot">
          We email your request and open WhatsApp so our team can confirm availability and rates.
        </p>
      </aside>
    </div>
  );
}
