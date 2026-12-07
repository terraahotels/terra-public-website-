import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminFetch } from './AdminApi';
import {
  DashboardModule,
  LeadsCrmModule,
  BookingsModule,
} from './modules/CoreOpsModules';
import {
  HotelsModule,
  RoomsInventoryModule,
  RateManagementModule,
  DestinationsModule,
  OffersExperiencesModule,
} from './modules/PropertyAndInventoryModules';
import {
  BlogManagerModule,
  PagesContentModule,
  MediaLibraryModule,
  ContactDetailsModule,
  ReviewsModule,
  ReportsAnalyticsModule,
  UsersRolesModule,
  SeoManagerModule,
  SettingsModule,
} from './modules/CmsAndSystemModules';

const SIDEBAR_MODULES = [
  { key: 'dashboard', label: '1. Dashboard' },
  { key: 'leads', label: '2. Leads & Enquiries' },
  { key: 'bookings', label: '3. Bookings' },
  { key: 'hotels', label: '4. Hotels & Properties' },
  { key: 'rooms', label: '5. Rooms & Inventory' },
  { key: 'rates', label: '6. Rate Management' },
  { key: 'destinations', label: '7. Destinations' },
  { key: 'offers', label: '8. Offers & Packages' },
  { key: 'blogs', label: '9. Blog Manager' },
  { key: 'cms', label: '10. Pages & Content' },
  { key: 'media', label: '11. Media Library' },
  { key: 'contacts', label: '12. Contact Details' },
  { key: 'reviews', label: '13. Reviews' },
  { key: 'reports', label: '14. Reports & Analytics' },
  { key: 'users', label: '15. Users & Roles' },
  { key: 'seo', label: '16. SEO Manager' },
  { key: 'settings', label: '17. Settings' },
];

export function AdminApp() {
  const [user, setUser] = useState<any>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeModule, setActiveModule] = useState('dashboard');
  const [toast, setToast] = useState<string | null>(null);

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginErr, setLoginErr] = useState<string | null>(null);

  useEffect(() => {
    adminFetch('/api/v1/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr(null);
    try {
      const res = await adminFetch('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setUser(res.user);
    } catch (err: any) {
      setLoginErr(err.message);
    }
  };

  const handleLogout = async () => {
    await adminFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  };

  if (checkingAuth) {
    return (
      <div style={{ minHeight: '100vh', background: '#172A20', color: '#F4F0E8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p className="serif" style={{ fontSize: '28px' }}>Verifying Terraa Staff Session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ minHeight: '100vh', background: '#172A20', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
        <div className="card-terraa" style={{ maxWidth: '440px', width: '100%', padding: '44px', background: '#F4F0E8' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
            <img src="/logo/mark.png" alt="Terraa Hotels" style={{ width: '44px', height: '44px' }} />
            <div>
              <p className="lbl" style={{ margin: 0 }}>STAFF PORTAL</p>
              <strong className="serif" style={{ fontSize: '24px' }}>TERRAA HOTELS CRM</strong>
            </div>
          </div>

          <form onSubmit={handleLogin} style={{ display: 'grid', gap: '14px' }}>
            <div>
              <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Work Email</label>
              <input
                type="email"
                required
                className="input-terraa"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@terraahotels.com"
              />
            </div>
            <div>
              <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Password</label>
              <input
                type="password"
                required
                className="input-terraa"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
              />
            </div>
            {loginErr && <p style={{ margin: 0, color: '#9E2A2B', fontSize: '13px', fontWeight: 600 }}>{loginErr}</p>}
            <button type="submit" className="btn-primary" style={{ marginTop: '6px' }}>
              Sign In to Admin Panel
            </button>
          </form>

          <div style={{ marginTop: '20px', fontSize: '13px' }}>
            <Link to="/">← Back to Public Website</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: '250px 1fr', background: '#F4F0E8' }} className="grid-2-mobile-1">
      {/* 17-Item Admin Sidebar */}
      <aside style={{ background: '#172A20', color: '#F4F0E8', padding: '20px 16px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '0 8px 18px', borderBottom: '1px solid rgba(244,240,232,0.12)' }}>
          <img src="/logo/mark.png" alt="Terraa" style={{ width: '36px', height: '36px' }} />
          <div>
            <div className="serif" style={{ fontSize: '19px', letterSpacing: '.05em' }}>TERRAA ADMIN</div>
            <div style={{ fontSize: '11px', color: '#D9B779' }}>{user.roleName}</div>
          </div>
        </div>

        <nav aria-label="Admin navigation" style={{ display: 'grid', gap: '3px', marginTop: '14px', flex: 1 }}>
          {SIDEBAR_MODULES.map((m) => {
            const active = activeModule === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setActiveModule(m.key)}
                style={{
                  textAlign: 'left',
                  padding: '9px 12px',
                  border: 0,
                  background: active ? '#203B2A' : 'transparent',
                  color: active ? '#D9B779' : 'rgba(244,240,232,0.85)',
                  borderLeft: active ? '3px solid #D9B779' : '3px solid transparent',
                  fontSize: '13px',
                  fontWeight: active ? 700 : 500,
                  cursor: 'pointer',
                }}
              >
                {m.label}
              </button>
            );
          })}
        </nav>

        <div style={{ borderTop: '1px solid rgba(244,240,232,0.12)', paddingTop: '14px', marginTop: '14px', fontSize: '12px' }}>
          <div style={{ marginBottom: '8px' }}>Signed in as <strong>{user.name}</strong></div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <a href="/" target="_blank" rel="noreferrer" style={{ color: '#D9B779', textDecoration: 'none' }}>View Site ↗</a>
            <button type="button" onClick={handleLogout} style={{ background: 'none', border: 0, color: '#F4F0E8', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}>
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Module Workspace */}
      <main style={{ padding: '28px 32px', overflowY: 'auto' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', paddingBottom: '14px', borderBottom: '1px solid #DAD3C4' }}>
          <h1 className="serif" style={{ margin: 0, fontSize: '36px' }}>
            {SIDEBAR_MODULES.find((s) => s.key === activeModule)?.label.replace(/^\d+\.\s*/, '')}
          </h1>
          {toast && (
            <div style={{ background: '#172A20', color: '#D9B779', padding: '8px 16px', fontSize: '13px', fontWeight: 700 }}>
              {toast}
            </div>
          )}
        </header>

        {activeModule === 'dashboard' && <DashboardModule onNavigate={setActiveModule} />}
        {activeModule === 'leads' && <LeadsCrmModule notify={notify} />}
        {activeModule === 'bookings' && <BookingsModule notify={notify} />}
        {activeModule === 'hotels' && <HotelsModule notify={notify} />}
        {activeModule === 'rooms' && <RoomsInventoryModule notify={notify} />}
        {activeModule === 'rates' && <RateManagementModule notify={notify} />}
        {activeModule === 'destinations' && <DestinationsModule notify={notify} />}
        {activeModule === 'offers' && <OffersExperiencesModule notify={notify} />}
        {activeModule === 'blogs' && <BlogManagerModule notify={notify} />}
        {activeModule === 'cms' && <PagesContentModule notify={notify} />}
        {activeModule === 'media' && <MediaLibraryModule notify={notify} />}
        {activeModule === 'contacts' && <ContactDetailsModule notify={notify} />}
        {activeModule === 'reviews' && <ReviewsModule notify={notify} />}
        {activeModule === 'reports' && <ReportsAnalyticsModule />}
        {activeModule === 'users' && <UsersRolesModule notify={notify} />}
        {activeModule === 'seo' && <SeoManagerModule notify={notify} />}
        {activeModule === 'settings' && <SettingsModule notify={notify} />}
      </main>
    </div>
  );
}
