import React from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SiteDataProvider } from './context/SiteDataContext';
import { HomePage } from './pages/HomePage';
import { HotelsPage } from './pages/HotelsPage';
import { HotelDetailPage } from './pages/HotelDetailPage';
import {
  DestinationsPage,
  DestinationDetailPage,
  BlogsPage,
  BlogDetailPage,
} from './pages/DestinationsAndJournalPages';
import {
  OffersPage,
  ExperiencesPage,
  ContactPage,
  AboutPage,
  FaqsPage,
  LegalPage,
} from './pages/StaticAndContactPages';
import { BookingCheckoutPage, BookingThankYouPage, ManageBookingPage } from './pages/BookingPages';
import { AdminApp } from '../admin/AdminApp';
import { EnquiryModal, ConsentBanner } from './components/SharedWidgets';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function NotFoundPage() {
  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      <section className="container-terraa" style={{ padding: '110px 40px', textAlign: 'center' }}>
        <p className="lbl">404 · PAGE NOT FOUND</p>
        <h1 className="serif" style={{ margin: '0 0 16px', fontSize: '52px' }}>
          We Could Not Find That Page
        </h1>
        <p style={{ margin: '0 0 28px', color: '#4A4B44' }}>
          Explore our stays across Himachal Pradesh or return to the homepage.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
          <Link to="/" className="btn-primary">Homepage</Link>
          <Link to="/hotels" className="btn-outline">Our Hotels</Link>
        </div>
      </section>
      <SiteFooter showNewsletter={false} />
    </div>
  );
}

export function App({ initialData = {} }: { initialData?: Record<string, any> }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SiteDataProvider initialData={initialData}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/hotels" element={<HotelsPage />} />
          <Route path="/hotels/:slug" element={<HotelDetailPage />} />
          <Route path="/destinations" element={<DestinationsPage />} />
          <Route path="/destinations/:slug" element={<DestinationDetailPage />} />
          <Route path="/offers" element={<OffersPage />} />
          <Route path="/experiences" element={<ExperiencesPage />} />
          <Route path="/blogs" element={<BlogsPage />} />
          <Route path="/blogs/:slug" element={<BlogDetailPage />} />
          <Route path="/book" element={<BookingCheckoutPage />} />
          <Route path="/booking/thank-you" element={<BookingThankYouPage />} />
          <Route path="/manage-booking" element={<ManageBookingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/faqs" element={<FaqsPage />} />
          <Route path="/legal/:slug" element={<LegalPage />} />
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <EnquiryModal />
        <ConsentBanner />
      </SiteDataProvider>
    </QueryClientProvider>
  );
}
