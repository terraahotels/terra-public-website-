import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSiteData } from '../context/SiteDataContext';

/**
 * V4 SiteHeader (design-reference/components/SiteHeader.dc.html)
 * - transparent over a hero; turns solid and shrinks after 60px of scroll
 * - `solid` variant for pages without a hero (sticky, always dark)
 * - full-screen menu overlay: clip-path reveal, 7 numbered links staggered 60ms apart,
 *   hover-swapped photo panel (hidden below 980px), destinations, reservations, social
 * - Escape closes, focus returns to the MENU button, body scroll locked, focus trapped
 */

const MENU_LINKS = [
  { name: 'Hotels', href: '/hotels', kicker: 'OUR HOTELS', caption: 'Eight stays across the Himalaya', img: '/images/hotel-mountain-nest.jpg' },
  { name: 'Destinations', href: '/destinations', kicker: 'DESTINATIONS', caption: 'Manali, Tirthan, Kasol, Dharamshala, Dalhousie', img: '/images/mood-hero-manali-peaks.jpg' },
  { name: 'Experiences', href: '/experiences', kicker: 'EXPERIENCES', caption: 'River walks, bonfires and mountain mornings', img: '/images/hotel-rudraksh.jpg' },
  { name: 'Offers', href: '/offers', kicker: 'OFFERS', caption: 'Book direct for more', img: '/images/hotel-royal-nest.jpg' },
  { name: 'Journal', href: '/blogs', kicker: 'TRAVEL JOURNAL', caption: 'Stories from the hills', img: '/images/himalayan-mist.jpg' },
  { name: 'About', href: '/about', kicker: 'ABOUT TERRAA', caption: 'One trusted stay, many mountains', img: '/images/hotel-mangalam.jpg' },
  { name: 'Contact', href: '/contact', kicker: 'CONTACT', caption: 'We are here to help', img: '/images/hotel-jade-mountain.jpg' },
];

const MENU_DESTINATIONS = [
  { name: 'Manali', slug: 'manali' },
  { name: 'Tirthan Valley', slug: 'tirthan-valley' },
  { name: 'Kasol', slug: 'kasol' },
  { name: 'Dharamshala', slug: 'dharamshala' },
  { name: 'Dalhousie', slug: 'dalhousie' },
];

export interface SiteHeaderProps {
  /** Pages without a full-bleed hero use the solid (sticky, dark) variant. */
  solid?: boolean;
}

export function SiteHeader({ solid = true }: SiteHeaderProps) {
  const location = useLocation();
  const { bootstrap, openBookingDrawer } = useSiteData();
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const contact = bootstrap?.contact || {};
  const social = (contact?.socialLinks || {}) as Record<string, string>;
  const reservationsPhone: string = contact?.supportPhone || contact?.corporatePhone || '';
  const reservationsEmail: string = contact?.reservationsEmail || contact?.email || '';

  // Passive scroll listener
  useEffect(() => {
    if (solid) return;
    const onScroll = () => setScrolled(window.scrollY > 60);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [solid]);

  // Close the menu on route change
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const closeMenu = useCallback(() => {
    setOpen(false);
    // Return focus to the trigger
    window.setTimeout(() => menuBtnRef.current?.focus(), 0);
  }, []);

  // Body scroll lock, Escape, focus trap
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
      if (e.key === 'Tab' && overlayRef.current) {
        const focusables = Array.from(
          overlayRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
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
    location.pathname === href || (href !== '/' && location.pathname.startsWith(`${href}/`));

  const handleBookClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setOpen(false);
    openBookingDrawer({ sourcePage: 'HOME_DRAWER' });
  };

  const isSolidLook = solid || scrolled;
  const compact = !solid && scrolled;
  const current = MENU_LINKS[hovered] || MENU_LINKS[0];

  return (
    <>
      <header
        className={`th-header ${isSolidLook ? 'is-solid' : 'is-transparent'} ${solid ? 'is-sticky' : scrolled ? 'is-fixed' : 'is-absolute'}`}
        data-testid="site-header"
      >
        <div className={`th-header__inner pad ${compact ? 'is-compact' : ''}`}>
          <Link to="/" className="th-header__brand" aria-label="Terraa Hotels home">
            <img src="/logo/mark.png" alt="Terraa Hotels" className="th-header__logo" width={48} height={48} />
            <span className="th-header__word">TERRAA HOTELS</span>
          </Link>

          <nav className="desk-nav th-header__quick" aria-label="Main">
            {MENU_LINKS.slice(0, 4).map((l) => {
              const active = isActive(l.href);
              return (
                <Link key={l.href} to={l.href} aria-current={active ? 'page' : undefined} className={active ? 'is-active' : ''}>
                  {l.name.toUpperCase()}
                </Link>
              );
            })}
          </nav>

          <a className="desk-nav th-header__cta" href="/book" onClick={handleBookClick}>
            BOOK YOUR STAY
          </a>

          <button
            ref={menuBtnRef}
            type="button"
            className="th-header__menu-btn"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="th-site-menu"
            onClick={() => setOpen(true)}
          >
            MENU
            <span aria-hidden="true" className="th-burger">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      </header>

      <div
        id="th-site-menu"
        ref={overlayRef}
        role="dialog"
        aria-modal="true"
        aria-label="Site menu"
        aria-hidden={!open}
        className={`th-menu ${open ? 'is-open' : ''}`}
        // inert keeps hidden links out of the tab order while closed
        {...(!open ? { inert: '' as any } : {})}
      >
        <div className="th-menu__top pad">
          <Link to="/" className="th-header__brand" onClick={() => setOpen(false)}>
            <img src="/logo/mark.png" alt="Terraa Hotels" width={46} height={46} />
            <span className="th-header__word">TERRAA HOTELS</span>
          </Link>
          <Link to="/manage-booking" className="desk-nav th-menu__small" onClick={() => setOpen(false)}>
            MANAGE BOOKING
          </Link>
          <button ref={closeBtnRef} type="button" className="th-header__menu-btn" aria-label="Close menu" onClick={closeMenu}>
            CLOSE
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#E6BE55" strokeWidth="1.3" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>

        <div className="th-menu__body">
          <div className="th-menu__col pad">
            <nav aria-label="Menu" className="th-menu__links">
              {MENU_LINKS.map((l, i) => {
                const on = i === hovered;
                return (
                  <Link
                    key={l.href}
                    to={l.href}
                    onClick={() => setOpen(false)}
                    onMouseEnter={() => setHovered(i)}
                    onFocus={() => setHovered(i)}
                    className={`th-menu__link ${on ? 'is-on' : ''}`}
                    style={{ transitionDelay: open ? `${(0.15 + i * 0.06).toFixed(2)}s` : '0s' }}
                    aria-current={isActive(l.href) ? 'page' : undefined}
                  >
                    <span className="th-menu__num">{`0${i + 1}`}</span>
                    <span className="th-menu__name">{l.name}</span>
                    {on && <span className="th-menu__rule" aria-hidden="true" />}
                  </Link>
                );
              })}
            </nav>

            <div className="th-menu__foot">
              <div>
                <p className="th-menu__k">DESTINATIONS</p>
                <div className="th-menu__dests">
                  {MENU_DESTINATIONS.map((d) => (
                    <Link key={d.slug} to={`/destinations/${d.slug}`} onClick={() => setOpen(false)}>
                      {d.name}
                    </Link>
                  ))}
                </div>
              </div>
              {(reservationsPhone || reservationsEmail) && (
                <div>
                  <p className="th-menu__k">RESERVATIONS</p>
                  <p className="th-menu__contact">
                    {reservationsPhone && <a href={`tel:${reservationsPhone.replace(/[^\d+]/g, '')}`}>{reservationsPhone}</a>}
                    {reservationsPhone && reservationsEmail && <br />}
                    {reservationsEmail && <a href={`mailto:${reservationsEmail}`}>{reservationsEmail}</a>}
                  </p>
                </div>
              )}
              {(social.instagram || social.facebook || social.youtube) && (
                <div>
                  <p className="th-menu__k">FOLLOW</p>
                  <div className="th-menu__social">
                    {social.instagram && <a href={social.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>}
                    {social.facebook && <a href={social.facebook} target="_blank" rel="noopener noreferrer">Facebook</a>}
                    {social.youtube && <a href={social.youtube} target="_blank" rel="noopener noreferrer">YouTube</a>}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="th-menu__photo" aria-hidden="true">
            {MENU_LINKS.map((l, i) => (
              <img
                key={l.href}
                src={l.img}
                alt=""
                loading="lazy"
                className={i === hovered ? 'is-on' : ''}
              />
            ))}
            <div className="th-menu__shade" />
            <div className="th-menu__cap">
              <p className="th-menu__k">{current.kicker}</p>
              <p className="th-menu__capline">{current.caption}</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
