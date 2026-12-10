import { z } from 'zod';
import { LEAD_SOURCES, LEAD_STATUSES } from '../constants/index';

export const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

export const passwordResetConfirmSchema = z.object({
  token: z.string().min(16),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

export const leadCreateSchema = z.object({
  guestName: z.string().trim().min(2, 'Full name is required').max(150),
  email: z.string().trim().email('Valid email address is required').max(191),
  phone: z.string().trim().min(7, 'Valid phone number is required').max(50),
  hotelId: z.string().optional().nullable(),
  destination: z.string().max(150).optional().nullable(),
  checkIn: z.string().optional().nullable(),
  checkOut: z.string().optional().nullable(),
  adults: z.coerce.number().int().min(1).max(30).default(2),
  children: z.coerce.number().int().min(0).max(20).default(0),
  rooms: z.coerce.number().int().min(1).max(20).default(1),
  enquiryType: z.string().max(80).default('ROOM_BOOKING'),
  message: z.string().max(3000).optional().nullable(),
  source: z.enum(LEAD_SOURCES).default('HOMEPAGE'),
  campaign: z.string().max(150).optional().nullable(),
  landingPage: z.string().max(500).optional().nullable(),
  utmSource: z.string().max(120).optional().nullable(),
  utmMedium: z.string().max(120).optional().nullable(),
  utmCampaign: z.string().max(150).optional().nullable(),
  utmTerm: z.string().max(150).optional().nullable(),
  utmContent: z.string().max(150).optional().nullable(),
  estimatedValue: z.coerce.number().nonnegative().optional().nullable(),
});

export const leadUpdateSchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  assignedTo: z.string().nullable().optional(),
  followUpAt: z.string().nullable().optional(),
  estimatedValue: z.coerce.number().nonnegative().nullable().optional(),
  note: z.string().max(2000).optional(),
});

export const leadActivityCreateSchema = z.object({
  activityType: z.enum([
    'NOTE',
    'CALL',
    'EMAIL',
    'FOLLOW_UP_SCHEDULED',
    'STATUS_CHANGE',
    'ASSIGNED',
    'CONVERTED',
    'LOST',
  ]),
  description: z.string().trim().min(2).max(2000),
  scheduledAt: z.string().optional().nullable(),
});

export const hotelSchema = z.object({
  name: z.string().trim().min(2).max(191),
  slug: z.string().trim().min(2).max(191).regex(slugRegex, 'Use lowercase letters, numbers, and hyphens'),
  destinationId: z.string().optional().nullable(),
  shortDescription: z.string().trim().min(10),
  fullDescription: z.string().trim().min(20),
  category: z.string().trim().min(2).max(100),
  address: z.string().trim().min(5),
  city: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(120),
  postalCode: z.string().max(30).optional().nullable(),
  country: z.string().max(100).default('India'),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  phone: z.string().trim().max(50).default(''),
  whatsapp: z.string().max(50).optional().nullable(),
  receptionPhone: z.string().max(50).optional().nullable(),
  whatsappNumber: z.string().max(30).optional().nullable(),
  reservationEmail: z.string().max(191).optional().nullable(),
  ccEmails: z.string().max(1000).optional().nullable(),
  email: z.string().trim().email().max(191),
  checkInTime: z.string().default('14:00'),
  checkOutTime: z.string().default('11:00'),
  startingPrice: z.coerce.number().positive().optional().nullable(),
  sortOrder: z.coerce.number().int().default(0),
  gettingThere: z.any().optional().nullable(),
  nearby: z.any().optional().nullable(),
  amenities: z.array(z.string()).default([]),
  dining: z
    .array(
      z.object({
        name: z.string(),
        cuisine: z.string().optional(),
        timings: z.string().optional(),
        description: z.string(),
        image: z.string().optional(),
      })
    )
    .optional()
    .default([]),
  policies: z
    .object({
      cancellation: z.string().optional(),
      childPolicy: z.string().optional(),
      petPolicy: z.string().optional(),
      idRequirement: z.string().optional(),
    })
    .optional()
    .default({}),
  faqs: z
    .array(
      z.object({
        question: z.string(),
        answer: z.string(),
      })
    )
    .optional()
    .default([]),
  images: z
    .array(
      z.object({
        imageUrl: z.string().min(1),
        altText: z.string().default(''),
        caption: z.string().optional().nullable(),
        imageType: z.string().default('GALLERY'),
        category: z.enum(['EXTERIOR', 'ROOMS', 'DINING', 'VIEWS', 'SURROUNDINGS', 'WELLNESS']).default('EXTERIOR'),
        sortOrder: z.coerce.number().int().default(0),
      })
    )
    .optional(),
  featured: z.boolean().default(false),
  status: z.enum(['DRAFT', 'PUBLISHED', 'COMING_SOON', 'UNPUBLISHED', 'ARCHIVED']).default('DRAFT'),
  h1Title: z.string().max(255).optional().nullable(),
  seoTitle: z.string().max(255).optional().nullable(),
  seoDescription: z.string().optional().nullable(),
  canonicalUrl: z.string().max(500).optional().nullable(),
  ogImage: z.string().max(500).optional().nullable(),
});

export const roomSchema = z
  .object({
    hotelId: z.string().min(1),
    name: z.string().trim().min(2).max(191),
    slug: z.string().trim().min(2).max(191).regex(slugRegex),
    description: z.string().trim().min(10),
    roomSize: z.string().trim().min(2).max(80),
    bedType: z.string().trim().min(2).max(100),
    maxAdults: z.coerce.number().int().min(1).max(12),
    maxChildren: z.coerce.number().int().min(0).max(10),
    maxOccupancy: z.coerce.number().int().min(1).max(16),
    totalPhysicalRooms: z.coerce.number().int().min(1).max(500).default(5),
    baseRate: z.coerce.number().positive('Room base price must be greater than zero'),
    defaultTaxPercent: z.coerce.number().min(0).max(50).default(12),
    mealPlans: z.array(z.string()).min(1).default(['CP']),
    amenities: z.array(z.string()).default([]),
    cancellationPolicy: z.string().min(5),
    sortOrder: z.coerce.number().int().default(0),
    status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('ACTIVE'),
    images: z
      .array(
        z.object({
          imageUrl: z.string().min(1),
          altText: z.string().default(''),
          sortOrder: z.coerce.number().int().default(0),
        })
      )
      .optional(),
  })
  .refine((data) => data.maxOccupancy >= data.maxAdults, {
    message: 'Max occupancy must be greater than or equal to max adults',
    path: ['maxOccupancy'],
  });

export const inventoryBulkSchema = z.object({
  roomId: z.string().min(1),
  startDate: z.string().min(10),
  endDate: z.string().min(10),
  totalRooms: z.coerce.number().int().min(0).max(500),
  availableRooms: z.coerce.number().int().min(0).max(500),
  stopSell: z.boolean().default(false),
});

export const rateBulkSchema = z.object({
  roomId: z.string().min(1),
  startDate: z.string().min(10),
  endDate: z.string().min(10),
  basePrice: z.coerce.number().positive('Base price must be greater than 0'),
  taxPercent: z.coerce.number().min(0).max(50).default(12),
  extraAdultPrice: z.coerce.number().min(0).default(0),
  mealPlan: z.string().default('CP'),
  ratePlan: z.string().default('STANDARD'),
  seasonName: z.string().max(100).optional().nullable(),
  cancellationPolicy: z.string().min(5),
});

export const destinationSchema = z.object({
  name: z.string().trim().min(2).max(150),
  slug: z.string().trim().min(2).max(191).regex(slugRegex),
  state: z.string().max(100).optional().nullable(),
  shortDescription: z.string().optional().nullable(),
  description: z.string().min(20),
  heroImage: z.string().min(1),
  heroImageAlt: z.string().max(255).optional().nullable(),
  attractions: z
    .array(z.object({ title: z.string(), distance: z.string().optional(), description: z.string() }))
    .optional()
    .default([]),
  travelInfo: z
    .object({
      bestTime: z.string().optional(),
      nearestAirport: z.string().optional(),
      nearestRail: z.string().optional(),
      roadAccess: z.string().optional(),
    })
    .optional()
    .default({}),
  faqs: z.array(z.object({ question: z.string(), answer: z.string() })).optional().default([]),
  featured: z.boolean().default(false),
  seoTitle: z.string().max(255).optional().nullable(),
  seoDescription: z.string().optional().nullable(),
  canonicalUrl: z.string().max(500).optional().nullable(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED']).default('DRAFT'),
});

export const bookingInitiateSchema = z.object({
  hotelId: z.string().min(1),
  roomId: z.string().min(1),
  checkIn: z.string().min(10),
  checkOut: z.string().min(10),
  adults: z.coerce.number().int().min(1).max(20),
  children: z.coerce.number().int().min(0).max(15).default(0),
  roomCount: z.coerce.number().int().min(1).max(10).default(1),
  mealPlan: z.string().default('CP'),
  ratePlan: z.string().default('STANDARD'),
  promoCode: z.string().max(60).optional().nullable(),
  guestName: z.string().trim().min(2).max(150),
  guestEmail: z.string().trim().email().max(191),
  guestPhone: z.string().trim().min(7).max(50),
  guestCity: z.string().max(120).optional().nullable(),
  guestCountry: z.string().max(100).default('India'),
  specialRequests: z.string().max(2000).optional().nullable(),
  bookingSource: z.string().max(60).default('WEBSITE'),
  utmSource: z.string().max(120).optional().nullable(),
  utmMedium: z.string().max(120).optional().nullable(),
  utmCampaign: z.string().max(150).optional().nullable(),
});

export const blogPostSchema = z.object({
  title: z.string().trim().min(3).max(255),
  slug: z.string().trim().min(3).max(191).regex(slugRegex),
  excerpt: z.string().trim().min(10),
  content: z.string().trim().min(20),
  featuredImage: z.string().min(1),
  featuredImageAlt: z.string().max(255).optional().nullable(),
  authorName: z.string().max(150).default('Terraa Editorial'),
  categoryId: z.string().optional().nullable(),
  destinationId: z.string().optional().nullable(),
  tags: z.array(z.string()).optional().default([]),
  readingTimeMinutes: z.coerce.number().int().min(1).max(60).default(5),
  featured: z.boolean().default(false),
  status: z.enum(['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED']).default('DRAFT'),
  publishAt: z.string().optional().nullable(),
  seoTitle: z.string().max(255).optional().nullable(),
  seoDescription: z.string().optional().nullable(),
  canonicalUrl: z.string().max(500).optional().nullable(),
  focusKeyword: z.string().max(150).optional().nullable(),
  ogImage: z.string().max(500).optional().nullable(),
  noIndex: z.boolean().default(false),
});

export const offerSchema = z.object({
  title: z.string().trim().min(3).max(255),
  slug: z.string().trim().min(3).max(191).regex(slugRegex),
  subtitle: z.string().max(255).optional().nullable(),
  description: z.string().trim().min(10),
  image: z.string().min(1),
  imageAlt: z.string().max(255).optional().nullable(),
  promoCode: z.string().trim().toUpperCase().max(60).optional().nullable(),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT', 'PACKAGE']).default('PERCENTAGE'),
  discountValue: z.coerce.number().min(0),
  minNights: z.coerce.number().int().min(1).default(1),
  minAmount: z.coerce.number().min(0).optional().nullable(),
  startDate: z.string().min(10),
  endDate: z.string().min(10),
  applicableHotels: z.array(z.string()).default([]),
  terms: z.string().min(5),
  featured: z.boolean().default(false),
  seoTitle: z.string().max(255).optional().nullable(),
  seoDescription: z.string().optional().nullable(),
  status: z.enum(['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED']).default('DRAFT'),
});

export const experienceSchema = z.object({
  title: z.string().trim().min(3).max(255),
  slug: z.string().trim().min(3).max(191).regex(slugRegex),
  category: z.string().trim().min(2).max(100),
  shortDescription: z.string().trim().min(10),
  description: z.string().trim().min(20),
  image: z.string().min(1),
  imageAlt: z.string().max(255).optional().nullable(),
  hotelId: z.string().optional().nullable(),
  duration: z.string().max(80).optional().nullable(),
  priceIndication: z.string().max(120).optional().nullable(),
  ctaText: z.string().max(80).default('Enquire Now'),
  ctaType: z.enum(['ENQUIRY', 'BOOKING']).default('ENQUIRY'),
  featured: z.boolean().default(false),
  sortOrder: z.coerce.number().int().default(0),
  status: z.enum(['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED']).default('DRAFT'),
});

export const contactSettingsSchema = z.object({
  companyName: z.string().trim().min(2).max(255),
  // Optional until the business has a published number: an empty value hides it on the site.
  corporatePhone: z.string().trim().max(60).default(''),
  supportPhone: z.string().max(60).optional().nullable(),
  whatsapp: z.string().max(60).optional().nullable(),
  email: z.string().trim().email().max(191),
  reservationsEmail: z
    .union([z.string().trim().email().max(191), z.literal('')])
    .optional()
    .nullable()
    .transform((v) => v || null),
  address: z.string().trim().min(5),
  city: z.string().max(120).optional().nullable(),
  state: z.string().max(120).optional().nullable(),
  postalCode: z.string().max(30).optional().nullable(),
  country: z.string().max(100).default('India'),
  officeTimings: z.string().max(191),
  googleMapsUrl: z.string().max(500).optional().nullable(),
  googleMapsEmbed: z.string().optional().nullable(),
  socialLinks: z
    .object({
      instagram: z.string().optional(),
      facebook: z.string().optional(),
      youtube: z.string().optional(),
      linkedin: z.string().optional(),
    })
    .default({}),
  // Contact page: GST and the "Pay by bank transfer" card. Leave empty to hide.
  gstNumber: z.string().trim().max(30).optional().nullable(),
  bankAccountName: z.string().trim().max(191).optional().nullable(),
  bankAccountNumber: z.string().trim().max(40).optional().nullable(),
  bankAccountType: z.string().trim().max(40).optional().nullable(),
  bankName: z.string().trim().max(120).optional().nullable(),
  bankBranch: z.string().trim().max(120).optional().nullable(),
  bankIfsc: z.string().trim().max(20).optional().nullable(),
});

export const hotelDownloadSchema = z.object({
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(255).optional().nullable(),
  // An uploaded file (/uploads/...) or an https link; never javascript: or data: URLs.
  fileUrl: z
    .string()
    .trim()
    .min(3)
    .max(500)
    .refine((v) => /^\/(?!\/)/.test(v) || /^https?:\/\//i.test(v), 'Use an uploaded file or an http(s) link.'),
  fileSize: z.coerce.number().int().min(0).optional().nullable(),
  sortOrder: z.coerce.number().int().default(0),
});

export const reviewSchema = z.object({
  hotelId: z.string().optional().nullable(),
  guestName: z.string().trim().min(2).max(150),
  guestLocation: z.string().max(150).optional().nullable(),
  stayDate: z.string().max(80).optional().nullable(),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().max(255).optional().nullable(),
  review: z.string().trim().min(10),
  source: z.enum(['GOOGLE', 'TRIPADVISOR', 'DIRECT']).default('DIRECT'),
  sortOrder: z.coerce.number().int().default(0),
  verified: z.boolean().default(false),
  featuredOnHome: z.boolean().default(false),
  status: z.enum(['PENDING', 'PUBLISHED', 'HIDDEN']).default('PENDING'),
});

export const videoReviewSchema = z.object({
  hotelId: z.string().optional().nullable(),
  guestName: z.string().trim().min(2).max(150),
  stayPeriod: z.string().max(80).optional().nullable(),
  quote: z.string().trim().min(3).max(300),
  sourceType: z.enum(['UPLOAD', 'YOUTUBE', 'INSTAGRAM', 'VIMEO']).default('UPLOAD'),
  videoUrl: z.string().trim().min(3).max(500),
  posterUrl: z.string().trim().max(500).optional().nullable(),
  durationSec: z.coerce.number().int().min(1).max(600).optional().nullable(),
  sortOrder: z.coerce.number().int().default(0),
  status: z.enum(['DRAFT', 'PUBLISHED', 'HIDDEN']).default('DRAFT'),
  consentConfirmed: z.boolean().default(false),
});

export const redirectSchema = z.object({
  fromPath: z.string().trim().startsWith('/', 'Source path must start with /'),
  toPath: z.string().trim().min(1),
  statusCode: z.coerce.number().int().refine((c) => c === 301 || c === 302, 'Use 301 or 302'),
  isActive: z.boolean().default(true),
});

export const userCreateSchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(191),
  phone: z.string().max(40).optional().nullable(),
  password: z.string().min(8),
  roleId: z.string().min(1),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).default('ACTIVE'),
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  phone: z.string().max(40).optional().nullable(),
  password: z.string().min(8).optional(),
  roleId: z.string().min(1).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),
});

export const roleSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().max(255).optional().nullable(),
  permissions: z.array(z.string()),
});
