import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { useSiteData } from '../context/SiteDataContext';

// ============================================================================
// OFFERS PAGE (/offers)
// ============================================================================
export function OffersPage() {
  const { initialData, openEnquiryModal } = useSiteData();
  const [offers, setOffers] = useState<any[]>(() => initialData?.offersList || []);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (!initialData?.offersList) {
      fetch('/api/v1/offers')
        .then((r) => r.json())
        .then((res) => setOffers(res.data || []))
        .catch(() => {});
    }
  }, []);

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      <section className="container-terraa" style={{ paddingTop: '56px', paddingBottom: '40px', textAlign: 'center' }}>
        <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#6B6B63' }}>
          <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>Home</Link> / Offers
        </p>
        <p className="lbl">SEASONAL PRIVILEGES</p>
        <h1 className="serif" style={{ margin: '0 0 14px', fontSize: '58px', lineHeight: 1.04 }}>
          Exclusive Stay Offers
        </h1>
        <p style={{ margin: '0 auto', maxWidth: '580px', fontSize: '16px', lineHeight: 1.7, color: '#4A4B44' }}>
          Book directly with Terraa Hotels to enjoy extended-stay savings and bespoke resident privileges.
        </p>
      </section>

      <section className="container-terraa" style={{ paddingBottom: '84px', display: 'grid', gap: '32px' }}>
        {offers.map((o) => (
          <article
            key={o.id}
            className="card-terraa lift"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))' }}
          >
            <div style={{ minHeight: '300px', overflow: 'hidden' }}>
              <img className="img" src={o.image} alt={o.imageAlt || o.title} />
            </div>
            <div style={{ padding: '40px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <p className="lbl">{o.subtitle || 'DIRECT BOOKING OFFER'}</p>
              <h2 className="serif" style={{ margin: '0 0 14px', fontSize: '38px', lineHeight: 1.1 }}>
                {o.title}
              </h2>
              <p style={{ margin: '0 0 16px', fontSize: '15px', lineHeight: 1.7, color: '#4A4B44' }}>
                {o.description}
              </p>
              <p style={{ margin: '0 0 24px', fontSize: '12px', color: '#6B6B63' }}>
                <strong>Terms:</strong> {o.terms}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                <Link
                  to={`/book${o.promoCode ? `?promo=${encodeURIComponent(o.promoCode)}` : ''}`}
                  className="btn-primary"
                >
                  Reserve With Offer
                </Link>
                {o.promoCode && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(o.promoCode);
                      setCopiedCode(o.promoCode);
                      setTimeout(() => setCopiedCode(null), 2000);
                    }}
                    className="btn-outline"
                  >
                    {copiedCode === o.promoCode ? 'Copied!' : `Code: ${o.promoCode}`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    openEnquiryModal({
                      enquiryType: 'OFFER_ENQUIRY',
                      source: 'OFFERS',
                      prefillMessage: `Enquiring about offer: ${o.title} (${o.promoCode || ''})`,
                    })
                  }
                  className="btn-outline"
                >
                  Enquire
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>
      <SiteFooter />
    </div>
  );
}

// ============================================================================
// EXPERIENCES PAGE (/experiences)
// ============================================================================
export function ExperiencesPage() {
  const { initialData, openEnquiryModal } = useSiteData();
  const [experiences, setExperiences] = useState<any[]>(() => initialData?.experiencesList || []);

  useEffect(() => {
    if (!initialData?.experiencesList) {
      fetch('/api/v1/experiences')
        .then((r) => r.json())
        .then((res) => setExperiences(res.data || []))
        .catch(() => {});
    }
  }, []);

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      <section className="container-terraa" style={{ paddingTop: '56px', paddingBottom: '44px', textAlign: 'center' }}>
        <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#6B6B63' }}>
          <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>Home</Link> / Experiences
        </p>
        <p className="lbl">CURATED BY OUR NATURALISTS &amp; CHEFS</p>
        <h1 className="serif" style={{ margin: '0 0 14px', fontSize: '58px', lineHeight: 1.04 }}>
          Signature Experiences
        </h1>
        <p style={{ margin: '0 auto', maxWidth: '580px', fontSize: '16px', lineHeight: 1.7, color: '#4A4B44' }}>
          Authentic encounters with regional kitchens, botanical wellness, and living landscapes across Terraa sanctuaries.
        </p>
      </section>

      <section className="container-terraa" style={{ paddingBottom: '84px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(340px, 100%), 1fr))', gap: '32px' }}>
        {experiences.map((exp) => (
          <article key={exp.id} className="card-terraa lift" style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ height: '250px', overflow: 'hidden' }}>
              <img className="img" src={exp.image} alt={exp.imageAlt || exp.title} />
            </div>
            <div style={{ padding: '28px', flex: 1, display: 'flex', flexDirection: 'column' }}>
              <p className="lbl">
                {exp.category} {exp.hotel ? `· ${exp.hotel.city}` : ''}
              </p>
              <h2 className="serif" style={{ margin: '0 0 10px', fontSize: '30px' }}>{exp.title}</h2>
              <p style={{ margin: '0 0 14px', fontSize: '14px', lineHeight: 1.7, color: '#4A4B44', flex: 1 }}>
                {exp.description}
              </p>
              {(exp.duration || exp.priceIndication) && (
                <p style={{ margin: '0 0 18px', fontSize: '13px', color: '#6B6B63' }}>
                  {exp.duration ? `Duration: ${exp.duration}` : ''}{' '}
                  {exp.priceIndication ? `· ${exp.priceIndication}` : ''}
                </p>
              )}
              <button
                type="button"
                onClick={() =>
                  openEnquiryModal({
                    hotelId: exp.hotelId || undefined,
                    hotelName: exp.hotel?.name,
                    enquiryType: 'EXPERIENCE',
                    source: 'HOMEPAGE',
                    prefillMessage: `Experience reservation enquiry: ${exp.title}`,
                  })
                }
                className="btn-primary"
                style={{ alignSelf: 'flex-start' }}
              >
                {exp.ctaText || 'Enquire Now'}
              </button>
            </div>
          </article>
        ))}
      </section>
      <SiteFooter />
    </div>
  );
}

// ============================================================================
// CONTACT PAGE (/contact) — CORPORATE + PROPERTY CONTACTS + ENQUIRY FORM
// ============================================================================
export function ContactPage() {
  const { initialData, attribution, trackEvent, refreshBootstrap } = useSiteData();
  const location = useLocation();

  const [data, setData] = useState<any>(() => initialData?.contactPage || null);
  const [guestName, setGuestName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [hotelId, setHotelId] = useState('');
  const [enquiryType, setEnquiryType] = useState('ROOM_BOOKING');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/v1/contact-settings')
      .then((r) => r.json())
      .then((res) => {
        if (res.success) setData(res.data);
      })
      .catch(() => {});
    refreshBootstrap();
  }, []);

  const corporate = data?.corporate || {};
  const properties: any[] = data?.properties || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const resp = await fetch('/api/v1/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName,
          email,
          phone,
          hotelId: hotelId || null,
          enquiryType,
          message,
          source: enquiryType === 'WEDDING_EVENT' ? 'WEDDING_EVENTS' : 'CONTACT_PAGE',
          landingPage: attribution.landingPage || location.pathname,
          utmSource: attribution.utmSource || null,
          utmMedium: attribution.utmMedium || null,
          utmCampaign: attribution.utmCampaign || null,
        }),
      });
      const json = await resp.json();
      if (resp.ok && json.success) {
        setSubmittedRef(json.data.leadNumber);
        setGuestName('');
        setEmail('');
        setPhone('');
        setMessage('');
        trackEvent('lead_submission', { source: 'CONTACT_PAGE', enquiry_type: enquiryType });
      } else {
        setError(json.error || 'Please check your form details.');
      }
    } catch {
      setError('Network error while sending message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      <section className="container-terraa" style={{ paddingTop: '56px', paddingBottom: '40px', textAlign: 'center' }}>
        <p className="lbl">AT YOUR SERVICE</p>
        <h1 className="serif" style={{ margin: '0 0 14px', fontSize: '58px' }}>Contact Terraa Hotels</h1>
        <p style={{ margin: '0 auto', maxWidth: '580px', fontSize: '16px', color: '#4A4B44', lineHeight: 1.7 }}>
          Connect with our central reservations concierge or reach individual sanctuaries directly.
        </p>
      </section>

      <section className="container-terraa" style={{ paddingBottom: '68px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))', gap: '40px' }}>
        {/* Corporate Details */}
        <div style={{ display: 'grid', gap: '24px', alignContent: 'start' }}>
          <div className="card-terraa" style={{ padding: '32px' }}>
            <p className="lbl">CORPORATE &amp; CENTRAL RESERVATIONS</p>
            <h2 className="serif" style={{ margin: '0 0 16px', fontSize: '32px' }}>
              {corporate.companyName || 'Terraa Hotels & Resorts'}
            </h2>
            <div style={{ display: 'grid', gap: '12px', fontSize: '14px', lineHeight: 1.65 }}>
              {corporate.corporatePhone && (
                <p style={{ margin: 0 }}>
                  <strong>Corporate Phone:</strong>{' '}
                  <a href={`tel:${corporate.corporatePhone}`}>{corporate.corporatePhone}</a>
                </p>
              )}
              {corporate.supportPhone && (
                <p style={{ margin: 0 }}>
                  <strong>Guest Support:</strong>{' '}
                  <a href={`tel:${corporate.supportPhone}`}>{corporate.supportPhone}</a>
                </p>
              )}
              {corporate.whatsapp && (
                <p style={{ margin: 0 }}>
                  <strong>WhatsApp Concierge:</strong> {corporate.whatsapp}
                </p>
              )}
              {corporate.email && (
                <p style={{ margin: 0 }}>
                  <strong>Email:</strong>{' '}
                  <a href={`mailto:${corporate.email}`}>{corporate.email}</a>
                </p>
              )}
              {corporate.address && (
                <p style={{ margin: 0 }}>
                  <strong>Corporate Office:</strong> {corporate.address}
                  {corporate.city ? `, ${corporate.city}` : ''}
                  {corporate.postalCode ? ` – ${corporate.postalCode}` : ''}
                </p>
              )}
              {corporate.officeTimings && (
                <p style={{ margin: 0 }}>
                  <strong>Hours:</strong> {corporate.officeTimings}
                </p>
              )}
            </div>
            {corporate.googleMapsUrl && (
              <a
                href={corporate.googleMapsUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-outline"
                style={{ marginTop: '20px', fontSize: '12px', padding: '10px 16px' }}
              >
                View Corporate Office on Google Maps ↗
              </a>
            )}
          </div>

          {/* Individual Property Contacts */}
          <div className="card-terraa" style={{ padding: '32px' }}>
            <p className="lbl">PROPERTY RESERVATION DESKS</p>
            <h3 className="serif" style={{ margin: '0 0 18px', fontSize: '28px' }}>Individual Sanctuaries</h3>
            <div style={{ display: 'grid', gap: '16px' }}>
              {properties.map((p) => (
                <div key={p.id} style={{ paddingBottom: '14px', borderBottom: '1px solid #E6E0D4' }}>
                  <Link to={`/hotels/${p.slug}`} style={{ fontWeight: 700, fontSize: '15px', textDecoration: 'none' }}>
                    {p.name}
                  </Link>
                  <p style={{ margin: '4px 0', fontSize: '13px', color: '#4A4B44' }}>
                    {p.address}, {p.city}, {p.state}
                  </p>
                  <p style={{ margin: 0, fontSize: '13px', color: '#14232E' }}>
                    {p.phone} · {p.email}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive Contact / Enquiry Form */}
        <div className="card-terraa" style={{ padding: '40px' }}>
          <p className="lbl">WRITE TO US</p>
          <h2 className="serif" style={{ margin: '0 0 10px', fontSize: '36px' }}>Send an Enquiry</h2>
          <p style={{ margin: '0 0 24px', fontSize: '14px', color: '#4A4B44' }}>
            Whether planning a leisure stay, corporate retreat, or destination wedding, our team will assist promptly.
          </p>

          {submittedRef ? (
            <div style={{ background: '#F4F0E8', padding: '28px', border: '1px solid #DAD3C4', textAlign: 'center' }}>
              <p className="lbl" style={{ color: '#14232E' }}>ENQUIRY RECORDED</p>
              <h3 className="serif" style={{ margin: '0 0 10px', fontSize: '30px' }}>Thank You for Reaching Out</h3>
              <p style={{ margin: '0 0 18px', fontSize: '14px', color: '#4A4B44' }}>
                Reference ID: <strong>{submittedRef}</strong>. Our reservations specialist will contact you shortly.
              </p>
              <button type="button" onClick={() => setSubmittedRef(null)} className="btn-primary">
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '16px' }}>
              <div>
                <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Your Name *</label>
                <input
                  required
                  className="input-terraa"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Email *</label>
                  <input
                    type="email"
                    required
                    className="input-terraa"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                  />
                </div>
                <div>
                  <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Phone *</label>
                  <input
                    required
                    className="input-terraa"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXX XXXXX"
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Preferred Property</label>
                  <select className="input-terraa" value={hotelId} onChange={(e) => setHotelId(e.target.value)}>
                    <option value="">Corporate / All Properties</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Enquiry Nature</label>
                  <select className="input-terraa" value={enquiryType} onChange={(e) => setEnquiryType(e.target.value)}>
                    <option value="ROOM_BOOKING">Room Reservation</option>
                    <option value="WEDDING_EVENT">Weddings &amp; Celebrations</option>
                    <option value="CORPORATE">Corporate Offsite</option>
                    <option value="GENERAL">General Concierge</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Message *</label>
                <textarea
                  required
                  rows={4}
                  className="input-terraa"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Preferred dates, number of guests, or questions..."
                />
              </div>
              {error && <p style={{ margin: 0, color: '#9E2A2B', fontSize: '13px' }}>{error}</p>}
              <button type="submit" disabled={submitting} className="btn-primary">
                {submitting ? 'Submitting...' : 'Submit Enquiry'}
              </button>
            </form>
          )}
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}

// ============================================================================
// CMS-DRIVEN ABOUT, FAQS, AND LEGAL PAGES
// ============================================================================
export function AboutPage() {
  const { initialData } = useSiteData();
  const [page, setPage] = useState<any>(() =>
    initialData?.cmsPage?.slug === 'about' ? initialData.cmsPage : null
  );

  useEffect(() => {
    if (!page) {
      fetch('/api/v1/pages/about')
        .then((r) => r.json())
        .then((res) => setPage(res.data))
        .catch(() => {});
    }
  }, []);

  const content = page?.content || {};

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      <section className="container-terraa" style={{ maxWidth: '920px', paddingTop: '64px', paddingBottom: '80px' }}>
        <p className="lbl">{content.eyebrow || 'OUR STORY'}</p>
        <h1 className="serif" style={{ margin: '0 0 20px', fontSize: '56px', lineHeight: 1.06 }}>
          {content.heading || page?.title || 'About Terraa Hotels'}
        </h1>
        <p style={{ margin: '0 0 36px', fontSize: '18px', lineHeight: 1.75, color: '#24251F' }}>
          {content.intro}
        </p>

        <div style={{ display: 'grid', gap: '28px' }}>
          {(content.sections || []).map((sec: any, idx: number) => (
            <div key={idx} className="card-terraa" style={{ padding: '32px' }}>
              <h2 className="serif" style={{ margin: '0 0 12px', fontSize: '32px' }}>{sec.title}</h2>
              <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.8, color: '#4A4B44' }}>{sec.body}</p>
            </div>
          ))}
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}

export function FaqsPage() {
  const { initialData } = useSiteData();
  const [page, setPage] = useState<any>(() =>
    initialData?.cmsPage?.slug === 'faqs' ? initialData.cmsPage : null
  );

  useEffect(() => {
    if (!page) {
      fetch('/api/v1/pages/faqs')
        .then((r) => r.json())
        .then((res) => setPage(res.data))
        .catch(() => {});
    }
  }, []);

  const items: any[] = page?.content?.items || [];

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      <section className="container-terraa" style={{ maxWidth: '880px', paddingTop: '64px', paddingBottom: '80px' }}>
        <p className="lbl">GUEST SUPPORT</p>
        <h1 className="serif" style={{ margin: '0 0 28px', fontSize: '52px' }}>
          {page?.title || 'Frequently Asked Questions'}
        </h1>
        <div style={{ display: 'grid', gap: '16px' }}>
          {items.map((item, idx) => (
            <details key={idx} className="card-terraa" open={idx === 0} style={{ padding: '22px 26px' }}>
              <summary style={{ fontWeight: 700, fontSize: '16px', cursor: 'pointer' }}>
                {item.category ? `[${item.category}] ` : ''}{item.question}
              </summary>
              <p style={{ margin: '12px 0 0', fontSize: '14px', lineHeight: 1.75, color: '#4A4B44' }}>
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}

export function LegalPage() {
  const { slug } = useParams<{ slug: string }>();
  const { initialData } = useSiteData();
  const [page, setPage] = useState<any>(() =>
    initialData?.cmsPage?.slug === slug ? initialData.cmsPage : null
  );

  useEffect(() => {
    fetch(`/api/v1/pages/${encodeURIComponent(slug || 'privacy-policy')}`)
      .then((r) => r.json())
      .then((res) => setPage(res.data))
      .catch(() => {});
  }, [slug]);

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      <section className="container-terraa" style={{ maxWidth: '860px', paddingTop: '64px', paddingBottom: '80px' }}>
        <p className="lbl">LEGAL &amp; POLICIES</p>
        <h1 className="serif" style={{ margin: '0 0 12px', fontSize: '48px' }}>
          {page?.title || 'Policy'}
        </h1>
        {page?.content?.updatedDate && (
          <p style={{ margin: '0 0 28px', fontSize: '13px', color: '#6B6B63' }}>
            Last updated: {page.content.updatedDate}
          </p>
        )}
        <div className="card-terraa" style={{ padding: '36px', fontSize: '15px', lineHeight: 1.85, color: '#24251F', whiteSpace: 'pre-line' }}>
          {page?.content?.body || 'Loading policy document...'}
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
