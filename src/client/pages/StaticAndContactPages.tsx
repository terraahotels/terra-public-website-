import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { PageHero } from '../components/PageHero';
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
      <SiteHeader solid={false} />
      <PageHero
        image="/images/hotel-royal-nest.jpg"
        imageAlt="Terraa hotel terrace at night"
        height={680}
        crumbs={[{ label: 'Home', to: '/' }, { label: 'Offers' }]}
        kicker="BOOK DIRECT WITH TERRAA"
        title={
          <>
            Special stays,
            <br />
            <em>greater value.</em>
          </>
        }
      />
      <div style={{ height: '96px' }} />

      <section className="container-terraa" style={{ paddingBottom: '84px', display: 'grid', gap: '32px' }}>
        {offers.length === 0 && (
          <div className="empty-note">
            <p className="serif">No offers are running right now.</p>
            <p>Book direct with our reservations team for the best available rate at every Terraa hotel.</p>
            <Link className="ul" to="/contact">
              CONTACT RESERVATIONS
            </Link>
          </div>
        )}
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
              <h2 className="serif" style={{ margin: '0 0 14px', fontSize: '31px', lineHeight: 1.1 }}>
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
      <SiteHeader solid={false} />
      <PageHero
        image="/images/hotel-rudraksh.jpg"
        imageAlt="Riverside camp in Kasol"
        height={720}
        crumbs={[{ label: 'Home', to: '/' }, { label: 'Experiences' }]}
        kicker="SIGNATURE EXPERIENCES"
        title={
          <>
            Mountain days,
            <br />
            <em>riverside nights.</em>
          </>
        }
      />
      <div style={{ height: '96px' }} />

      <section className="container-terraa" style={{ paddingBottom: '84px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(340px, 100%), 1fr))', gap: '32px' }}>
        {experiences.length === 0 && (
          <div className="empty-note" style={{ gridColumn: '1 / -1' }}>
            <p className="serif">Experiences are being added.</p>
            <p>Ask our team what each valley offers during your stay — walks, bonfires, local food and more.</p>
            <Link className="ul" to="/contact">
              ASK OUR TEAM
            </Link>
          </div>
        )}
        {experiences.map((exp) => (
          <article key={exp.id} className="card-terraa lift" style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ height: '250px', overflow: 'hidden' }}>
              <img className="img" src={exp.image} alt={exp.imageAlt || exp.title} />
            </div>
            <div style={{ padding: '28px', flex: 1, display: 'flex', flexDirection: 'column' }}>
              <p className="lbl">
                {exp.category} {exp.hotel ? `· ${exp.hotel.city}` : ''}
              </p>
              <h2 className="serif" style={{ margin: '0 0 10px', fontSize: '25px' }}>{exp.title}</h2>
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
  const [dates, setDates] = useState('');
  const [consent, setConsent] = useState(false);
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
          enquiryType: enquiryType === 'GENERAL_OTHER' ? 'GENERAL' : enquiryType,
          message: dates.trim() ? `${message}\n\nTravel dates: ${dates.trim()}` : message,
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
        setDates('');
        setConsent(false);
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

  const digits = (v?: string | null) => String(v || '').replace(/[^\d+]/g, '');
  const phones: string[] = Array.from(
    new Set([corporate.corporatePhone, corporate.supportPhone].filter((p: any) => p && String(p).trim()))
  );
  const mainPhone = phones[0] || '';
  const mainEmail: string = corporate.reservationsEmail || corporate.email || '';
  const waNumber = digits(corporate.whatsapp).replace(/^\+/, '');
  const addressLines = [
    corporate.address,
    [corporate.city, [corporate.state, corporate.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', '),
  ].filter((x: any) => x && String(x).trim());
  const hasBank = Boolean(corporate.bankAccountNumber && corporate.bankIfsc);
  const shortName = (n: string) => String(n).replace(/\s+by\s+Terraa\s+Hotels\s*$/i, '');
  const directions = (h: any) =>
    h.latitude && h.longitude
      ? `https://www.google.com/maps/dir/?api=1&destination=${h.latitude},${h.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.name}, ${h.city || ''} ${h.state || ''}`)}`;

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      <section className="pad ct-head">
        <p className="ct-crumbs">
          <Link to="/">Home</Link> / Contact Us
        </p>
        <p className="lbl">GET IN TOUCH</p>
        <h1 className="serif">Contact Us</h1>
        <p className="ct-lead">Questions about a stay, an event or an existing booking? We&apos;re here to help.</p>
      </section>

      <section className="pad ct-main">
        <div className="ct-form">
          <h2 className="serif">Send an enquiry</h2>
          <p className="ct-req">Fields marked * are required.</p>

          {submittedRef ? (
            <div role="status" className="ct-done">
              <h3 className="serif">Thank you — your enquiry has been received.</h3>
              <p>
                Reference <strong>{submittedRef}</strong>. Our reservations team will reply shortly.
              </p>
              <button type="button" onClick={() => setSubmittedRef(null)} className="ul" style={{ border: 0, background: 'none', cursor: 'pointer', marginTop: '16px' }}>
                SEND ANOTHER MESSAGE
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="ct-grid">
              <label className="fld">
                FULL NAME *
                <input required autoComplete="name" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
              </label>
              <label className="fld">
                PHONE *
                <input required type="tel" autoComplete="tel" placeholder="+91" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </label>
              <label className="fld">
                EMAIL *
                <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="fld">
                ENQUIRY TYPE *
                <select value={enquiryType} onChange={(e) => setEnquiryType(e.target.value)}>
                  <option value="ROOM_BOOKING">Room booking</option>
                  <option value="GENERAL">Existing booking</option>
                  <option value="WEDDING_EVENT">Wedding / event</option>
                  <option value="CORPORATE">Corporate stay</option>
                  <option value="GENERAL_OTHER">Other</option>
                </select>
              </label>
              <label className="fld">
                HOTEL
                <select value={hotelId} onChange={(e) => setHotelId(e.target.value)}>
                  <option value="">Any / not sure</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {shortName(p.name)}
                      {p.city ? `, ${p.city}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="fld">
                TRAVEL DATES
                <input placeholder="e.g. 18–20 Dec" value={dates} onChange={(e) => setDates(e.target.value)} />
              </label>
              <label className="fld ct-span">
                MESSAGE *
                <textarea required rows={5} value={message} onChange={(e) => setMessage(e.target.value)} />
              </label>
              <label className="ct-consent ct-span">
                <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>
                  I agree that Terraa Hotels may contact me about this enquiry, as described in the{' '}
                  <Link to="/legal/privacy-policy">Privacy Policy</Link>.
                </span>
              </label>
              {error && (
                <p className="ct-span" role="alert" style={{ margin: 0, color: '#9E2A2B', fontSize: '13px' }}>
                  {error}
                </p>
              )}
              <button type="submit" disabled={submitting} className="ct-send ct-span">
                {submitting ? 'SENDING…' : 'SEND ENQUIRY'}
              </button>
            </form>
          )}
        </div>

        <aside className="ct-aside">
          <div className="ct-office">
            <p className="ct-office__k">CORPORATE OFFICE</p>
            <p className="ct-office__name">{corporate.companyName || 'Terraa Hotels'}</p>
            <dl>
              {addressLines.length > 0 && (
                <div>
                  <dt>Address</dt>
                  <dd>
                    {addressLines.map((l: string, i: number) => (
                      <React.Fragment key={i}>
                        {i > 0 && <br />}
                        {l}
                      </React.Fragment>
                    ))}
                  </dd>
                </div>
              )}
              {phones.length > 0 && (
                <div>
                  <dt>Phone</dt>
                  <dd className="ct-col">
                    {phones.map((p) => (
                      <a key={p} href={`tel:${digits(p)}`}>
                        {p}
                      </a>
                    ))}
                  </dd>
                </div>
              )}
              {mainEmail && (
                <div>
                  <dt>Email</dt>
                  <dd>
                    <a href={`mailto:${mainEmail}`}>{mainEmail}</a>
                  </dd>
                </div>
              )}
              {corporate.gstNumber && (
                <div>
                  <dt>GST</dt>
                  <dd className="ct-mono">{corporate.gstNumber}</dd>
                </div>
              )}
              {corporate.officeTimings && (
                <div>
                  <dt>Hours</dt>
                  <dd>{corporate.officeTimings}</dd>
                </div>
              )}
            </dl>
            {(mainPhone || waNumber || mainEmail) && (
              <div className="ct-office__btns">
                {mainPhone && (
                  <a href={`tel:${digits(mainPhone)}`} className="is-gold">
                    Call
                  </a>
                )}
                {waNumber && (
                  <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer">
                    WhatsApp
                  </a>
                )}
                {mainEmail && <a href={`mailto:${mainEmail}`}>Email</a>}
              </div>
            )}
          </div>
          {corporate.googleMapsUrl && (
            <div className="ct-map">
              <span>Corporate office{corporate.city ? ` · ${corporate.city}` : ''}</span>
              <a href={corporate.googleMapsUrl} target="_blank" rel="noopener noreferrer">
                Open in Google Maps →
              </a>
            </div>
          )}
        </aside>
      </section>

      {hasBank && (
        <section id="bank" className="ct-bank-wrap">
          <div className="pad ct-bank">
            <div className="ct-bank__txt">
              <p className="lbl">PAYMENT DETAILS</p>
              <h2 className="serif">Pay by bank transfer</h2>
              <p className="ct-bank__lead">For confirmed bookings, advance payments can be made directly to our company account.</p>
              <ol>
                <li>
                  Pay only after our team has <strong>confirmed your booking</strong> and the amount.
                </li>
                {corporate.bankAccountName && (
                  <li>
                    Check that the account name reads <strong>{corporate.bankAccountName}</strong>.
                  </li>
                )}
                {waNumber && (
                  <li>
                    Send the payment screenshot with your booking reference on WhatsApp to{' '}
                    <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700 }}>
                      {corporate.whatsapp}
                    </a>
                    .
                  </li>
                )}
              </ol>
              {corporate.gstNumber && <p className="ct-bank__gst">GST: {corporate.gstNumber}</p>}
            </div>
            <div className="ct-card">
              <div className="ct-card__brand">
                <img src="/logo/mark.png" alt="Terraa Hotels" width={84} height={84} />
                <p>TERRAA HOTELS</p>
              </div>
              <div className="ct-card__rows">
                {corporate.bankAccountName && <BankRow label="A/C NAME" value={corporate.bankAccountName} />}
                <BankRow label="A/C NO." value={corporate.bankAccountNumber} copy />
                {corporate.bankAccountType && <BankRow label="TYPE" value={corporate.bankAccountType} />}
                {corporate.bankName && <BankRow label="BANK" value={corporate.bankName} />}
                {corporate.bankBranch && <BankRow label="BRANCH" value={corporate.bankBranch} />}
                <BankRow label="IFSC" value={corporate.bankIfsc} copy />
              </div>
              <p className="ct-card__foot">{corporate.companyName || 'Terraa Hotels'}</p>
            </div>
          </div>
        </section>
      )}

      {properties.length > 0 && (
        <section className="ct-hotels-wrap">
          <div className="pad ct-hotels">
            <p className="lbl">CONTACT A HOTEL DIRECTLY</p>
            <h2 className="serif">Our hotels</h2>
            <div className="ct-hotels__grid">
              {properties.map((h) => {
                const tel = h.receptionPhone || h.phone;
                const mail = h.reservationEmail || h.email;
                return (
                  <div key={h.id} className="ct-hotel">
                    <h3 className="serif">
                      <Link to={`/hotels/${h.slug}`}>{shortName(h.name)}</Link>
                    </h3>
                    <p className="ct-hotel__place">{[h.destination?.name || h.city, h.state].filter(Boolean).join(', ')}</p>
                    <p className="ct-hotel__lines">
                      {tel && <a href={`tel:${digits(tel)}`}>{tel}</a>}
                      {tel && mail && <br />}
                      {mail && <a href={`mailto:${mail}`}>{mail}</a>}
                    </p>
                    <a className="ct-hotel__dir" href={directions(h)} target="_blank" rel="noopener noreferrer">
                      Directions →
                    </a>
                  </div>
                );
              })}
            </div>
            {mainPhone && (
              <p className="ct-hotels__note">
                For any hotel, you can also call our central reservations on <a href={`tel:${digits(mainPhone)}`}>{mainPhone}</a>.
              </p>
            )}
          </div>
        </section>
      )}
      <SiteFooter />
    </div>
  );
}

function BankRow({ label, value, copy }: { label: string; value: string; copy?: boolean }) {
  const [copied, setCopied] = useState(false);
  const doCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: the value stays selectable */
    }
  };
  return (
    <div className="ct-row">
      <span className="ct-row__k">{label}</span>
      <span className="ct-row__v">{value}</span>
      {copy && (
        <button type="button" onClick={doCopy} aria-label={`Copy ${label.toLowerCase()}`}>
          {copied ? 'COPIED' : 'COPY'}
        </button>
      )}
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
      <SiteHeader solid={false} />
      <PageHero
        image="/images/hotel-mangalam.jpg"
        imageAlt="The Mangalam beside the Tirthan river"
        height={780}
        crumbs={[{ label: 'Home', to: '/' }, { label: 'About' }]}
        kicker="ABOUT TERRAA HOTELS"
        title={
          <>
            Many mountains.
            <br />
            <em>One trusted stay.</em>
          </>
        }
      />
      <section className="container-terraa" style={{ maxWidth: '1100px', paddingTop: '128px', paddingBottom: '96px', textAlign: 'center' }}>
        <p className="lbl">{content.eyebrow || 'OUR STORY'}</p>
        {(content.heading || page?.title) && (
          <h2 className="serif" style={{ margin: '0 0 20px', fontSize: '28px', lineHeight: 1.2, color: '#7A6334' }}>
            {content.heading || page?.title}
          </h2>
        )}
        {content.intro && (
          <p className="serif" style={{ margin: 0, fontSize: '38px', lineHeight: 1.25 }}>
            {content.intro}
          </p>
        )}
      </section>
      <section className="container-terraa" style={{ maxWidth: '920px', paddingBottom: '96px' }}>
        <div style={{ display: 'grid', gap: '28px' }}>
          {(content.sections || []).map((sec: any, idx: number) => (
            <div key={idx} className="card-terraa" style={{ padding: '32px' }}>
              <h2 className="serif" style={{ margin: '0 0 12px', fontSize: '26px' }}>{sec.title}</h2>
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
        <h1 className="serif" style={{ margin: '0 0 28px', fontSize: '43px' }}>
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
        <h1 className="serif" style={{ margin: '0 0 12px', fontSize: '39px' }}>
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
