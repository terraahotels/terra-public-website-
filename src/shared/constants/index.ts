export const PERMISSIONS = {
  DASHBOARD_VIEW: 'dashboard:view',
  LEADS_VIEW: 'leads:view',
  LEADS_MANAGE: 'leads:manage',
  LEADS_ASSIGN: 'leads:assign',
  LEADS_EXPORT: 'leads:export',
  BOOKINGS_VIEW: 'bookings:view',
  BOOKINGS_MANAGE: 'bookings:manage',
  BOOKINGS_REFUND: 'bookings:refund',
  HOTELS_VIEW: 'hotels:view',
  HOTELS_MANAGE: 'hotels:manage',
  HOTELS_PUBLISH: 'hotels:publish',
  ROOMS_MANAGE: 'rooms:manage',
  RATES_MANAGE: 'rates:manage',
  DESTINATIONS_MANAGE: 'destinations:manage',
  OFFERS_MANAGE: 'offers:manage',
  BLOGS_MANAGE: 'blogs:manage',
  BLOGS_PUBLISH: 'blogs:publish',
  CMS_MANAGE: 'cms:manage',
  MEDIA_MANAGE: 'media:manage',
  CONTACTS_MANAGE: 'contacts:manage',
  REVIEWS_MANAGE: 'reviews:manage',
  REPORTS_VIEW: 'reports:view',
  USERS_MANAGE: 'users:manage',
  SEO_MANAGE: 'seo:manage',
  SETTINGS_MANAGE: 'settings:manage',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: PermissionKey[] = Object.values(PERMISSIONS);

export const HOTEL_CATEGORIES = [
  'Hotel',
  'Riverside stay',
  'Camp',
  'Heritage Palace',
  'Hill Retreat',
] as const;

export const MEAL_PLANS = [
  { code: 'EP', label: 'Room Only (EP)' },
  { code: 'CP', label: 'Breakfast Included (CP)' },
  { code: 'MAP', label: 'Breakfast & Dinner (MAP)' },
  { code: 'AP', label: 'All Meals Included (AP)' },
] as const;

export const LEAD_STATUSES = [
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'FOLLOW_UP',
  'CONFIRMED',
  'CONVERTED',
  'CANCELLED',
  'LOST',
] as const;

export const LEAD_SOURCES = [
  'BOOKING_WIDGET',
  'HOMEPAGE',
  'HOTEL_DETAIL',
  'CONTACT_PAGE',
  'OFFERS',
  'EXPERIENCES',
  'WEDDING_EVENTS',
  'BLOG',
  'GOOGLE_ADS',
  'META_ADS',
  'MANUAL',
] as const;

export const SOURCE_PAGES = [
  'HOME_HERO',
  'HOME_DRAWER',
  'HOTELS_LIST',
  'HOTEL_DETAIL',
  'BOOK_PAGE',
  'OFFERS',
  'EXPERIENCES',
  'CONTACT',
] as const;

export const IMAGE_CATEGORIES = [
  'EXTERIOR',
  'ROOMS',
  'DINING',
  'VIEWS',
  'SURROUNDINGS',
  'WELLNESS',
] as const;

export const BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
  'CANCEL_REQUESTED',
  'CANCELLED',
  'EXPIRED',
] as const;

export const PAYMENT_STATUSES = [
  'PENDING',
  'AUTHORIZED',
  'PAID',
  'FAILED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
] as const;

export const TERRAA_TOKENS = {
  ink: '#0E1A22',
  panel: '#14232E',
  crimson: '#A8262C',
  crimsonHover: '#8A1E23',
  marigold: '#E6BE55',
  antiqueGold: '#7A6334',
  ivory: '#F4F0E8',
  white: '#FFFFFF',
  charcoal: '#24251F',
  muted: '#6B6B63',
  line: '#DAD3C4',
  lineSoft: '#E6E0D4',
  whatsapp: '#25D366',
} as const;
