import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSiteData } from '../context/SiteDataContext';

/**
 * Hero A SiteHeader (design-reference/components/SiteHeader.dc.html)
 * - floating frosted-glass bar (max-width 1120, radius 12)
 * - over a hero it sits absolute, then fixes and turns white after 60px of scroll
 * - `solid` variant (default) is sticky and white for pages without a full-bleed hero
 * - burger opens a 360px slide-in panel from the right with a dimmed backdrop
 * - Escape closes, focus returns to the burger, body scroll locked, focus trapped
 */

const LINKS = [
  { name: 'Home', href: '/' },
  { name: 'Hotels', href: '/hotels' },
  { name: 'Destinations', href: '/destinations' },
  { name: 'Experiences', href: '/experiences' },
  { name: 'Offers', href: '/offers' },
  { name: 'Journal', href: '/blogs' },
  { name: 'About', href: '/about' },
  { name: 'Contact', href: '/contact' },
  { name: 'Manage booking', href: '/manage-booking' },
];

const QUICK = ['Hotels', 'Destinations', 'Experiences', 'Offers', 'Journal', 'Contact'];

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

export interface SiteHeaderProps {
  /** Pages without a full-bleed hero use the solid (sticky, white) variant. */
  solid?: boolean;
}

export function SiteHeader({ solid = true }: SiteHeaderProps) {
  const location = useLocation();
  const { bootstrap, openBookingDrawer } = useSiteData();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const contact = bootstrap?.contact || {};
  const social = (contact?.socialLinks || {}) as Record<string, string>;
  const phones = Array.from(
    new Set([contact?.corporatePhone, contact?.supportPhone].filter((p): p is string => !!p && !!p.trim()))
  );
  const email: string = contact?.reservationsEmail || contact?.email || '';

  useEffect(() => {
    if (solid) return;
    const onScroll = () => setScrolled(window.scrollY > 60);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [solid]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const closeMenu = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => menuBtnRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => closeBtnRef.current?.focus(), 40);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu();
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, closeMenu]);

  const isActive = (href: string) =>
    href === '/' ? location.pathname === '/' : location.pathname === href || location.pathname.startsWith(`${href}/`);

  const handleBookClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setOpen(false);
    openBookingDrawer({ sourcePage: 'HOME_DRAWER' });
  };

  const white = solid || scrolled;
  const mode = solid ? 'is-sticky' : scrolled ? 'is-fixed' : 'is-absolute';

  return (
    <>
      <header className={`th-header ${mode} ${white ? 'is-white' : ''} ${solid ? 'is-solid' : ''}`} data-testid="site-header">
        <div className="th-header__bar">
          <Link to="/" className="th-header__brand" aria-label="Terraa Hotels home">
            <img src="/logo/mark.png" alt="" className="th-header__logo" width={36} height={36} />
            <span className="th-header__word">TERRAA</span>
          </Link>

          <nav className="desk-nav th-header__quick" aria-label="Main">
            {LINKS.filter((l) => QUICK.includes(l.name)).map((l) => {
              const active = isActive(l.href);
              return (
                <Link key={l.href} to={l.href} aria-current={active ? 'page' : undefined} className={active ? 'is-active' : ''}>
                  {l.name}
                </Link>
              );
            })}
          </nav>

          <a className="th-header__cta" href="/book" onClick={handleBookClick}>
            Book now
          </a>

          <button
            ref={menuBtnRef}
            type="button"
            className="th-header__burger"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="th-site-menu"
            onClick={() => setOpen(true)}
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </div>
      </header>

      <div className={`th-menu-backdrop ${open ? 'is-open' : ''}`} onClick={closeMenu} aria-hidden="true" />
      <div
        id="th-site-menu"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Site menu"
        aria-hidden={!open}
        className={`th-menu ${open ? 'is-open' : ''}`}
        {...(!open ? { inert: '' as any } : {})}
      >
        <div className="th-menu__top">
          <span className="th-menu__label">Menu</span>
          <button ref={closeBtnRef} type="button" className="th-menu__close" aria-label="Close menu" onClick={closeMenu}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <nav aria-label="Menu" className="th-menu__links">
          {LINKS.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                to={l.href}
                onClick={() => setOpen(false)}
                className={`th-menu__link ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                {l.name}
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="#9A988F" strokeWidth="1.6">
                  <path d="M6 3l5 5-5 5" />
                </svg>
              </Link>
            );
          })}
        </nav>

        <div className="th-menu__foot">
          <a className="th-menu__book" href="/book" onClick={handleBookClick}>
            Book your stay
          </a>
          {(phones.length > 0 || email) && (
            <p className="th-menu__contact">
              {phones.map((p) => (
                <React.Fragment key={p}>
                  <a href={telHref(p)} className="is-strong">{p}</a>
                  <br />
                </React.Fragment>
              ))}
              {email && <a href={`mailto:${email}`}>{email}</a>}
            </p>
          )}
          {(social.instagram || social.facebook || social.youtube) && (
            <div className="th-menu__social">
              {social.instagram && <a href={social.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>}
              {social.facebook && <a href={social.facebook} target="_blank" rel="noopener noreferrer">Facebook</a>}
              {social.youtube && <a href={social.youtube} target="_blank" rel="noopener noreferrer">YouTube</a>}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
