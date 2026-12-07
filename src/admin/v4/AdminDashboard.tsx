import React from 'react';
import {
  AdminUser,
  Card,
  Empty,
  PageHead,
  StatusPill,
  fmtDate,
  timeAgo,
  useAdminQuery,
} from './ui';

interface DashboardData {
  kpis: {
    newToday: number;
    awaitingReply: number;
    confirmed7d: number;
    confirmedTotal: number;
    requests7d: number;
    requestsPrev7d: number;
    whatsappOpenedPct: number | null;
    lastSmtpTest: { at: string; ok: boolean; error: string | null } | null;
    emailHealth: { sent7d: number; failedLeads: number; queued: number; smtpEnabled: boolean; smtpConfigured: boolean };
  };
  recentRequests: any[];
  hotelsBreakdown: Array<{ id: string; name: string; slug: string; city: string; status: string; requests30d: number }>;
  counts: { publishedHotelsCount: number; publishedVideosCount: number; pendingWrittenReviewsCount: number };
  notifications: {
    guestEmailEnabled: boolean;
    teamEmailEnabled: boolean;
    whatsappRedirectEnabled: boolean;
    teamRecipientCount: number;
    whatsappNumber: string;
    smtpHost: string;
  };
  reviewsToApprove: Array<{ id: string; kind: 'WRITTEN' | 'VIDEO'; label: string; guestName: string }>;
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function AdminDashboard({ user, go }: { user: AdminUser; go: (path: string) => void }) {
  const { data, error, loading } = useAdminQuery<DashboardData>('/api/v1/admin/dashboard-v4');

  if (loading && !data) return <p className="adm-loading">Loading dashboard…</p>;
  if (error || !data) return <Empty>{error || 'Dashboard is unavailable.'}</Empty>;

  const { kpis, notifications: n } = data;
  const delta = kpis.requests7d - kpis.requestsPrev7d;
  const firstName = (user.name || '').split(' ')[0];
  const smtpOk = kpis.emailHealth.smtpEnabled && kpis.emailHealth.smtpConfigured;
  const maxHotel = Math.max(1, ...data.hotelsBreakdown.map((h) => h.requests30d));

  return (
    <div className="adm-stack">
      <PageHead
        title={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        sub={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        actions={
          <button type="button" className="adm-btn" onClick={() => go('/admin/requests')}>
            Open booking requests
          </button>
        }
      />

      {!smtpOk && (
        <div className="adm-banner warn" role="status">
          Email notifications are {kpis.emailHealth.smtpEnabled ? 'enabled but SMTP is not fully configured' : 'switched off'}.
          Booking requests are still saved and the WhatsApp hand-off still works.{' '}
          <button type="button" className="adm-link" onClick={() => go('/admin/settings/smtp')}>
            Configure SMTP →
          </button>
        </div>
      )}
      {kpis.emailHealth.failedLeads > 0 && (
        <div className="adm-banner error" role="status">
          {kpis.emailHealth.failedLeads} request{kpis.emailHealth.failedLeads === 1 ? ' has' : 's have'} a failed email.{' '}
          <button type="button" className="adm-link" onClick={() => go('/admin/requests?emailIssue=true')}>
            Review and resend →
          </button>
        </div>
      )}

      <div className="adm-kpis">
        <div className="adm-kpi">
          <span className="adm-k">New today</span>
          <strong>{kpis.newToday}</strong>
          <small>{kpis.awaitingReply} awaiting a reply</small>
        </div>
        <div className="adm-kpi">
          <span className="adm-k">Last 7 days</span>
          <strong>{kpis.requests7d}</strong>
          <small className={delta > 0 ? 'up' : delta < 0 ? 'down' : ''}>
            {delta === 0 ? 'Same as the week before' : `${delta > 0 ? '+' : ''}${delta} vs previous 7 days`}
          </small>
        </div>
        <div className="adm-kpi">
          <span className="adm-k">Confirmed by team (7 days)</span>
          <strong>{kpis.confirmed7d}</strong>
          <small>{kpis.confirmedTotal} confirmed in total</small>
        </div>
        <div className="adm-kpi">
          <span className="adm-k">WhatsApp opened</span>
          <strong>{kpis.whatsappOpenedPct === null ? '—' : `${kpis.whatsappOpenedPct}%`}</strong>
          <small>{kpis.whatsappOpenedPct === null ? 'No requests this week yet' : 'of requests in the last 7 days'}</small>
        </div>
      </div>

      <div className="adm-grid-main">
        <Card
          title="Recent booking requests"
          action={
            <button type="button" className="adm-link" onClick={() => go('/admin/requests')}>
              View all →
            </button>
          }
        >
          {data.recentRequests.length === 0 ? (
            <Empty>No booking requests yet. New requests from the website will appear here.</Empty>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Guest</th>
                    <th>Hotel</th>
                    <th>Dates</th>
                    <th>Status</th>
                    <th>Received</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentRequests.map((r) => (
                    <tr key={r.id} className="adm-row-link" onClick={() => go(`/admin/requests?id=${r.id}`)}>
                      <td className="mono">{r.requestNumber || r.leadNumber}</td>
                      <td>
                        <strong>{r.guestName}</strong>
                      </td>
                      <td>{r.hotel?.name || 'Any Terraa hotel'}</td>
                      <td>
                        {r.checkIn ? `${fmtDate(r.checkIn)} – ${fmtDate(r.checkOut)}` : <span className="muted">No dates</span>}
                      </td>
                      <td>
                        <StatusPill status={r.status} />
                      </td>
                      <td className="muted">{timeAgo(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="adm-stack">
          <Card title="Notifications">
            <ul className="adm-checklist">
              <li className={n.guestEmailEnabled && smtpOk ? 'ok' : 'off'}>
                Guest confirmation email {n.guestEmailEnabled ? (smtpOk ? 'on' : 'on (SMTP not ready)') : 'off'}
              </li>
              <li className={n.teamEmailEnabled && smtpOk && n.teamRecipientCount > 0 ? 'ok' : 'off'}>
                Team alert email to {n.teamRecipientCount} recipient{n.teamRecipientCount === 1 ? '' : 's'}
              </li>
              <li className={n.whatsappRedirectEnabled && n.whatsappNumber ? 'ok' : 'off'}>
                WhatsApp hand-off {n.whatsappNumber ? `to +${n.whatsappNumber}` : '— no number set'}
              </li>
            </ul>
            <div className="adm-meta-row">
              <span>
                Emails sent (7d): <strong>{kpis.emailHealth.sent7d}</strong>
              </span>
              <span>
                Queued: <strong>{kpis.emailHealth.queued}</strong>
              </span>
            </div>
            <p className="adm-hint">
              {kpis.lastSmtpTest
                ? `Last SMTP test ${timeAgo(kpis.lastSmtpTest.at)}: ${kpis.lastSmtpTest.ok ? 'delivered' : `failed${kpis.lastSmtpTest.error ? ` (${kpis.lastSmtpTest.error})` : ''}`}`
                : 'No SMTP test has been sent yet.'}
            </p>
            {user.roleName === 'Super Admin' && (
              <button type="button" className="adm-btn-o sm" onClick={() => go('/admin/settings/smtp')}>
                Email settings
              </button>
            )}
          </Card>

          <Card
            title="Reviews to approve"
            action={
              <button type="button" className="adm-link" onClick={() => go('/admin/reviews')}>
                Open →
              </button>
            }
          >
            {data.reviewsToApprove.length === 0 ? (
              <Empty>Nothing waiting for approval.</Empty>
            ) : (
              <ul className="adm-list">
                {data.reviewsToApprove.map((r) => (
                  <li key={`${r.kind}-${r.id}`}>
                    <span className="adm-tag">{r.kind === 'VIDEO' ? 'Video' : 'Written'}</span>
                    <span>
                      <strong>{r.guestName}</strong> · {r.label}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Card
        title="Requests by hotel (30 days)"
        action={
          <button type="button" className="adm-link" onClick={() => go('/admin/hotels')}>
            Manage hotels →
          </button>
        }
      >
        {data.hotelsBreakdown.length === 0 ? (
          <Empty>No published hotels yet.</Empty>
        ) : (
          <ul className="adm-bars">
            {data.hotelsBreakdown.map((h) => (
              <li key={h.id}>
                <span className="adm-bar-label">
                  {h.name}
                  <small>{h.city}</small>
                </span>
                <span className="adm-bar-track" aria-hidden="true">
                  <span style={{ width: `${(h.requests30d / maxHotel) * 100}%` }} />
                </span>
                <span className="adm-bar-val">{h.requests30d}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="adm-hint">
          {data.counts.publishedHotelsCount} published hotels · {data.counts.publishedVideosCount} published video reviews ·{' '}
          {data.counts.pendingWrittenReviewsCount} written reviews pending
        </p>
      </Card>
    </div>
  );
}
