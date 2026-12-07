import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSiteData } from '../context/SiteDataContext';

const DEFAULT_V4_LINKS = [
  { name: 'Hotels', href: '/hotels' },
  { name: 'Destinations', href: '/destinations' },
  { name: 'Experiences', href: '/experiences' },
  { name: 'Offers', href: '/offers' },
  { name: 'About', href: '/about' },
  { name: 'Contact', href: '/contact' },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { bootstrap, openBookingDrawer } = useSiteData();

  const rawLinks: Array<{ name: string; href: string }> =
    Array.isArray(bootstrap?.navigation?.headerLinks) && bootstrap.navigation.headerLinks.length > 0
      ? bootstrap.navigation.headerLinks
      : DEFAULT_V4_LINKS;

  // Keep header clean & uncluttered (max 6 links, never Manage Booking)
  const links = rawLinks
    .filter((l) => l.href !== '/manage-booking')
    .slice(0, 6);

  const ctaLabel = bootstrap?.navigation?.ctaLabel || 'Book Your Stay';

  const isActive = (href: string) =>
    location.pathname === href || (href !== '/' && location.pathname.startsWith(`${href}/`));

  const handleBookClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setOpen(false);
    openBookingDrawer({ sourcePage: 'HOME_DRAWER' });
  };

  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 40,
        background: '#0E1A22',
        borderBottom: '1px solid rgba(244, 240, 232, 0.1)',
        fontFamily: 'Manrope, system-ui, sans-serif',
        color: '#F4F0E8',
        width: '100%',
      }}
    >
      <div
        className="pad"
        style={{
          maxWidth: '1360px',
          margin: '0 auto',
          padding: '12px 40px',
          display: 'flex',
          alignItems: 'center',
          gap: '28px',
        }}
      >
        <Link
          to="/"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            marginRight: 'auto',
            textDecoration: 'none',
          }}
        >
          <img
            src="/logo/mark.png"
            alt="Terraa Hotels"
            style={{ width: '44px', height: '44px', objectFit: 'contain' }}
          />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span
              style={{
                fontFamily: "'Cormorant Garamond', Georgia, serif",
                fontWeight: 500,
                fontSize: '22px',
                letterSpacing: '0.1em',
                color: '#F4F0E8',
                lineHeight: 1.05,
              }}
            >
              TERRAA HOTELS
            </span>
            <span
              style={{
                fontSize: '9px',
                letterSpacing: '0.24em',
                color: '#E6BE55',
                textTransform: 'uppercase',
                fontWeight: 700,
                marginTop: '2px',
              }}
            >
              Himachal Pradesh
            </span>
          </div>
        </Link>

        <nav
          className="desk-nav"
          aria-label="Main"
          style={{ display: 'flex', gap: '26px', fontSize: '13px', fontWeight: 500, letterSpacing: '0.03em' }}
        >
          {links.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                to={l.href}
                aria-current={active ? 'page' : undefined}
                style={{
                  color: active ? '#E6BE55' : '#F4F0E8',
                  textDecoration: 'none',
                  padding: '6px 0',
                  borderBottom: active ? '1px solid #E6BE55' : '1px solid transparent',
                }}
              >
                {l.name}
              </Link>
            );
          })}
        </nav>

        <a
          className="desk-nav btn-crimson"
          href="/book"
          onClick={handleBookClick}
          style={{
            padding: '12px 20px',
            fontSize: '11px',
            letterSpacing: '0.14em',
          }}
        >
          {ctaLabel}
        </a>

        <button
          className="menu-btn"
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          style={{
            width: '44px',
            height: '44px',
            display: 'none',
            border: '1px solid rgba(244,240,232,0.32)',
            background: 'none',
            color: '#F4F0E8',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} />
          </svg>
        </button>
      </div>

      {open && (
        <nav
          aria-label="Mobile"
          style={{
            background: '#14232E',
            borderTop: '1px solid rgba(244,240,232,0.12)',
            padding: '8px 24px 24px',
            display: 'flex',
            flexDirection: 'column',
            fontSize: '16px',
          }}
        >
          {links.map((l) => (
            <Link
              key={l.href}
              to={l.href}
              onClick={() => setOpen(false)}
              style={{
                color: isActive(l.href) ? '#E6BE55' : '#F4F0E8',
                textDecoration: 'none',
                padding: '13px 0',
                borderBottom: '1px solid rgba(244,240,232,0.08)',
              }}
            >
              {l.name}
            </Link>
          ))}
          <Link
            to="/blogs"
            onClick={() => setOpen(false)}
            style={{
              color: '#F4F0E8',
              textDecoration: 'none',
              padding: '13px 0',
              borderBottom: '1px solid rgba(244,240,232,0.08)',
            }}
          >
            Travel Journal
          </Link>
          <a
            href="/book"
            onClick={handleBookClick}
            className="btn-crimson"
            style={{
              marginTop: '16px',
              width: '100%',
              padding: '15px',
            }}
          >
            {ctaLabel}
          </a>
        </nav>
      )}
    </header>
  );
}
