// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { SiteDataProvider } from '../src/client/context/SiteDataContext';
import { SiteHeader } from '../src/client/components/SiteHeader';
import { HotelCard } from '../src/client/components/SharedWidgets';
import {
  BookingWidget,
  groupHotelsByDestination,
  guestSummaryLabel,
  nextDay,
} from '../src/client/components/BookingWidget';
import { BlogsPage } from '../src/client/pages/DestinationsAndJournalPages';

const HOTELS = [
  {
    id: 'h1',
    name: 'Tree Valley by Terraa Hotels',
    slug: 'tree-valley-manali',
    city: 'Manali',
    status: 'PUBLISHED',
    destination: { name: 'Manali', slug: 'manali' },
  },
  {
    id: 'h2',
    name: 'Mist Wood by Terraa Hotels',
    slug: 'mist-wood-dalhousie',
    city: 'Dalhousie',
    status: 'PUBLISHED',
    destination: { name: 'Dalhousie', slug: 'dalhousie' },
  },
  {
    id: 'h3',
    name: 'Upcoming Lodge',
    slug: 'upcoming-lodge',
    city: 'Kasol',
    status: 'COMING_SOON',
    destination: { name: 'Kasol', slug: 'kasol' },
  },
];

const bootstrap = (over: Record<string, any> = {}) => ({
  contact: { email: 'reservations@terraahotels.com', corporatePhone: '' },
  navigation: {},
  analytics: { consentBannerEnabled: false },
  homeCms: {},
  hotels: HOTELS,
  destinations: [],
  bookingConfig: {
    hotels: HOTELS,
    bookingForm: { maxRooms: 4, maxGuestsPerRoom: 4, maxNights: 30, emailRequired: true, consentText: 'We use your details only to reply.' },
    whatsapp: { afterSubmit: 'BUTTON_ONLY', desktopMode: 'WEB' },
    reviews: {},
  },
  ...over,
});

function renderWithSite(ui: React.ReactElement, path = '/', boot = bootstrap()) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SiteDataProvider initialData={{ bootstrap: boot }}>{ui}</SiteDataProvider>
    </MemoryRouter>
  );
}

function isoIn(days: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe('BookingWidget helpers', () => {
  it('formats the guest summary with singular and plural forms', () => {
    expect(guestSummaryLabel(1, 0, 1)).toBe('1 Adult · 1 Room');
    expect(guestSummaryLabel(2, 1, 1)).toBe('2 Adults · 1 Child · 1 Room');
    expect(guestSummaryLabel(4, 3, 2)).toBe('4 Adults · 3 Children · 2 Rooms');
  });

  it('computes the next day across month and year boundaries', () => {
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
    expect(nextDay('2027-02-28')).toBe('2027-03-01');
  });

  it('groups only published hotels by destination', () => {
    const groups = groupHotelsByDestination(HOTELS as any);
    expect(groups.map((g) => g.destination)).toEqual(['Manali', 'Dalhousie']);
    expect(groups.flatMap((g) => g.items.map((h) => h.slug))).not.toContain('upcoming-lodge');
  });
});

describe('BookingWidget', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('/api/v1/booking-requests') && init?.method === 'POST') {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            ref: 'TH-REQ-000321',
            whatsappUrl: 'https://wa.me/919800000000?text=Hello',
            whatsappText: 'Hello Terraa Hotels',
            autoOpen: false,
            desktopMode: 'WEB',
            thankYouUrl: '/booking/thank-you?ref=TH-REQ-000321',
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ success: true, data: {} }) };
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders both layouts with the hotel list grouped by destination', () => {
    const { unmount } = renderWithSite(<BookingWidget layout="bar" />);
    expect(screen.getByTestId('booking-widget')).toHaveAttribute('data-layout', 'bar');
    const select = screen.getByLabelText('Hotel or destination');
    expect(within(select).getByRole('group', { name: 'Manali' })).toBeInTheDocument();
    expect(within(select).queryByText(/Upcoming Lodge/)).not.toBeInTheDocument();
    unmount();

    renderWithSite(<BookingWidget layout="stack" tone="ivory" />);
    expect(screen.getByTestId('booking-widget')).toHaveAttribute('data-layout', 'stack');
  });

  it('keeps check-out after check-in and shows the number of nights', () => {
    renderWithSite(<BookingWidget layout="bar" />);
    const checkIn = screen.getByTestId('bw-checkin') as HTMLInputElement;
    const checkOut = screen.getByTestId('bw-checkout') as HTMLInputElement;

    fireEvent.change(checkIn, { target: { value: isoIn(10) } });
    expect(checkOut.min).toBe(isoIn(11));
    fireEvent.change(checkOut, { target: { value: isoIn(13) } });
    expect(screen.getByTestId('bw-nights')).toHaveTextContent('3 NIGHTS');

    // Moving check-in onto/after the current check-out clears check-out.
    fireEvent.change(checkIn, { target: { value: isoIn(13) } });
    expect(checkOut.value === '' || checkOut.value > isoIn(13)).toBe(true);
    expect(checkOut.min).toBe(isoIn(14));
  });

  it('asks for dates before opening step 2', () => {
    renderWithSite(<BookingWidget layout="bar" />);
    fireEvent.click(screen.getByRole('button', { name: 'BOOK NOW' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /Complete your booking request/ })).not.toBeInTheDocument();
  });

  it('clamps the guest steppers to their limits', () => {
    renderWithSite(<BookingWidget layout="bar" />);
    fireEvent.click(screen.getByRole('button', { name: /GUESTS & ROOMS/ }));

    const fewerAdults = screen.getByRole('button', { name: 'Fewer adults' });
    fireEvent.click(fewerAdults);
    fireEvent.click(fewerAdults);
    expect(screen.getByTestId('stepper-adults')).toHaveTextContent('1');

    const fewerChildren = screen.getByRole('button', { name: 'Fewer children' });
    fireEvent.click(fewerChildren);
    expect(screen.getByTestId('stepper-children')).toHaveTextContent('0');

    const moreRooms = screen.getByRole('button', { name: 'More rooms' });
    for (let i = 0; i < 10; i += 1) fireEvent.click(moreRooms);
    expect(screen.getByTestId('stepper-rooms')).toHaveTextContent('4'); // maxRooms from settings
  });

  it('validates step 2, submits, and shows the reference with a WhatsApp link', async () => {
    renderWithSite(<BookingWidget layout="bar" sourcePage="HOTEL_DETAIL" />);
    fireEvent.change(screen.getByLabelText('Hotel or destination'), { target: { value: 'tree-valley-manali' } });
    fireEvent.change(screen.getByTestId('bw-checkin'), { target: { value: isoIn(20) } });
    fireEvent.change(screen.getByTestId('bw-checkout'), { target: { value: isoIn(22) } });
    fireEvent.click(screen.getByRole('button', { name: 'BOOK NOW' }));

    const dialog = await screen.findByRole('dialog', { name: 'Complete your booking request' });
    const send = within(dialog).getByRole('button', { name: /SEND REQUEST/ });

    // Empty form → inline messages, no request sent.
    await act(async () => {
      fireEvent.click(send);
    });
    await waitFor(() => expect(within(dialog).getAllByRole('alert').length).toBeGreaterThanOrEqual(2));
    expect(fetchMock.mock.calls.some(([u, i]) => String(u).includes('/booking-requests') && i?.method === 'POST')).toBe(false);

    fireEvent.change(within(dialog).getByLabelText(/FULL NAME/), { target: { value: 'Asha Verma' } });
    fireEvent.change(within(dialog).getByPlaceholderText('10-digit number'), { target: { value: '98 7654-3210' } });
    fireEvent.change(within(dialog).getByLabelText(/EMAIL/), { target: { value: 'asha@example.test' } });
    await act(async () => {
      fireEvent.click(send);
    });

    const success = await screen.findByTestId('bw-success');
    expect(screen.getByTestId('bw-ref')).toHaveTextContent('TH-REQ-000321');
    expect(within(success).getByRole('link', { name: /CONTINUE ON WHATSAPP/ })).toHaveAttribute(
      'href',
      'https://wa.me/919800000000?text=Hello'
    );
    expect(success).toHaveTextContent(/confirmed only after our team confirms availability/i);
    expect(success).not.toHaveTextContent(/your (booking|stay|reservation) is confirmed(?! only after)/i);

    const post = fetchMock.mock.calls.find(([u, i]) => String(u).includes('/booking-requests') && i?.method === 'POST')!;
    const body = JSON.parse(String(post[1]!.body));
    expect(body).toMatchObject({
      hotelSlug: 'tree-valley-manali',
      checkIn: isoIn(20),
      checkOut: isoIn(22),
      fullName: 'Asha Verma',
      phone: '9876543210',
      email: 'asha@example.test',
      sourcePage: 'HOTEL_DETAIL',
    });
  });
});

describe('SiteHeader', () => {
  it('opens the full-screen menu, traps it as a dialog and closes on Escape', async () => {
    renderWithSite(<SiteHeader />, '/hotels');

    expect(screen.getAllByText('TERRAA').length).toBeGreaterThan(0);
    const menuBtn = screen.getByRole('button', { name: 'Open menu' });
    expect(menuBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(menuBtn);
    expect(menuBtn).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('dialog', { name: 'Site menu' });
    expect(menu).not.toHaveAttribute('inert');
    expect(within(menu).getByRole('navigation', { name: 'Menu' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(menuBtn).toHaveAttribute('aria-expanded', 'false'));
    expect(menu).toHaveAttribute('inert');
  });

  it('hides reservation phone when none is configured', () => {
    renderWithSite(<SiteHeader />);
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
  });
});

describe('HotelCard', () => {
  it('shows real data and a Check availability request action instead of a booking promise', () => {
    renderWithSite(
      <HotelCard
        hotel={{
          id: 'h1',
          name: 'Tree Valley by Terraa Hotels',
          slug: 'tree-valley-manali',
          city: 'Manali',
          state: 'Himachal Pradesh',
          category: 'Hotel',
          shortDescription: 'Valley-facing rooms in Manali.',
          heroImage: '/images/hotel-tree-valley.jpg',
          amenities: ['Free Wi-Fi'],
          status: 'PUBLISHED',
        }}
      />
    );
    expect(screen.getByRole('heading', { name: 'Tree Valley' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View hotel' })).toHaveAttribute('href', '/hotels/tree-valley-manali');
    expect(screen.getByRole('button', { name: 'Check availability' })).toBeInTheDocument();
    expect(screen.queryByText(/★/)).not.toBeInTheDocument(); // no rating without verified reviews
  });
});

describe('BlogsPage', () => {
  it('renders the journal layout and switches category tabs', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true, data: [], categories: [], pagination: { total: 0 } }) }));
    render(
      <MemoryRouter initialEntries={['/blogs']}>
        <SiteDataProvider
          initialData={{
            bootstrap: bootstrap(),
            blogsListing: {
              categories: [
                { id: 'c1', name: 'Manali Guide', slug: 'manali-guide' },
                { id: 'c2', name: 'Travel Tips', slug: 'travel-tips' },
              ],
              featuredPost: null,
              posts: [
                {
                  id: 'b1',
                  title: 'Dawn Over the Kullu Valley',
                  slug: 'dawn-over-kullu-valley',
                  excerpt: 'A quiet guide to Himachal.',
                  featuredImage: '/images/himalayan-mist.jpg',
                  authorName: 'Terraa Team',
                  readingTimeMinutes: 6,
                  createdAt: '2026-11-12T08:00:00Z',
                  category: { name: 'Manali Guide' },
                },
              ],
              total: 1,
            },
          }}
        >
          <BlogsPage />
        </SiteDataProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Travel Inspiration' })).toBeInTheDocument();
    const tab = screen.getByRole('button', { name: 'Travel Tips' });
    fireEvent.click(tab);
    await waitFor(() => expect(tab).toHaveAttribute('aria-pressed', 'true'));
    vi.unstubAllGlobals();
  });
});
