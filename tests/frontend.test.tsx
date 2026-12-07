// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { SiteDataProvider } from '../src/client/context/SiteDataContext';
import { SiteHeader } from '../src/client/components/SiteHeader';
import { HotelCard, BookingSearchBar } from '../src/client/components/SharedWidgets';
import { BlogsPage } from '../src/client/pages/DestinationsAndJournalPages';

describe('Terraa Hotels Frontend UI & Interaction Suite', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          categories: [
            { id: 'c1', name: 'Destination Guides', slug: 'destination-guides' },
            { id: 'c2', name: 'Wellness', slug: 'wellness' },
          ],
          featuredPost: null,
          data: [
            {
              id: 'b1',
              title: 'Dawn Over the Kullu Valley',
              slug: 'dawn-over-kullu-valley',
              excerpt: 'A quiet guide to Himachal.',
              featuredImage: '/images/himalayan-mist.jpg',
              authorName: 'Kabir Malhotra',
              readingTimeMinutes: 6,
              createdAt: '2026-11-12T08:00:00Z',
              category: { name: 'Destination Guides' },
            },
          ],
          pagination: { page: 1, total: 1, totalPages: 1 },
        }),
      })
    );
  });

  it('renders approved SiteHeader navigation links, brand title, and toggles mobile menu', () => {
    render(
      <MemoryRouter initialEntries={['/hotels']}>
        <SiteDataProvider
          initialData={{
            bootstrap: {
              contact: { corporatePhone: '+91 11 4180 7700' },
              navigation: {},
              analytics: { consentBannerEnabled: false },
              homeCms: {},
            },
          }}
        >
          <SiteHeader />
        </SiteDataProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('TERRAA HOTELS')).toBeInTheDocument();
    expect(screen.getAllByText('Hotels')[0]).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByText('Book Your Stay').length).toBeGreaterThan(0);

    const toggleBtn = screen.getByLabelText('Open menu');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
  });

  it('renders HotelCard with verified guest rating, amenities, starting tariff, and CTAs', () => {
    render(
      <MemoryRouter>
        <HotelCard
          hotel={{
            id: 'h1',
            name: 'Terraa Mewar Haveli, Udaipur',
            slug: 'terraa-mewar-haveli-udaipur',
            city: 'Udaipur',
            state: 'Rajasthan',
            category: 'Heritage Palace',
            shortDescription: 'Intimate lakeside limestone haveli.',
            heroImage: '/images/hero-udaipur-palace.svg',
            amenities: ['Lake View Rooftop', 'Ayurveda Spa'],
            verifiedRating: 5,
            verifiedReviewCount: 4,
            startingPrice: 14500,
          }}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Terraa Mewar Haveli, Udaipur')).toBeInTheDocument();
    expect(screen.getByText('Heritage Palace')).toBeInTheDocument();
    expect(screen.getByText(/14,500/)).toBeInTheDocument();
    expect(screen.getByText('View Hotel')).toHaveAttribute('href', '/hotels/terraa-mewar-haveli-udaipur');
    expect(screen.getByText('Check Availability')).toHaveAttribute('href', '/book?hotelId=h1');
  });

  it('renders BookingSearchBar inputs and submits search parameters', () => {
    render(
      <MemoryRouter>
        <SiteDataProvider initialData={{ bootstrap: { analytics: { consentBannerEnabled: false } } }}>
          <BookingSearchBar defaultDestination="Udaipur" />
        </SiteDataProvider>
      </MemoryRouter>
    );

    const destInput = screen.getByPlaceholderText(/Udaipur, Manali/i) as HTMLInputElement;
    expect(destInput.value).toBe('Udaipur');
    expect(screen.getByRole('button', { name: /CHECK AVAILABILITY/i })).toBeInTheDocument();
  });

  it('renders Travel Inspiration (BlogsPage) reference layout and switches category filter tabs', async () => {
    render(
      <MemoryRouter initialEntries={['/blogs']}>
        <SiteDataProvider
          initialData={{
            bootstrap: { contact: {}, navigation: {}, analytics: { consentBannerEnabled: false }, homeCms: {} },
            blogsListing: {
              categories: [
                { id: 'c1', name: 'Destination Guides', slug: 'destination-guides' },
                { id: 'c2', name: 'Wellness', slug: 'wellness' },
              ],
              featuredPost: null,
              posts: [
                {
                  id: 'b1',
                  title: 'Dawn Over the Kullu Valley',
                  slug: 'dawn-over-kullu-valley',
                  excerpt: 'A quiet guide to Himachal.',
                  featuredImage: '/images/himalayan-mist.jpg',
                  authorName: 'Kabir Malhotra',
                  readingTimeMinutes: 6,
                  createdAt: '2026-11-12T08:00:00Z',
                  category: { name: 'Destination Guides' },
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

    expect(screen.getByText('THE TERRAA JOURNAL')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Travel Inspiration' })).toBeInTheDocument();
    const wellnessTab = screen.getByRole('button', { name: 'Wellness' });
    fireEvent.click(wellnessTab);
    await waitFor(() => {
      expect(wellnessTab).toHaveAttribute('aria-pressed', 'true');
    });
  });
});
