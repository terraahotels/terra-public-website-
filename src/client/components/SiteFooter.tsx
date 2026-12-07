import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSiteData } from '../context/SiteDataContext';

export function SiteFooter({ showNewsletter = true }: { showNewsletter?: boolean }) {
  const { bootstrap, trackEvent, openBookingDrawer } = useSiteData();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const contact = bootstrap?.contact || {};
  const newsletterCfg = bootstrap?.homeCms?.newsletter || {};
  const displayNewsletter = showNewsletter && newsletterCfg.enabled !== false;
  const hotels = bootstrap?.bookingConfig?.hotels || [];

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/v1/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          landingPage: location.pathname,
        }),
      });
      const json = await resp.json();
      if (resp.ok && json.success) {
        setFeedback({ ok: true, msg: json.message || 'Subscribed to Terraa seasonal dispatches.' });
        setEmail('');
        trackEvent('lead_submission', { lead_type: 'newsletter' });
      } else {
        setFeedback({ ok: false, msg: json.error || 'Could not subscribe right now.' });
      }
    } catch {
      setFeedback({ ok: false, msg: 'Network error. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const social = contact?.socialLinks || {};

  return (
    <footer
      style={{
        background: '#0E1A22',
        color: 'rgba(244, 240, 232, 0.78)',
        fontFamily: 'Manrope, system-ui, sans-serif',
        fontSize: '14px',
        width: '100%',
      }}
    >
      {displayNewsletter && (
        <div style={{ background: '#14232E', borderTop: '1px solid rgba(230, 190, 85, 0.22)' }}>
          <div
            className="pad"
            style={{
              maxWidth: '1360px',
              margin: '0 auto',
              padding: '48px 40px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '28px',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div style={{ maxWidth: '520px' }}>
              <p className="eyebrow-light" style={{ marginBottom: '8px' }}>
                SEASONAL DISPATCH
              </p>
              <h2
                className="serif"
                style={{
                  margin: '0 0 6px',
                  fontSize: '36px',
                  color: '#F4F0E8',
                  lineHeight: 1.1,
                }}
              >
                {newsletterCfg.heading || 'Snowfall alerts & direct stay offers'}
              </h2>
              <p style={{ margin: 0, fontSize: '14px', color: 'rgba(244,240,232,0.78)' }}>
                {newsletterCfg.subtext ||
                  'New openings across Himachal Pradesh, seasonal packages, and mountain travel notes.'}
              </p>
            </div>
            <div style={{ flex: '0 1 480px' }}>
              <form
                onSubmit={handleSubscribe}
                style={{ display: 'flex', flexWrap: 'wrap', width: '100%' }}
              >
                <label style={{ flex: '1 1 220px', display: 'flex' }}>
                  <span style={{ position: 'absolute', left: '-9999px' }}>Email address</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Your email address"
                    style={{
                      flex: 1,
                      border: '1px solid rgba(244,240,232,0.32)',
                      background: '#0E1A22',
                      color: '#F4F0E8',
                      padding: '15px 16px',
                      font: '500 14px Manrope, sans-serif',
                      outline: 'none',
                    }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-crimson"
                  style={{ minHeight: '50px', padding: '0 26px' }}
                >
                  {submitting ? 'SENDING...' : newsletterCfg.buttonLabel || 'SUBSCRIBE'}
                </button>
              </form>
              {feedback && (
                <p
                  style={{
                    margin: '10px 0 0',
                    fontSize: '13px',
                    color: feedback.ok ? '#E6BE55' : '#FFB4AB',
                  }}
                >
                  {feedback.msg}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div
        className="pad"
        style={{
          maxWidth: '1360px',
          margin: '0 auto',
          padding: '60px 40px 40px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
          gap: '36px',
        }}
      >
        <div style={{ maxWidth: '300px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
            <img
              src="/logo/mark.png"
              alt="Terraa Hotels"
              style={{ width: '48px', height: '48px', objectFit: 'contain' }}
            />
            <div>
              <div className="serif" style={{ fontSize: '20px', letterSpacing: '0.1em', color: '#F4F0E8' }}>
                TERRAA HOTELS
              </div>
              <div style={{ fontSize: '9px', letterSpacing: '0.22em', color: '#E6BE55', textTransform: 'uppercase' }}>
                Himachal Pradesh
              </div>
            </div>
          </div>
          <p style={{ margin: '0 0 18px', lineHeight: 1.7, fontSize: '13px' }}>
            {bootstrap?.navigation?.footerTagline ||
              'Boutique mountain hotels, riverside stays, and Himalayan camps across Kullu, Manali, Kasol, Jibhi, and Sissu.'}
          </p>
          <div style={{ display: 'flex', gap: '8px' }}>
            {social.instagram && (
              <a
                href={social.instagram}
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                style={socialIconStyle}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                </svg>
              </a>
            )}
            {social.facebook && (
              <a
                href={social.facebook}
                target="_blank"
                rel="noreferrer"
                aria-label="Facebook"
                style={socialIconStyle}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M15 3h-3a4 4 0 0 0-4 4v3H6v4h2v7h4v-7h3l1-4h-4V7h3z" />
                </svg>
              </a>
            )}
            {social.youtube && (
              <a
                href={social.youtube}
                target="_blank"
                rel="noreferrer"
                aria-label="YouTube"
                style={socialIconStyle}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <rect x="2" y="5" width="20" height="14" rx="3" />
                  <path d="M10 9l5 3-5 3z" />
                </svg>
              </a>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
          <p style={colHeadingStyle}>OUR HOTELS</p>
          {hotels.length > 0 ? (
            hotels.slice(0, 8).map((h) => (
              <Link key={h.id} to={`/hotels/${h.slug}`} style={footerLinkStyle}>
                {h.name}
                {h.status === 'COMING_SOON' ? ' (Soon)' : ''}
              </Link>
            ))
          ) : (
            <Link to="/hotels" style={footerLinkStyle}>
              View All Hotels
            </Link>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
          <p style={colHeadingStyle}>EXPLORE</p>
          <Link to="/hotels" style={footerLinkStyle}>
            All Properties
          </Link>
          <Link to="/destinations" style={footerLinkStyle}>
            Destinations
          </Link>
          <Link to="/experiences" style={footerLinkStyle}>
            Experiences
          </Link>
          <Link to="/offers" style={footerLinkStyle}>
            Offers
          </Link>
          <Link to="/blogs" style={footerLinkStyle}>
            Travel Journal
          </Link>
          <Link to="/about" style={footerLinkStyle}>
            About Us
          </Link>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
          <p style={colHeadingStyle}>RESERVATIONS</p>
          <button
            type="button"
            onClick={() => openBookingDrawer({ sourcePage: 'HOME_DRAWER' })}
            style={{
              ...footerLinkStyle,
              background: 'none',
              border: 0,
              padding: 0,
              textAlign: 'left',
              cursor: 'pointer',
              font: 'inherit',
            }}
          >
            Request a Stay
          </button>
          <Link to="/faqs" style={footerLinkStyle}>
            FAQs
          </Link>
          <Link to="/contact" style={footerLinkStyle}>
            Contact Us
          </Link>
          <Link to="/legal/cancellation-policy" style={footerLinkStyle}>
            Cancellation Policy
          </Link>
          {contact?.corporatePhone && (
            <a href={`tel:${contact.corporatePhone}`} style={{ ...footerLinkStyle, color: '#E6BE55', marginTop: '6px' }}>
              {contact.corporatePhone}
            </a>
          )}
          {contact?.reservationsEmail && (
            <a href={`mailto:${contact.reservationsEmail}`} style={footerLinkStyle}>
              {contact.reservationsEmail}
            </a>
          )}
        </div>
      </div>

      <div
        className="pad"
        style={{
          maxWidth: '1360px',
          margin: '0 auto',
          padding: '20px 40px 28px',
          borderTop: '1px solid rgba(244, 240, 232, 0.1)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '12px',
          fontSize: '12px',
          color: 'rgba(244, 240, 232, 0.62)',
        }}
      >
        <span>© {new Date().getFullYear()} Terraa Hotels. All rights reserved.</span>
        <span style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
          <Link to="/legal/privacy-policy" style={footerLinkStyle}>
            Privacy Policy
          </Link>
          <Link to="/legal/terms-and-conditions" style={footerLinkStyle}>
            Terms &amp; Conditions
          </Link>
          <Link to="/legal/cookie-policy" style={footerLinkStyle}>
            Cookie Policy
          </Link>
        </span>
      </div>
    </footer>
  );
}

const colHeadingStyle: React.CSSProperties = {
  margin: '0 0 6px',
  fontSize: '10px',
  fontWeight: 700,
  letterSpacing: '0.22em',
  color: '#E6BE55',
  textTransform: 'uppercase',
};

const footerLinkStyle: React.CSSProperties = {
  color: 'rgba(244, 240, 232, 0.78)',
  textDecoration: 'none',
  fontSize: '13px',
};

const socialIconStyle: React.CSSProperties = {
  width: '36px',
  height: '36px',
  border: '1px solid rgba(244,240,232,0.22)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#F4F0E8',
};
