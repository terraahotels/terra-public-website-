import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSiteData } from '../context/SiteDataContext';

/** Hero A footer (design-reference/components/SiteFooter.dc.html). All contact data comes from admin settings. */

const shortName = (name: string) => name.replace(/\s+by\s+Terraa\s+Hotels\s*$/i, '').trim();
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

export function SiteFooter({ showNewsletter = true }: { showNewsletter?: boolean }) {
  const { bootstrap, trackEvent } = useSiteData();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const contact = bootstrap?.contact || {};
  const newsletterCfg = bootstrap?.homeCms?.newsletter || {};
  const displayNewsletter = showNewsletter && newsletterCfg.enabled !== false;
  const hotels = (bootstrap?.bookingConfig?.hotels || []).filter((h) => h.status !== 'DRAFT');
  const social = (contact?.socialLinks || {}) as Record<string, string>;
  const phones = Array.from(
    new Set([contact?.corporatePhone, contact?.supportPhone].filter((p): p is string => !!p && !!String(p).trim()))
  );
  const resEmail: string = contact?.reservationsEmail || contact?.email || '';
  const address = [contact?.address, contact?.city, [contact?.state, contact?.postalCode].filter(Boolean).join(' ')]
    .filter((x) => x && String(x).trim())
    .join(', ');
  const company: string = contact?.companyName || 'Terraa Hotels';

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const resp = await fetch('/api/v1/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), landingPage: location.pathname }),
      });
      const json = await resp.json();
      if (resp.ok && json.success) {
        setFeedback({ ok: true, msg: json.message || 'Thank you. You are on the Terraa letter.' });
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

  return (
    <footer className="tf">
      {displayNewsletter && (
        <div className="tf__news pad">
          <div>
            <p className="tf__k">THE TERRAA LETTER</p>
            <h2 className="tf__big">
              {(() => {
                const heading: string = newsletterCfg.heading || 'Where will you wake up next?';
                const m = heading.match(/^(Where will you)\s+(.*)$/i);
                return m ? (
                  <>
                    {m[1]}
                    <br />
                    {m[2]}
                  </>
                ) : (
                  heading
                );
              })()}
            </h2>
          </div>
          <form className="tf__form" onSubmit={handleSubscribe}>
            <label className="tf__field">
              <span className="sr-only">Email address</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Your email address"
              />
              <button type="submit" disabled={submitting}>
                {submitting ? 'SENDING…' : `${(newsletterCfg.buttonLabel || 'SUBSCRIBE').toUpperCase()} →`}
              </button>
            </label>
            <span className="tf__note" role={feedback ? 'status' : undefined} style={feedback ? { color: feedback.ok ? '#E6BE55' : '#FFB4AB' } : undefined}>
              {feedback ? feedback.msg : newsletterCfg.subtext || 'New stays, seasonal offers and mountain stories. No spam.'}
            </span>
          </form>
        </div>
      )}

      <div className="tf__cols pad">
        <div className="tf__brand">
          <img src="/logo/mark.png" alt="Terraa Hotels" width={64} height={64} />
          <p>{bootstrap?.navigation?.footerTagline || 'Mountain stays across Himachal Pradesh under one trusted name.'}</p>
        </div>

        <div className="tf__col">
          <p className="tf__h">OUR HOTELS</p>
          {hotels.slice(0, 4).map((h) => (
            <Link key={h.id} to={`/hotels/${h.slug}`}>
              {shortName(h.name)}
              {h.city ? `, ${h.city}` : ''}
            </Link>
          ))}
          <Link to="/hotels" className="is-gold">
            {hotels.length > 0 ? `All ${hotels.length} hotels →` : 'All hotels →'}
          </Link>
        </div>

        <div className="tf__col">
          <p className="tf__h">EXPLORE</p>
          <Link to="/destinations">Destinations</Link>
          <Link to="/experiences">Experiences</Link>
          <Link to="/offers">Offers</Link>
          <Link to="/blogs">Journal</Link>
          <Link to="/about">About Us</Link>
        </div>

        <div className="tf__col">
          <p className="tf__h">GUEST SUPPORT</p>
          <Link to="/manage-booking">Manage Booking</Link>
          <Link to="/faqs">FAQs</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/legal/cancellation-policy">Cancellation Policy</Link>
        </div>

        <div className="tf__col">
          <p className="tf__h">RESERVATIONS</p>
          {phones.map((p) => (
            <a key={p} href={telHref(p)} className="is-light">
              {p}
            </a>
          ))}
          {resEmail && (
            <a href={`mailto:${resEmail}`} className="is-light">
              {resEmail}
            </a>
          )}
          {address && <span className="tf__addr">{address}</span>}
          {(social.instagram || social.facebook || social.youtube) && (
            <div className="tf__social">
              {social.instagram && (
                <a href={social.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                  </svg>
                </a>
              )}
              {social.facebook && (
                <a href={social.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <path d="M15 3h-3a4 4 0 0 0-4 4v3H6v4h2v7h4v-7h3l1-4h-4V7h3z" />
                  </svg>
                </a>
              )}
              {social.youtube && (
                <a href={social.youtube} target="_blank" rel="noopener noreferrer" aria-label="YouTube">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <rect x="2" y="5" width="20" height="14" rx="3" />
                    <path d="M10 9l5 3-5 3z" />
                  </svg>
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="tf__bottom pad">
        <span>
          © {new Date().getFullYear()} {company}
          {contact?.gstNumber ? ` · GST ${contact.gstNumber}` : ''}
        </span>
        <span className="tf__legal">
          <Link to="/legal/privacy-policy">Privacy</Link>
          <Link to="/legal/terms-and-conditions">Terms</Link>
          <Link to="/legal/cookie-policy">Cookies</Link>
        </span>
      </div>
    </footer>
  );
}
