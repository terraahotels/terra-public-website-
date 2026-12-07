import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { adminFetch } from './AdminApi';
import { PERMISSIONS } from '../shared/constants';
import { BookingsModule, LeadsCrmModule } from './modules/CoreOpsModules';
import {
  DestinationsModule,
  OffersExperiencesModule,
  RateManagementModule,
  RoomsInventoryModule,
} from './modules/PropertyAndInventoryModules';
import {
  BlogManagerModule,
  ContactDetailsModule,
  MediaLibraryModule,
  PagesContentModule,
  ReportsAnalyticsModule,
  SeoManagerModule,
  SettingsModule,
  UsersRolesModule,
} from './modules/CmsAndSystemModules';
import { AdminUser, hasPerm } from './v4/ui';
import { AdminDashboard } from './v4/AdminDashboard';
import { AdminRequests } from './v4/AdminRequests';
import { AdminHotels } from './v4/AdminHotels';
import { AdminReviews } from './v4/AdminReviews';
import { AdminSettings } from './v4/AdminSettings';

interface NavItem {
  key: string;
  label: string;
  perm?: string;
  badge?: boolean;
}

const NAV: Array<{ group: string; items: NavItem[] }> = [
  {
    group: 'Overview',
    items: [
      { key: '', label: 'Dashboard', perm: PERMISSIONS.DASHBOARD_VIEW },
      { key: 'requests', label: 'Booking requests', perm: PERMISSIONS.LEADS_VIEW, badge: true },
      { key: 'reports', label: 'Reports', perm: PERMISSIONS.REPORTS_VIEW },
    ],
  },
  {
    group: 'Properties',
    items: [
      { key: 'hotels', label: 'Hotels & rooms', perm: PERMISSIONS.HOTELS_VIEW },
      { key: 'destinations', label: 'Destinations', perm: PERMISSIONS.DESTINATIONS_MANAGE },
      { key: 'offers', label: 'Offers', perm: PERMISSIONS.OFFERS_MANAGE },
    ],
  },
  {
    group: 'Content',
    items: [
      { key: 'reviews', label: 'Reviews', perm: PERMISSIONS.REVIEWS_MANAGE },
      { key: 'journal', label: 'Journal', perm: PERMISSIONS.BLOGS_MANAGE },
      { key: 'pages', label: 'Pages & homepage', perm: PERMISSIONS.CMS_MANAGE },
      { key: 'media', label: 'Media library', perm: PERMISSIONS.MEDIA_MANAGE },
    ],
  },
  {
    group: 'System',
    items: [
      { key: 'settings', label: 'Settings', perm: PERMISSIONS.SETTINGS_MANAGE },
      { key: 'users', label: 'Users & roles', perm: PERMISSIONS.USERS_MANAGE },
      { key: 'seo', label: 'SEO', perm: PERMISSIONS.SEO_MANAGE },
    ],
  },
  {
    group: 'Operations',
    items: [
      { key: 'bookings', label: 'Bookings', perm: PERMISSIONS.BOOKINGS_VIEW },
      { key: 'inventory', label: 'Room inventory', perm: PERMISSIONS.ROOMS_MANAGE },
      { key: 'rates', label: 'Rates', perm: PERMISSIONS.RATES_MANAGE },
      { key: 'leads', label: 'Enquiries (all types)', perm: PERMISSIONS.LEADS_VIEW },
      { key: 'contact', label: 'Contact details', perm: PERMISSIONS.CONTACTS_MANAGE },
      { key: 'site-settings', label: 'Analytics & site keys', perm: PERMISSIONS.SETTINGS_MANAGE },
    ],
  },
];

const ALL_ITEMS = NAV.flatMap((g) => g.items);

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || 'T'
  );
}

export function AdminApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'error' } | null>(null);
  const [badge, setBadge] = useState(0);
  const [search, setSearch] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();

  const segments = location.pathname.replace(/^\/admin\/?/, '').split('/').filter(Boolean);
  const section = segments[0] || '';
  const sub = segments[1];

  useEffect(() => {
    adminFetch<{ user: AdminUser }>('/api/v1/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  // Old email links used /admin?tab=requests&id=… — forward them.
  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    if (section === '' && sp.get('tab') === 'requests') {
      const id = sp.get('id');
      navigate(`/admin/requests${id ? `?id=${encodeURIComponent(id)}` : ''}`, { replace: true });
    }
  }, [location.search, section, navigate]);

  const notify = useCallback((msg: string, tone: 'ok' | 'error' = 'ok') => {
    setToast({ msg, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), tone === 'error' ? 6000 : 3500);
  }, []);
  const legacyNotify = useCallback((msg: string) => notify(msg), [notify]);

  const canSeeRequests = hasPerm(user, PERMISSIONS.LEADS_VIEW);
  useEffect(() => {
    if (!user || !canSeeRequests) return;
    let alive = true;
    const poll = () =>
      adminFetch<{ count: number }>('/api/v1/admin/booking-requests/badge-count')
        .then((r) => alive && setBadge(r.count))
        .catch(() => undefined);
    poll();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') poll();
    }, 30_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [user, canSeeRequests, location.pathname]);

  const go = useCallback((path: string) => navigate(path), [navigate]);

  const logout = async () => {
    await adminFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
    navigate('/admin', { replace: true });
  };

  if (checkingAuth) {
    return (
      <div className="adm-auth">
        <p className="adm-auth-wait">Checking your session…</p>
      </div>
    );
  }

  if (!user) return <LoginScreen onLogin={setUser} />;

  const visibleNav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.perm || hasPerm(user, i.perm)) })).filter(
    (g) => g.items.length > 0
  );
  const current = ALL_ITEMS.find((i) => i.key === section);
  const allowed = current ? !current.perm || hasPerm(user, current.perm) : false;

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    navigate(`/admin/requests${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  };

  let content: React.ReactNode;
  if (!current) {
    content = (
      <div className="adm-card">
        <p className="adm-empty">This page doesn't exist.</p>
        <button type="button" className="adm-btn-o sm" onClick={() => go('/admin')}>
          Back to dashboard
        </button>
      </div>
    );
  } else if (!allowed) {
    content = <p className="adm-empty">Your role doesn't have access to {current.label}.</p>;
  } else {
    switch (section) {
      case '':
        content = <AdminDashboard user={user} go={go} />;
        break;
      case 'requests':
        content = <AdminRequests user={user} notify={notify} />;
        break;
      case 'reports':
        content = <ReportsAnalyticsModule />;
        break;
      case 'hotels':
        content = <AdminHotels user={user} notify={notify} />;
        break;
      case 'destinations':
        content = <DestinationsModule notify={legacyNotify} />;
        break;
      case 'offers':
        content = <OffersExperiencesModule notify={legacyNotify} />;
        break;
      case 'reviews':
        content = <AdminReviews notify={notify} />;
        break;
      case 'journal':
        content = <BlogManagerModule notify={legacyNotify} />;
        break;
      case 'pages':
        content = <PagesContentModule notify={legacyNotify} />;
        break;
      case 'media':
        content = <MediaLibraryModule notify={legacyNotify} />;
        break;
      case 'settings':
        content = <AdminSettings user={user} notify={notify} section={sub} go={go} />;
        break;
      case 'users':
        content = <UsersRolesModule notify={legacyNotify} />;
        break;
      case 'seo':
        content = <SeoManagerModule notify={legacyNotify} />;
        break;
      case 'bookings':
        content = <BookingsModule notify={legacyNotify} />;
        break;
      case 'inventory':
        content = <RoomsInventoryModule notify={legacyNotify} />;
        break;
      case 'rates':
        content = <RateManagementModule notify={legacyNotify} />;
        break;
      case 'leads':
        content = <LeadsCrmModule notify={legacyNotify} />;
        break;
      case 'contact':
        content = <ContactDetailsModule notify={legacyNotify} />;
        break;
      case 'site-settings':
        content = <SettingsModule notify={legacyNotify} />;
        break;
      default:
        content = null;
    }
  }

  const isLegacy = ['reports', 'destinations', 'offers', 'journal', 'pages', 'media', 'users', 'seo', 'bookings', 'inventory', 'rates', 'leads', 'contact', 'site-settings'].includes(section);

  return (
    <div className="adm">
      <aside className="adm-side">
        <Link to="/admin" className="adm-brand">
          <img src="/logo/mark.png" alt="" width={32} height={32} />
          <span>
            <strong>TERRAA</strong>
            <small>Admin</small>
          </span>
        </Link>
        <nav aria-label="Admin">
          {visibleNav.map((g) => (
            <div key={g.group} className="adm-nav-group">
              <span className="adm-nav-k">{g.group}</span>
              {g.items.map((i) => {
                const active = section === i.key;
                return (
                  <Link
                    key={i.key}
                    to={i.key ? `/admin/${i.key}` : '/admin'}
                    className={`adm-nav-item${active ? ' on' : ''}`}
                    aria-current={active ? 'page' : undefined}
                  >
                    <span>{i.label}</span>
                    {i.badge && badge > 0 && (
                      <span className="adm-badge" aria-label={`${badge} new`}>
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="adm-side-foot">
          <span>{user.roleName}</span>
          <button type="button" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="adm-main">
        <header className="adm-top">
          {canSeeRequests ? (
            <form className="adm-search" role="search" onSubmit={onSearch}>
              <input
                type="search"
                placeholder="Search requests by ref, guest, phone…"
                aria-label="Search booking requests"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </form>
          ) : (
            <span />
          )}
          <div className="adm-top-r">
            <a href="/" target="_blank" rel="noreferrer" className="adm-top-link">
              View website ↗
            </a>
            <span className="adm-user">
              <span className="adm-avatar" aria-hidden="true">
                {initials(user.name)}
              </span>
              <span className="adm-user-t">
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </span>
            </span>
          </div>
        </header>
        <main className={`adm-content${isLegacy ? ' legacy' : ''}`} id="admin-main">
          {isLegacy && current && <h1 className="adm-legacy-h">{current.label}</h1>}
          {content}
        </main>
      </div>

      {toast && (
        <div className={`adm-toast ${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
          {toast.msg}
          <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function LoginScreen({ onLogin }: { onLogin: (u: AdminUser) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await adminFetch<{ user: AdminUser }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      onLogin(res.user);
    } catch (err: any) {
      setError(err.message || 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-auth">
      <form className="adm-auth-card" onSubmit={submit}>
        <div className="adm-auth-brand">
          <img src="/logo/mark.png" alt="" width={40} height={40} />
          <div>
            <span className="adm-k">Staff portal</span>
            <strong>Terraa Hotels</strong>
          </div>
        </div>
        <label className="adm-fld">
          <span className="adm-k">Work email</span>
          <input className="adm-input" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="adm-fld">
          <span className="adm-k">Password</span>
          <input
            className="adm-input"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="adm-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="adm-btn wide" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <Link to="/" className="adm-auth-back">
          ← Back to website
        </Link>
      </form>
    </div>
  );
}
