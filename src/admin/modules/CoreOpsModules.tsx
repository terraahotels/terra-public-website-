import React, { useEffect, useState } from 'react';
import { adminFetch, formatAdminCurrency } from '../AdminApi';
import { LEAD_SOURCES, LEAD_STATUSES, BOOKING_STATUSES, PAYMENT_STATUSES } from '../../shared/constants/index';

// ============================================================================
// 1. DASHBOARD MODULE (100% LIVE DATABASE METRICS & CHARTS)
// ============================================================================
export function DashboardModule({ onNavigate }: { onNavigate: (mod: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    adminFetch('/api/v1/admin/dashboard')
      .then((res) => setData(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading || !data) {
    return <div className="card-terraa" style={{ padding: '36px' }}>Loading live hospitality metrics...</div>;
  }

  const m = data.metrics;
  const trends: any[] = data.dailyTrends || [];
  const maxLeadOrBk = Math.max(1, ...trends.map((t) => Math.max(t.leads, t.bookings)));

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '16px' }}>
        {[
          { label: 'TOTAL BOOKINGS', val: m.totalBookings, action: 'bookings' },
          { label: 'CONFIRMED BOOKINGS', val: m.confirmedBookings, action: 'bookings' },
          { label: 'CONFIRMED REVENUE', val: formatAdminCurrency(m.confirmedRevenue), action: 'reports' },
          { label: 'PENDING PAYMENTS', val: formatAdminCurrency(m.pendingPayments), action: 'bookings' },
          { label: 'NEW LEADS', val: m.newLeads, action: 'leads' },
          { label: 'TOTAL ENQUIRIES', val: m.websiteEnquiries, action: 'leads' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigate(card.action)}
            className="card-terraa"
            style={{
              padding: '22px',
              textAlign: 'left',
              cursor: 'pointer',
              borderLeft: '3px solid #D9B779',
            }}
          >
            <p className="lbl" style={{ marginBottom: '8px' }}>{card.label}</p>
            <strong className="serif" style={{ fontSize: '34px', color: '#172A20' }}>{card.val}</strong>
          </button>
        ))}
      </div>

      {/* Charts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px' }}>
        <div className="card-terraa" style={{ padding: '24px' }}>
          <p className="lbl">LAST 7 DAYS</p>
          <h3 className="serif" style={{ margin: '0 0 18px', fontSize: '26px' }}>Leads &amp; Bookings Trend</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '10px', alignItems: 'end', height: '150px', paddingTop: '16px' }}>
            {trends.map((d) => (
              <div key={d.date} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                <div style={{ display: 'flex', gap: '4px', alignItems: 'flex-end', height: '110px' }}>
                  <div
                    title={`${d.leads} leads`}
                    style={{
                      width: '12px',
                      height: `${Math.max(6, (d.leads / maxLeadOrBk) * 100)}px`,
                      background: '#D9B779',
                    }}
                  />
                  <div
                    title={`${d.bookings} bookings`}
                    style={{
                      width: '12px',
                      height: `${Math.max(6, (d.bookings / maxLeadOrBk) * 100)}px`,
                      background: '#203B2A',
                    }}
                  />
                </div>
                <span style={{ fontSize: '11px', color: '#6B6B63', marginTop: '6px' }}>{d.date.slice(5)}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '18px', marginTop: '12px', fontSize: '12px', color: '#4A4B44' }}>
            <span><strong style={{ color: '#D9B779' }}>■</strong> Enquiries</span>
            <span><strong style={{ color: '#203B2A' }}>■</strong> Reservations</span>
          </div>
        </div>

        <div className="card-terraa" style={{ padding: '24px' }}>
          <p className="lbl">ATTRIBUTION</p>
          <h3 className="serif" style={{ margin: '0 0 18px', fontSize: '26px' }}>Leads by Source</h3>
          <div style={{ display: 'grid', gap: '10px' }}>
            {(data.leadsBySource || []).map((row: any) => (
              <div key={row.source} style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px' }}>
                <span style={{ width: '130px', fontWeight: 600 }}>{row.source}</span>
                <div style={{ flex: 1, height: '10px', background: '#F4F0E8' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.min(100, (row.count / Math.max(1, m.websiteEnquiries)) * 100)}%`,
                      background: '#203B2A',
                    }}
                  />
                </div>
                <strong>{row.count}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Property Performance */}
      <div className="card-terraa" style={{ padding: '24px', overflowX: 'auto' }}>
        <p className="lbl">PORTFOLIO OVERVIEW</p>
        <h3 className="serif" style={{ margin: '0 0 16px', fontSize: '26px' }}>Property Performance</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #DAD3C4', textAlign: 'left' }}>
              <th style={{ padding: '10px 8px' }}>Property</th>
              <th style={{ padding: '10px 8px' }}>City</th>
              <th style={{ padding: '10px 8px' }}>Status</th>
              <th style={{ padding: '10px 8px' }}>Confirmed Bookings</th>
              <th style={{ padding: '10px 8px' }}>Confirmed Revenue</th>
            </tr>
          </thead>
          <tbody>
            {(data.propertyPerformance || []).map((p: any) => (
              <tr key={p.hotelId} style={{ borderBottom: '1px solid #E6E0D4' }}>
                <td style={{ padding: '10px 8px', fontWeight: 600 }}>{p.hotelName}</td>
                <td style={{ padding: '10px 8px' }}>{p.city}</td>
                <td style={{ padding: '10px 8px' }}>{p.status}</td>
                <td style={{ padding: '10px 8px' }}>{p.confirmedBookings}</td>
                <td style={{ padding: '10px 8px', fontWeight: 700 }}>{formatAdminCurrency(p.confirmedRevenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Recent Activity */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
        <div className="card-terraa" style={{ padding: '22px' }}>
          <h4 className="serif" style={{ margin: '0 0 14px', fontSize: '24px' }}>Recent Leads</h4>
          <div style={{ display: 'grid', gap: '10px', fontSize: '13px' }}>
            {(data.recentActivity?.leads || []).map((l: any) => (
              <div key={l.id} style={{ paddingBottom: '8px', borderBottom: '1px solid #E6E0D4' }}>
                <strong>{l.guestName}</strong> ({l.leadNumber}) — <span style={{ color: '#7F6432' }}>{l.status}</span>
                <div style={{ fontSize: '12px', color: '#6B6B63' }}>{l.source} · {l.email}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="card-terraa" style={{ padding: '22px' }}>
          <h4 className="serif" style={{ margin: '0 0 14px', fontSize: '24px' }}>Recent Bookings</h4>
          <div style={{ display: 'grid', gap: '10px', fontSize: '13px' }}>
            {(data.recentActivity?.bookings || []).map((b: any) => (
              <div key={b.id} style={{ paddingBottom: '8px', borderBottom: '1px solid #E6E0D4' }}>
                <strong>{b.bookingReference}</strong> — {b.guestName}
                <div style={{ fontSize: '12px', color: '#6B6B63' }}>
                  {b.hotel?.name} · {formatAdminCurrency(b.totalAmount)} ({b.bookingStatus})
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card-terraa" style={{ padding: '22px' }}>
          <h4 className="serif" style={{ margin: '0 0 14px', fontSize: '24px' }}>Recent Audit Log</h4>
          <div style={{ display: 'grid', gap: '10px', fontSize: '12px' }}>
            {(data.recentActivity?.contentAndAudit || []).map((a: any) => (
              <div key={a.id} style={{ paddingBottom: '8px', borderBottom: '1px solid #E6E0D4' }}>
                <strong>{a.action}</strong> on {a.entity}
                <div style={{ color: '#6B6B63' }}>
                  {a.user?.name || 'System'} · {new Date(a.createdAt).toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. LEADS & ENQUIRIES CRM MODULE (SECTION 11)
// ============================================================================
export function LeadsCrmModule({ notify }: { notify: (msg: string) => void }) {
  const [leads, setLeads] = useState<any[]>([]);
  const [assignableUsers, setAssignableUsers] = useState<any[]>([]);
  const [hotels, setHotels] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [selectedLead, setSelectedLead] = useState<any>(null);
  const [showManualModal, setShowManualModal] = useState(false);

  // Activity form
  const [activityType, setActivityType] = useState<'NOTE' | 'CALL' | 'EMAIL' | 'FOLLOW_UP_SCHEDULED'>('NOTE');
  const [activityDesc, setActivityDesc] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');

  // Manual lead form
  const [manualForm, setManualForm] = useState({
    guestName: '',
    email: '',
    phone: '',
    hotelId: '',
    enquiryType: 'ROOM_BOOKING',
    message: '',
  });

  const loadLeads = () => {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (statusFilter) qs.set('status', statusFilter);
    if (sourceFilter) qs.set('source', sourceFilter);
    adminFetch(`/api/v1/admin/leads?${qs.toString()}`)
      .then((res) => setLeads(res.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadLeads();
  }, [q, statusFilter, sourceFilter]);

  useEffect(() => {
    adminFetch('/api/v1/users/assignable').then((r) => setAssignableUsers(r.data || [])).catch(() => {});
    adminFetch('/api/v1/hotels?limit=50').then((r) => setHotels(r.data || [])).catch(() => {});
  }, []);

  const openLeadDetail = async (id: string) => {
    const res = await adminFetch(`/api/v1/admin/leads/${id}`);
    setSelectedLead(res.data);
  };

  const updateLeadField = async (patch: Record<string, any>) => {
    if (!selectedLead) return;
    const res = await adminFetch(`/api/v1/admin/leads/${selectedLead.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setSelectedLead(res.data);
    loadLeads();
    notify('Lead updated.');
  };

  const addLeadActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !activityDesc.trim()) return;
    await adminFetch(`/api/v1/admin/leads/${selectedLead.id}/activities`, {
      method: 'POST',
      body: JSON.stringify({
        activityType,
        description: activityDesc,
        scheduledAt: scheduledAt || null,
      }),
    });
    setActivityDesc('');
    setScheduledAt('');
    await openLeadDetail(selectedLead.id);
    loadLeads();
    notify('Activity logged.');
  };

  const createManualLead = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminFetch('/api/v1/admin/leads', {
      method: 'POST',
      body: JSON.stringify({ ...manualForm, source: 'MANUAL' }),
    });
    setShowManualModal(false);
    setManualForm({ guestName: '', email: '', phone: '', hotelId: '', enquiryType: 'ROOM_BOOKING', message: '' });
    loadLeads();
    notify('Manual lead created.');
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      {/* Filters & Actions */}
      <div className="card-terraa" style={{ padding: '20px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', flex: 1 }}>
          <input
            className="input-terraa"
            style={{ maxWidth: '240px' }}
            placeholder="Search name, ref, email, phone..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select className="input-terraa" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            {LEAD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select className="input-terraa" style={{ width: 'auto' }} value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
            <option value="">All Sources</option>
            {LEAD_SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button type="button" onClick={() => setShowManualModal(true)} className="btn-primary" style={{ padding: '10px 16px', fontSize: '12px' }}>
            + Add Manual Lead
          </button>
          <a href="/api/v1/admin/leads/export.csv" className="btn-outline" style={{ padding: '10px 16px', fontSize: '12px' }}>
            Export CSV
          </a>
        </div>
      </div>

      {showManualModal && (
        <form onSubmit={createManualLead} className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '12px' }}>
          <h3 className="serif" style={{ margin: 0, fontSize: '26px' }}>Create Manual CRM Lead</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
            <input required className="input-terraa" placeholder="Guest Name *" value={manualForm.guestName} onChange={(e) => setManualForm({ ...manualForm, guestName: e.target.value })} />
            <input required type="email" className="input-terraa" placeholder="Email *" value={manualForm.email} onChange={(e) => setManualForm({ ...manualForm, email: e.target.value })} />
            <input required className="input-terraa" placeholder="Phone *" value={manualForm.phone} onChange={(e) => setManualForm({ ...manualForm, phone: e.target.value })} />
            <select className="input-terraa" value={manualForm.hotelId} onChange={(e) => setManualForm({ ...manualForm, hotelId: e.target.value })}>
              <option value="">Any Property</option>
              {hotels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </div>
          <textarea rows={2} className="input-terraa" placeholder="Notes / Requirements" value={manualForm.message} onChange={(e) => setManualForm({ ...manualForm, message: e.target.value })} />
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="submit" className="btn-primary">Save Lead</button>
            <button type="button" onClick={() => setShowManualModal(false)} className="btn-outline">Cancel</button>
          </div>
        </form>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: selectedLead ? '1.1fr 0.9fr' : '1fr', gap: '20px', alignItems: 'start' }} className="grid-2-mobile-1">
        {/* Leads Table */}
        <div className="card-terraa" style={{ padding: '20px', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #DAD3C4', textAlign: 'left' }}>
                <th style={{ padding: '10px 8px' }}>Lead Ref</th>
                <th style={{ padding: '10px 8px' }}>Guest</th>
                <th style={{ padding: '10px 8px' }}>Property / Type</th>
                <th style={{ padding: '10px 8px' }}>Source</th>
                <th style={{ padding: '10px 8px' }}>Status</th>
                <th style={{ padding: '10px 8px' }}>Assigned</th>
                <th style={{ padding: '10px 8px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} style={{ borderBottom: '1px solid #E6E0D4', background: selectedLead?.id === l.id ? '#F4F0E8' : 'transparent' }}>
                  <td style={{ padding: '10px 8px', fontWeight: 700 }}>{l.leadNumber}</td>
                  <td style={{ padding: '10px 8px' }}>
                    <strong>{l.guestName}</strong>
                    <div style={{ fontSize: '11px', color: '#6B6B63' }}>{l.phone} · {l.email}</div>
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    {l.hotel?.name || l.destination || 'General'}
                    <div style={{ fontSize: '11px', color: '#6B6B63' }}>{l.enquiryType}</div>
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    {l.source}
                    {l.utmSource && <div style={{ fontSize: '11px', color: '#7F6432' }}>UTM: {l.utmSource}</div>}
                  </td>
                  <td style={{ padding: '10px 8px', fontWeight: 700, color: '#203B2A' }}>{l.status}</td>
                  <td style={{ padding: '10px 8px' }}>{l.assignee?.name || 'Unassigned'}</td>
                  <td style={{ padding: '10px 8px' }}>
                    <button type="button" onClick={() => openLeadDetail(l.id)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '11px' }}>
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Individual Lead Detail Workspace */}
        {selectedLead && (
          <div className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
              <div>
                <p className="lbl" style={{ marginBottom: '4px' }}>{selectedLead.leadNumber}</p>
                <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>{selectedLead.guestName}</h3>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#4A4B44' }}>
                  {selectedLead.email} · {selectedLead.phone}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedLead(null)} style={{ border: '1px solid #DAD3C4', background: '#FFF', cursor: 'pointer', padding: '4px 10px' }}>
                Close
              </button>
            </div>

            {selectedLead.message && (
              <div style={{ background: '#F4F0E8', padding: '12px 14px', fontSize: '13px', lineHeight: 1.55 }}>
                <strong>Guest Message:</strong> {selectedLead.message}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Pipeline Status</label>
                <select
                  className="input-terraa"
                  value={selectedLead.status}
                  onChange={(e) => updateLeadField({ status: e.target.value })}
                >
                  {LEAD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Assigned Executive</label>
                <select
                  className="input-terraa"
                  value={selectedLead.assignedTo || ''}
                  onChange={(e) => updateLeadField({ assignedTo: e.target.value || null })}
                >
                  <option value="">Unassigned</option>
                  {assignableUsers.map((u) => (
                    <option key={u.id} value={u.id}>{u.name} ({u.roleName})</option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => updateLeadField({ status: 'CONVERTED' })} className="btn-primary" style={{ padding: '8px 14px', fontSize: '11px' }}>
                Mark Converted
              </button>
              <button type="button" onClick={() => updateLeadField({ status: 'LOST' })} className="btn-outline" style={{ padding: '8px 14px', fontSize: '11px' }}>
                Mark Lost
              </button>
            </div>

            {/* Record Call / Email / Note / Follow-Up */}
            <form onSubmit={addLeadActivity} style={{ borderTop: '1px solid #E6E0D4', paddingTop: '16px', display: 'grid', gap: '10px' }}>
              <p className="lbl" style={{ margin: 0 }}>LOG INTERACTION OR FOLLOW-UP</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <select className="input-terraa" value={activityType} onChange={(e) => setActivityType(e.target.value as any)}>
                  <option value="NOTE">Internal Note</option>
                  <option value="CALL">Phone Call Logged</option>
                  <option value="EMAIL">Email Sent</option>
                  <option value="FOLLOW_UP_SCHEDULED">Schedule Follow-Up</option>
                </select>
                {activityType === 'FOLLOW_UP_SCHEDULED' && (
                  <input type="datetime-local" required className="input-terraa" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
                )}
              </div>
              <textarea
                required
                rows={2}
                className="input-terraa"
                placeholder="Summary of call, guest preference, or next step..."
                value={activityDesc}
                onChange={(e) => setActivityDesc(e.target.value)}
              />
              <button type="submit" className="btn-primary" style={{ justifySelf: 'start', padding: '10px 18px', fontSize: '12px' }}>
                Record Activity
              </button>
            </form>

            {/* Activity History */}
            <div style={{ borderTop: '1px solid #E6E0D4', paddingTop: '14px' }}>
              <p className="lbl">COMPLETE ACTIVITY TIMELINE</p>
              <div style={{ display: 'grid', gap: '10px', maxHeight: '260px', overflowY: 'auto', fontSize: '12px' }}>
                {(selectedLead.activities || []).map((act: any) => (
                  <div key={act.id} style={{ background: '#F4F0E8', padding: '10px 12px', borderLeft: '2px solid #203B2A' }}>
                    <strong>{act.activityType}</strong> · {act.author?.name || 'System'} · {new Date(act.createdAt).toLocaleString('en-IN')}
                    <div style={{ marginTop: '4px', color: '#24251F' }}>{act.description}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 3. BOOKINGS MANAGEMENT MODULE (SECTION 15)
// ============================================================================
export function BookingsModule({ notify }: { notify: (msg: string) => void }) {
  const [bookings, setBookings] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [refundAmount, setRefundAmount] = useState('');

  const load = () => {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (status) qs.set('status', status);
    if (paymentStatus) qs.set('paymentStatus', paymentStatus);
    adminFetch(`/api/v1/admin/bookings?${qs.toString()}`)
      .then((res) => setBookings(res.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [q, status, paymentStatus]);

  const updateStatus = async (bookingId: string, nextStatus: string) => {
    try {
      const res = await adminFetch(`/api/v1/admin/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ bookingStatus: nextStatus, reason: `Admin updated to ${nextStatus}` }),
      });
      setSelected(res.data);
      load();
      notify(`Reservation updated to ${nextStatus}.`);
    } catch (err: any) {
      notify(err.message);
    }
  };

  const processRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !refundAmount) return;
    try {
      const res = await adminFetch(`/api/v1/admin/bookings/${selected.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({ refundAmount: Number(refundAmount), reason: 'Authorized refund processed by Admin' }),
      });
      setSelected(res.data);
      setRefundAmount('');
      load();
      notify('Refund processed and room inventory reconciled.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <div className="card-terraa" style={{ padding: '20px', display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <input className="input-terraa" style={{ width: '240px' }} placeholder="Booking ref or guest..." value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="input-terraa" style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Booking Statuses</option>
            {BOOKING_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select className="input-terraa" style={{ width: 'auto' }} value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
            <option value="">All Payment Statuses</option>
            {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <a href="/api/v1/admin/bookings/export.csv" className="btn-outline" style={{ padding: '10px 16px', fontSize: '12px' }}>
          Export CSV
        </a>
      </div>

      <div className="card-terraa" style={{ padding: '20px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #DAD3C4', textAlign: 'left' }}>
              <th style={{ padding: '10px 8px' }}>Booking Ref</th>
              <th style={{ padding: '10px 8px' }}>Guest</th>
              <th style={{ padding: '10px 8px' }}>Hotel &amp; Room</th>
              <th style={{ padding: '10px 8px' }}>Stay Dates</th>
              <th style={{ padding: '10px 8px' }}>Amount</th>
              <th style={{ padding: '10px 8px' }}>Payment</th>
              <th style={{ padding: '10px 8px' }}>Status</th>
              <th style={{ padding: '10px 8px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id} style={{ borderBottom: '1px solid #E6E0D4' }}>
                <td style={{ padding: '10px 8px', fontWeight: 700 }}>{b.bookingReference}</td>
                <td style={{ padding: '10px 8px' }}>
                  {b.guestName}
                  <div style={{ fontSize: '11px', color: '#6B6B63' }}>{b.guestEmail}</div>
                </td>
                <td style={{ padding: '10px 8px' }}>
                  {b.hotel?.name}
                  <div style={{ fontSize: '11px', color: '#6B6B63' }}>{b.room?.name} ({b.roomCount}x)</div>
                </td>
                <td style={{ padding: '10px 8px' }}>
                  {String(b.checkIn).slice(0, 10)} → {String(b.checkOut).slice(0, 10)}
                </td>
                <td style={{ padding: '10px 8px', fontWeight: 700 }}>{formatAdminCurrency(b.totalAmount)}</td>
                <td style={{ padding: '10px 8px' }}>{b.paymentStatus}</td>
                <td style={{ padding: '10px 8px', fontWeight: 700 }}>{b.bookingStatus}</td>
                <td style={{ padding: '10px 8px' }}>
                  <button type="button" onClick={() => setSelected(b)} className="btn-outline" style={{ padding: '6px 12px', fontSize: '11px' }}>
                    View / Manage
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="card-terraa" style={{ padding: '28px', display: 'grid', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <div>
              <p className="lbl">{selected.bookingReference} · SOURCE: {selected.bookingSource}</p>
              <h3 className="serif" style={{ margin: 0, fontSize: '30px' }}>
                {selected.guestName} — {selected.hotel?.name}
              </h3>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="btn-outline" style={{ padding: '6px 14px' }}>
              Close
            </button>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {selected.bookingStatus === 'CONFIRMED' && (
              <button type="button" onClick={() => updateStatus(selected.id, 'CHECKED_IN')} className="btn-primary" style={{ padding: '9px 14px', fontSize: '12px' }}>
                Mark Checked-In
              </button>
            )}
            {selected.bookingStatus === 'CHECKED_IN' && (
              <button type="button" onClick={() => updateStatus(selected.id, 'COMPLETED')} className="btn-primary" style={{ padding: '9px 14px', fontSize: '12px' }}>
                Mark Completed
              </button>
            )}
            {selected.bookingStatus !== 'CANCELLED' && (
              <button type="button" onClick={() => updateStatus(selected.id, 'CANCELLED')} className="btn-outline" style={{ padding: '9px 14px', fontSize: '12px' }}>
                Cancel &amp; Release Inventory
              </button>
            )}
          </div>

          {selected.paymentStatus === 'PAID' && (
            <form onSubmit={processRefund} style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', paddingTop: '12px', borderTop: '1px solid #E6E0D4' }}>
              <input
                type="number"
                step="0.01"
                max={selected.totalAmount}
                required
                className="input-terraa"
                style={{ width: '200px' }}
                placeholder={`Max ₹${selected.totalAmount}`}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
              />
              <button type="submit" className="btn-outline" style={{ padding: '10px 16px', fontSize: '12px' }}>
                Process Authorized Refund &amp; Cancel
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
