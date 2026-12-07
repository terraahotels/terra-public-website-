import React, { createContext, useContext, useEffect, useState } from 'react';
import type { SOURCE_PAGES } from '../../shared/constants/index';

export type SourcePageKey = (typeof SOURCE_PAGES)[number];

export interface AttributionData {
  landingPage: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmTerm: string;
  utmContent: string;
}

export interface BookingDrawerConfig {
  open: boolean;
  hotelSlug?: string;
  hotelId?: string;
  hotelName?: string;
  destination?: string;
  roomName?: string;
  promoCode?: string;
  checkIn?: string;
  checkOut?: string;
  adults?: number;
  children?: number;
  rooms?: number;
  enquiryType?: string;
  source?: string;
  sourcePage?: SourcePageKey;
  prefillMessage?: string;
}

export interface BookingHotelOption {
  id: string;
  name: string;
  slug: string;
  city: string;
  state: string;
  status: string;
  category?: string;
  startingPrice?: number | null;
  destination?: { id: string; name: string; slug: string } | null;
}

export interface BookingConfigData {
  hotels: BookingHotelOption[];
  bookingForm: {
    maxRooms: number;
    maxGuestsPerRoom?: number;
    maxNights: number;
    emailRequired: boolean;
    requireEmail?: boolean;
    consentText?: string;
    turnstileEnabled?: boolean;
    duplicateWindowMinutes?: number;
    thankYouHeadline?: string;
    thankYouSubtext?: string;
  };
  whatsapp: {
    afterSubmit: 'AUTO_OPEN' | 'BUTTON_ONLY';
    desktopMode: 'WEB' | 'QR';
    configured: boolean;
  };
  reviews: {
    googleRating?: string;
    googleCount?: string;
    googleProfileUrl?: string;
    tripadvisorRating?: string;
    tripadvisorCount?: string;
    tripadvisorProfileUrl?: string;
  };
}

// Legacy alias kept for compatibility with existing sub-components
export type EnquiryModalConfig = BookingDrawerConfig;

interface SiteContextValue {
  initialData: Record<string, any>;
  bootstrap: {
    contact: any;
    navigation: any;
    analytics: any;
    homeCms: any;
    bookingConfig: BookingConfigData;
  };
  attribution: AttributionData;
  consentGranted: boolean | null;
  setConsent: (accepted: boolean) => void;
  trackEvent: (eventName: string, params?: Record<string, unknown>) => void;
  bookingDrawer: BookingDrawerConfig;
  openBookingDrawer: (cfg?: Partial<BookingDrawerConfig>) => void;
  closeBookingDrawer: () => void;
  enquiryModal: BookingDrawerConfig;
  openEnquiryModal: (cfg?: Partial<BookingDrawerConfig>) => void;
  closeEnquiryModal: () => void;
  refreshBootstrap: () => Promise<void>;
}

const SiteDataContext = createContext<SiteContextValue | null>(null);

const DEFAULT_ATTR: AttributionData = {
  landingPage: '/',
  utmSource: '',
  utmMedium: '',
  utmCampaign: '',
  utmTerm: '',
  utmContent: '',
};

const DEFAULT_BOOKING_CONFIG: BookingConfigData = {
  hotels: [],
  bookingForm: {
    maxRooms: 6,
    maxGuestsPerRoom: 4,
    maxNights: 30,
    emailRequired: true,
    requireEmail: true,
    consentText:
      'By continuing you agree to be contacted about this request on email and WhatsApp. See our Privacy Policy.',
    turnstileEnabled: false,
    duplicateWindowMinutes: 30,
    thankYouHeadline: 'Booking request received',
    thankYouSubtext:
      'Our reservations team has received your request and will confirm room availability shortly.',
  },
  whatsapp: {
    afterSubmit: 'AUTO_OPEN',
    desktopMode: 'WEB',
    configured: false,
  },
  reviews: {},
};

export function SiteDataProvider({
  initialData = {},
  children,
}: {
  initialData?: Record<string, any>;
  children: React.ReactNode;
}) {
  const [bootstrap, setBootstrap] = useState(() => ({
    contact: initialData?.bootstrap?.contact || null,
    navigation: initialData?.bootstrap?.navigation || {},
    analytics: initialData?.bootstrap?.analytics || {},
    homeCms: initialData?.bootstrap?.homeCms || {},
    bookingConfig: initialData?.bootstrap?.bookingConfig || DEFAULT_BOOKING_CONFIG,
  }));

  const [attribution, setAttribution] = useState<AttributionData>(DEFAULT_ATTR);
  const [consentGranted, setConsentGranted] = useState<boolean | null>(null);
  const [bookingDrawer, setBookingDrawer] = useState<BookingDrawerConfig>({ open: false });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const savedAttr = sessionStorage.getItem('terraa_attribution');
      const params = new URLSearchParams(window.location.search);
      const hasNewUtm = params.has('utm_source') || params.has('utm_campaign') || params.has('gclid');

      if (savedAttr && !hasNewUtm) {
        setAttribution(JSON.parse(savedAttr));
      } else {
        const nextAttr: AttributionData = {
          landingPage: window.location.pathname + window.location.search,
          utmSource: params.get('utm_source') || (params.get('gclid') ? 'google_ads' : ''),
          utmMedium: params.get('utm_medium') || (params.get('gclid') ? 'cpc' : ''),
          utmCampaign: params.get('utm_campaign') || '',
          utmTerm: params.get('utm_term') || '',
          utmContent: params.get('utm_content') || '',
        };
        sessionStorage.setItem('terraa_attribution', JSON.stringify(nextAttr));
        setAttribution(nextAttr);
      }

      const savedConsent = localStorage.getItem('terraa_cookie_consent');
      if (savedConsent === 'granted') setConsentGranted(true);
      else if (savedConsent === 'declined') setConsentGranted(false);
    } catch {
      // Ignore storage access errors in restricted privacy modes
    }

    if (!bootstrap.contact) {
      fetch('/api/v1/site-bootstrap')
        .then((r) => r.json())
        .then((res) => {
          if (res.success && res.data) {
            setBootstrap((prev) => ({ ...prev, ...res.data }));
          }
        })
        .catch(() => {});
    }

    if (!bootstrap.bookingConfig?.hotels?.length) {
      fetch('/api/v1/booking-config')
        .then((r) => r.json())
        .then((res) => {
          if (res.success && res.data) {
            setBootstrap((prev) => ({
              ...prev,
              bookingConfig: {
                hotels: res.data.hotels || [],
                bookingForm: res.data.bookingForm || DEFAULT_BOOKING_CONFIG.bookingForm,
                whatsapp: res.data.whatsapp || DEFAULT_BOOKING_CONFIG.whatsapp,
                reviews: res.data.reviews || {},
              },
            }));
          }
        })
        .catch(() => {});
    }
  }, []);

  const setConsent = (accepted: boolean) => {
    setConsentGranted(accepted);
    try {
      localStorage.setItem('terraa_cookie_consent', accepted ? 'granted' : 'declined');
    } catch {}
  };

  const trackEvent = (eventName: string, params: Record<string, unknown> = {}) => {
    if (typeof window === 'undefined' || !consentGranted) return;

    const safeParams: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(params)) {
      if (!/email|phone|name|address|card/i.test(k)) {
        safeParams[k] = v;
      }
    }

    const win = window as any;
    win.dataLayer = win.dataLayer || [];
    win.dataLayer.push({
      event: eventName,
      ...safeParams,
      utm_source: attribution.utmSource || undefined,
      utm_campaign: attribution.utmCampaign || undefined,
    });

    if (typeof win.gtag === 'function') {
      win.gtag('event', eventName, safeParams);
    }
    if (typeof win.fbq === 'function') {
      win.fbq('trackCustom', eventName, safeParams);
    }
  };

  const openBookingDrawer = (cfg?: Partial<BookingDrawerConfig>) => {
    setBookingDrawer({ open: true, ...cfg });
  };

  const closeBookingDrawer = () => {
    setBookingDrawer({ open: false });
  };

  const refreshBootstrap = async () => {
    try {
      const [bootRes, cfgRes] = await Promise.all([
        fetch('/api/v1/site-bootstrap').then((r) => r.json()),
        fetch('/api/v1/booking-config').then((r) => r.json()),
      ]);
      setBootstrap((prev) => ({
        ...prev,
        ...(bootRes.success && bootRes.data ? bootRes.data : {}),
        ...(cfgRes.success && cfgRes.data ? { bookingConfig: cfgRes.data } : {}),
      }));
    } catch {}
  };

  return (
    <SiteDataContext.Provider
      value={{
        initialData,
        bootstrap,
        attribution,
        consentGranted,
        setConsent,
        trackEvent,
        bookingDrawer,
        openBookingDrawer,
        closeBookingDrawer,
        enquiryModal: bookingDrawer,
        openEnquiryModal: openBookingDrawer,
        closeEnquiryModal: closeBookingDrawer,
        refreshBootstrap,
      }}
    >
      {children}
    </SiteDataContext.Provider>
  );
}

export function useSiteData() {
  const ctx = useContext(SiteDataContext);
  if (!ctx) throw new Error('useSiteData must be used inside SiteDataProvider');
  return ctx;
}
