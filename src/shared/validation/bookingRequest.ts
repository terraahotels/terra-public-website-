import { z } from 'zod';
import { SOURCE_PAGES } from '../constants/index';

export function normalizeIndianPhone(input: string): string {
  const digits = String(input || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(input: string): boolean {
  const ten = normalizeIndianPhone(input);
  return /^[6-9]\d{9}$/.test(ten);
}

export function formatIndianPhoneDisplay(input: string): string {
  const ten = normalizeIndianPhone(input);
  if (ten.length === 10) {
    return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
  }
  return input;
}

export function calculateNights(checkIn: string, checkOut: string): number {
  const inDate = new Date(`${checkIn}T00:00:00Z`);
  const outDate = new Date(`${checkOut}T00:00:00Z`);
  if (Number.isNaN(inDate.getTime()) || Number.isNaN(outDate.getTime())) return 0;
  const diffMs = outDate.getTime() - inDate.getTime();
  return Math.round(diffMs / 86_400_000);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTomorrowIsoDate(fromIso?: string): string {
  const base = fromIso ? new Date(`${fromIso}T00:00:00`) : new Date();
  base.setDate(base.getDate() + 1);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatHumanDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export interface BookingValidationOptions {
  maxRooms?: number;
  maxNights?: number;
  requireEmail?: boolean;
  allowPastDatesForTest?: boolean;
}

/**
 * Base object shared by the server (full request) and the BookingWidget (step 2 guest details).
 * Keeping one definition guarantees the client and the API apply the same rules and messages.
 */
function buildBookingRequestObject(options: BookingValidationOptions = {}) {
  const maxRooms = options.maxRooms ?? 10;
  const requireEmail = options.requireEmail ?? true;

  return z.object({
      hotelSlug: z.string().max(120).optional().nullable(),
      hotelId: z.string().max(120).optional().nullable(),
      destination: z.string().max(120).optional().nullable(),
      checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid check-in date.'),
      checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid check-out date.'),
      adults: z.coerce.number().int().min(1, 'At least 1 adult is required.').max(12, 'Maximum 12 adults per request.'),
      children: z.coerce.number().int().min(0).max(8, 'Maximum 8 children per request.').default(0),
      rooms: z.coerce.number().int().min(1, 'At least 1 room is required.').max(maxRooms, `Maximum ${maxRooms} rooms per request.`),
      fullName: z.string().trim().min(2, 'Please enter your full name.').max(120),
      phone: z
        .string()
        .trim()
        .refine((v) => isValidIndianMobile(v), 'Please enter a valid 10-digit Indian mobile number.'),
      email: requireEmail
        ? z.string().trim().email('Please enter a valid email address.').max(160)
        : z
            .string()
            .trim()
            .email('Please enter a valid email address.')
            .max(160)
            .optional()
            .or(z.literal('')),
      specialRequest: z.string().trim().max(500, 'Special request must be 500 characters or fewer.').optional().default(''),
      promoCode: z.string().trim().max(60).optional().default(''),
      roomName: z.string().trim().max(150).optional().default(''),
      enquiryType: z.enum(['ROOM_BOOKING', 'STAY', 'GROUP', 'WEDDING', 'CORPORATE', 'EXPERIENCE', 'GENERAL']).optional().default('ROOM_BOOKING'),
      sourcePage: z.enum(SOURCE_PAGES).optional().default('HOME_HERO'),
      landingPage: z.string().max(300).optional(),
      utmSource: z.string().max(100).optional(),
      utmMedium: z.string().max(100).optional(),
      utmCampaign: z.string().max(100).optional(),
      company: z.string().max(200).optional(), // Honeypot field — must remain empty
      turnstileToken: z.string().max(2048).optional(),
  });
}

/** Step 2 of the BookingWidget: guest details, validated with the exact server rules. */
export function createGuestDetailsSchema(options: BookingValidationOptions = {}) {
  return buildBookingRequestObject(options).pick({
    fullName: true,
    phone: true,
    email: true,
    specialRequest: true,
    company: true,
  });
}

export type GuestDetailsInput = z.infer<ReturnType<typeof createGuestDetailsSchema>>;

export function createBookingRequestSchema(options: BookingValidationOptions = {}) {
  const maxNights = options.maxNights ?? 30;

  return buildBookingRequestObject(options)
    .superRefine((data, ctx) => {
      const today = getTodayIsoDate();
      if (!options.allowPastDatesForTest && data.checkIn < today) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['checkIn'],
          message: 'Check-in date cannot be in the past.',
        });
      }
      const nights = calculateNights(data.checkIn, data.checkOut);
      if (nights <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['checkOut'],
          message: 'Check-out date must be after check-in date.',
        });
      } else if (nights > maxNights) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['checkOut'],
          message: `Stays longer than ${maxNights} nights require a direct group enquiry.`,
        });
      }
    });
}

export const bookingRequestSchema = createBookingRequestSchema();
export type BookingRequestInput = z.infer<typeof bookingRequestSchema>;
