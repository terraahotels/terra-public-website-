import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminFetch } from '../AdminApi';
import { PERMISSIONS, SOURCE_PAGES } from '../../shared/constants';
import {
  AdminUser,
  Card,
  EmailPill,
  Empty,
  Field,
  Modal,
  Notify,
  PageHead,
  STATUS_META,
  StatusPill,
  digitsOnly,
  fmtDate,
  fmtDateTime,
  hasPerm,
  timeAgo,
} from './ui';

const TABS = ['ALL', 'NEW', 'CONTACTED', 'CONFIRMED', 'CANCELLED', 'LOST'] as const;
const EDITABLE_STATUSES = ['NEW', 'CONTACTED', 'FOLLOW_UP', 'CONFIRMED', 'CANCELLED', 'LOST'] as const;

const SOURCE_LABEL: Record<string, string> = {
  HOME_HERO: 'Home hero',
  HOME_DRAWER: 'Book drawer',
  HOTEL_DETAIL: 'Hotel page',
  HOTELS_LIST: 'Hotels list',
  OFFERS: 'Offers',
  CONTACT: 'Contact',
  BOOK_PAGE: 'Book page',
  EXPERIENCES: 'Experiences',
  MANUAL: 'Added by staff',
};

interface ListResponse {
  data: any[];
  summary: { todayCount: number; awaitingCount: number; confirmedWeekCount: number; failedEmailsCount: number; unassignedCount: number };
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

function guestLine(r: any) {
  const parts = [`${r.adults} adult${r.adults === 1 ? '' : 's'}`];
  if (r.children) parts.push(`${r.children} child${r.children === 1 ? '' : 'ren'}`);
  parts.push(`${r.rooms} room${r.rooms === 1 ? '' : 's'}`);
  return parts.join(' · ');
}

function waLink(phone: string, text: string) {
  let d = digitsOnly(phone);
  if (d.length === 10) d = `91${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

export function AdminRequests({ user, notify }: { user: AdminUser; notify: Notify }) {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<string>('ALL');
  const [q, setQ] = useState(params.get('q') || '');
  const urlQ = params.get('q');
  const [hotelId, setHotelId] = useState('ALL');
  const [sourcePage, setSourcePage] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [emailIssue, setEmailIssue] = useState(params.get('emailIssue') === 'true');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [hotels, setHotels] = useState<Array<{ id: string; name: string }>>([]);
  const [showAdd, setShowAdd] = useState(false);
  const selectedId = params.get('id');

  useEffect(() => {
    if (urlQ !== null) {
      setQ(urlQ);
      setPage(1);
    }
  }, [urlQ]);

  const canExport = hasPerm(user, PERMISSIONS.LEADS_EXPORT);
  const canManage = hasPerm(user, PERMISSIONS.LEADS_MANAGE);

  useEffect(() => {
    adminFetch<{ data: any[] }>('/api/v1/admin/hotels')
      .then((r) => setHotels(r.data.filter((h) => h.status !== 'ARCHIVED').map((h) => ({ id: h.id, name: h.name }))))
      .catch(() => setHotels([]));
  }, []);

  const query = useMemo(() => {
    const sp = new URLSearchParams();
    if (q.trim()) sp.set('q', q.trim());
    if (tab !== 'ALL') sp.set('status', tab);
    if (hotelId !== 'ALL') sp.set('hotelId', hotelId);
    if (sourcePage !== 'ALL') sp.set('sourcePage', sourcePage);
    if (dateFrom) sp.set('dateFrom', dateFrom);
    if (dateTo) sp.set('dateTo', dateTo);
    if (emailIssue) sp.set('emailIssue', 'true');
    sp.set('page', String(page));
    sp.set('limit', '25');
    return sp.toString();
  }, [q, tab, hotelId, sourcePage, dateFrom, dateTo, emailIssue, page]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<ListResponse>(`/api/v1/admin/booking-requests?${query}`);
      setList(res);
    } catch (e: any) {
      notify(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [query, notify]);

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const select = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('id', id);
    else next.delete('id');
    setParams(next, { replace: true });
  };

  const resetPage = <T,>(fn: (v: T) => void) => (v: T) => {
    setPage(1);
    fn(v);
  };

  const summary = list?.summary;

  return (
    <div className="adm-stack">
      <PageHead
        title="Booking requests"
        sub="Requests are not confirmed bookings. Confirm availability with the guest, then update the status."
        actions={
          <>
            {canExport && (
              <a className="adm-btn-o" href="/api/v1/admin/booking-requests/export.csv">
                Export CSV
              </a>
            )}
            {canManage && (
              <button type="button" className="adm-btn" onClick={() => setShowAdd(true)}>
                Add manually
              </button>
            )}
          </>
        }
      />

      {summary && (
        <div className="adm-meta-row wrap">
          <span>
            Today <strong>{summary.todayCount}</strong>
          </span>
          <span>
            Awaiting reply <strong>{summary.awaitingCount}</strong>
          </span>
          <span>
            Confirmed this week <strong>{summary.confirmedWeekCount}</strong>
          </span>
          <span>
            Unassigned <strong>{summary.unassignedCount}</strong>
          </span>
          <button
            type="button"
            className={`adm-chip${emailIssue ? ' on' : ''}`}
            onClick={() => resetPage(setEmailIssue)(!emailIssue)}
            aria-pressed={emailIssue}
          >
            Email issues ({summary.failedEmailsCount})
          </button>
        </div>
      )}

      <div className="adm-tabs" role="tablist" aria-label="Filter by status">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? 'on' : ''}
            onClick={() => resetPage(setTab)(t)}
          >
            {t === 'ALL' ? 'All' : STATUS_META[t]?.label || t}
            {t === 'NEW' && summary ? <span className="adm-count">{summary.awaitingCount}</span> : null}
          </button>
        ))}
      </div>

      <div className="adm-filters">
        <input
          type="search"
          className="adm-input"
          placeholder="Search ref, guest, phone or email"
          aria-label="Search requests"
          value={q}
          onChange={(e) => resetPage(setQ)(e.target.value)}
        />
        <select className="adm-input" aria-label="Hotel" value={hotelId} onChange={(e) => resetPage(setHotelId)(e.target.value)}>
          <option value="ALL">All hotels</option>
          <option value="ANY">Any Terraa hotel</option>
          {hotels.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
        <select className="adm-input" aria-label="Source" value={sourcePage} onChange={(e) => resetPage(setSourcePage)(e.target.value)}>
          <option value="ALL">All sources</option>
          {SOURCE_PAGES.map((s) => (
            <option key={s} value={s}>
              {SOURCE_LABEL[s] || s}
            </option>
          ))}
        </select>
        <input type="date" className="adm-input" aria-label="Received from" value={dateFrom} onChange={(e) => resetPage(setDateFrom)(e.target.value)} />
        <input type="date" className="adm-input" aria-label="Received to" value={dateTo} onChange={(e) => resetPage(setDateTo)(e.target.value)} />
      </div>

      <div className={`adm-split${selectedId ? ' has-detail' : ''}`}>
        <Card className="adm-flush">
          {loading && !list ? (
            <p className="adm-loading">Loading requests…</p>
          ) : !list || list.data.length === 0 ? (
            <Empty>No booking requests match these filters.</Empty>
          ) : (
            <>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Ref</th>
                      <th>Guest</th>
                      <th>Hotel</th>
                      <th>Dates</th>
                      <th>Guests</th>
                      <th>Email</th>
                      <th>WA</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.map((r) => (
                      <tr
                        key={r.id}
                        className={`adm-row-link${selectedId === r.id ? ' sel' : ''}`}
                        onClick={() => select(r.id)}
                        onKeyDown={(e) => e.key === 'Enter' && select(r.id)}
                        tabIndex={0}
                      >
                        <td className="mono">
                          {r.requestNumber || r.leadNumber}
                          <small className="muted block">{timeAgo(r.createdAt)}</small>
                        </td>
                        <td>
                          <strong>{r.guestName}</strong>
                          <small className="muted block">{r.phone}</small>
                        </td>
                        <td>{r.hotel?.name || 'Any Terraa hotel'}</td>
                        <td>
                          {r.checkIn ? `${fmtDate(r.checkIn)} – ${fmtDate(r.checkOut)}` : <span className="muted">No dates</span>}
                          {r.nights ? <small className="muted block">{r.nights} night{r.nights === 1 ? '' : 's'}</small> : null}
                        </td>
                        <td className="muted">{guestLine(r)}</td>
                        <td>
                          <EmailPill status={r.guestEmailStatus === 'FAILED' || r.teamEmailStatus === 'FAILED' ? 'FAILED' : r.teamEmailStatus} />
                        </td>
                        <td>{r.whatsappRedirectedAt ? <span title={fmtDateTime(r.whatsappRedirectedAt)}>✓</span> : <span className="muted">—</span>}</td>
                        <td>
                          <StatusPill status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {list.pagination.totalPages > 1 && (
                <div className="adm-pager">
                  <button type="button" className="adm-btn-o sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                    ← Previous
                  </button>
                  <span>
                    Page {list.pagination.page} of {list.pagination.totalPages} · {list.pagination.total} requests
                  </span>
                  <button
                    type="button"
                    className="adm-btn-o sm"
                    disabled={page >= list.pagination.totalPages}
                    onClick={() => setPage(page + 1)}
                  >
                    Next →
                  </button>
                </div>
              )}
            </>
          )}
        </Card>

        {selectedId && (
          <RequestDetail
            key={selectedId}
            id={selectedId}
            user={user}
            notify={notify}
            hotels={hotels}
            onClose={() => select(null)}
            onChanged={load}
          />
        )}
      </div>

      {showAdd && (
        <AddRequestModal
          hotels={hotels}
          notify={notify}
          onClose={() => setShowAdd(false)}
          onCreated={(id) => {
            setShowAdd(false);
            load();
            if (id) select(id);
          }}
        />
      )}
    </div>
  );
}

function RequestDetail({
  id,
  user,
  notify,
  hotels,
  onClose,
  onChanged,
}: {
  id: string;
  user: AdminUser;
  notify: Notify;
  hotels: Array<{ id: string; name: string }>;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [lead, setLead] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [assignable, setAssignable] = useState<Array<{ id: string; name: string }>>([]);
  const [status, setStatus] = useState('NEW');
  const [assignedTo, setAssignedTo] = useState('');
  const [followUpAt, setFollowUpAt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [showConvert, setShowConvert] = useState(false);

  const canManage = hasPerm(user, PERMISSIONS.LEADS_MANAGE);
  const canAssign = hasPerm(user, PERMISSIONS.LEADS_ASSIGN) || user.roleName === 'Sales Manager';
  const canConvert = hasPerm(user, PERMISSIONS.BOOKINGS_MANAGE);

  const load = useCallback(async () => {
    try {
      const res = await adminFetch<{ data: any }>(`/api/v1/admin/booking-requests/${id}`);
      setLead(res.data);
      setStatus(res.data.status);
      setAssignedTo(res.data.assignedTo || '');
      setFollowUpAt(res.data.followUpAt ? new Date(res.data.followUpAt).toISOString().slice(0, 16) : '');
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!canAssign) return;
    adminFetch<{ data: any[] }>('/api/v1/users/assignable')
      .then((r) => setAssignable(r.data))
      .catch(() => setAssignable([]));
  }, [canAssign]);

  if (error) {
    return (
      <Card className="adm-detail">
        <Empty>{error}</Empty>
        <button type="button" className="adm-btn-o sm" onClick={onClose}>
          Close
        </button>
      </Card>
    );
  }
  if (!lead) return <Card className="adm-detail"><p className="adm-loading">Loading…</p></Card>;

  const ref = lead.requestNumber || lead.leadNumber;
  const dirty =
    status !== lead.status ||
    (assignedTo || '') !== (lead.assignedTo || '') ||
    followUpAt !== (lead.followUpAt ? new Date(lead.followUpAt).toISOString().slice(0, 16) : '');

  const save = async () => {
    setBusy('save');
    try {
      const body: Record<string, unknown> = {};
      if (status !== lead.status) body.status = status;
      if ((assignedTo || '') !== (lead.assignedTo || '')) body.assignedTo = assignedTo || null;
      const prevFollow = lead.followUpAt ? new Date(lead.followUpAt).toISOString().slice(0, 16) : '';
      if (followUpAt !== prevFollow) body.followUpAt = followUpAt ? new Date(followUpAt).toISOString() : null;
      await adminFetch(`/api/v1/admin/booking-requests/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      notify(`${ref} updated.`);
      await load();
      onChanged();
    } catch (e: any) {
      notify(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (note.trim().length < 2) return;
    setBusy('note');
    try {
      await adminFetch(`/api/v1/admin/booking-requests/${id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: note.trim() }),
      });
      setNote('');
      await load();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const resend = async () => {
    setBusy('resend');
    try {
      const res = await adminFetch<{ queue?: { sent?: number; failed?: number } }>(
        `/api/v1/admin/booking-requests/${id}/resend`,
        { method: 'POST', body: JSON.stringify({ target: 'both' }) }
      );
      const q = res.queue || {};
      notify(
        q.failed ? `Resend attempted: ${q.sent || 0} sent, ${q.failed} failed. Check SMTP settings.` : 'Emails re-sent.',
        q.failed ? 'error' : 'ok'
      );
      await load();
      onChanged();
    } catch (e: any) {
      notify(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const timeline = [
    ...(lead.activities || []).map((a: any) => ({
      key: `a-${a.id}`,
      at: a.createdAt,
      title: a.activityType.replace(/_/g, ' ').toLowerCase(),
      text: a.description,
      who: a.author?.name,
      tone: a.activityType === 'NOTE' ? 'note' : 'event',
    })),
    ...(lead.emailLogs || []).map((m: any) => ({
      key: `m-${m.id}`,
      at: m.sentAt || m.createdAt,
      title: `${m.eventKey === 'BOOKING_REQUEST_TEAM' ? 'Team' : 'Guest'} email ${String(m.status).toLowerCase()}`,
      text: `${m.recipientEmail}${m.attempts > 1 ? ` · ${m.attempts} attempts` : ''}${m.errorMessage ? ` · ${m.errorMessage}` : ''}`,
      who: undefined,
      tone: m.status === 'FAILED' ? 'fail' : m.status === 'SENT' ? 'ok' : 'event',
    })),
    ...(lead.whatsappRedirectedAt
      ? [
          {
            key: 'wa',
            at: lead.whatsappRedirectedAt,
            title: 'guest opened whatsapp',
            text: lead.whatsappNumberUsed ? `To +${lead.whatsappNumberUsed}` : '',
            who: undefined,
            tone: 'ok',
          },
        ]
      : []),
    { key: 'created', at: lead.createdAt, title: 'request received', text: SOURCE_LABEL[lead.sourcePage] || lead.sourcePage || lead.source, who: undefined, tone: 'event' },
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const waText = `Hello ${lead.guestName}, this is Terraa Hotels Reservations about your request ${ref}${
    lead.hotel?.name ? ` for ${lead.hotel.name}` : ''
  }.`;

  return (
    <Card className="adm-detail">
      <header className="adm-detail-h">
        <div>
          <span className="adm-k mono">{ref}</span>
          <h2>{lead.guestName}</h2>
          <StatusPill status={lead.status} />
        </div>
        <button type="button" className="adm-x" aria-label="Close details" onClick={onClose}>
          ×
        </button>
      </header>

      <div className="adm-contact-btns">
        <a className="adm-btn-o sm" href={`tel:${lead.phone}`}>
          Call
        </a>
        <a className="adm-btn-o sm wa" href={waLink(lead.phone, waText)} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        {lead.email && (
          <a className="adm-btn-o sm" href={`mailto:${lead.email}?subject=${encodeURIComponent(`Your Terraa Hotels request ${ref}`)}`}>
            Email
          </a>
        )}
      </div>

      <dl className="adm-dl">
        <div>
          <dt>Hotel</dt>
          <dd>{lead.hotel?.name || 'Any Terraa hotel'}</dd>
        </div>
        <div>
          <dt>Destination</dt>
          <dd>{lead.destination || lead.hotel?.city || '—'}</dd>
        </div>
        <div>
          <dt>Check-in</dt>
          <dd>{fmtDate(lead.checkIn, true)}</dd>
        </div>
        <div>
          <dt>Check-out</dt>
          <dd>
            {fmtDate(lead.checkOut, true)}
            {lead.nights ? ` · ${lead.nights}N` : ''}
          </dd>
        </div>
        <div>
          <dt>Guests</dt>
          <dd>{guestLine(lead)}</dd>
        </div>
        <div>
          <dt>Phone</dt>
          <dd>{lead.phone}</dd>
        </div>
        <div className="adm-full">
          <dt>Email</dt>
          <dd>{lead.email || '—'}</dd>
        </div>
        {(lead.specialRequest || lead.message) && (
          <div className="adm-full">
            <dt>Special request</dt>
            <dd className="pre">{lead.specialRequest || lead.message}</dd>
          </div>
        )}
        <div>
          <dt>Guest email</dt>
          <dd>
            <EmailPill status={lead.guestEmailStatus} />
          </dd>
        </div>
        <div>
          <dt>Team email</dt>
          <dd>
            <EmailPill status={lead.teamEmailStatus} />
          </dd>
        </div>
        {(lead.utmSource || lead.utmCampaign) && (
          <div className="adm-full">
            <dt>Campaign</dt>
            <dd>{[lead.utmSource, lead.utmMedium, lead.utmCampaign].filter(Boolean).join(' / ')}</dd>
          </div>
        )}
      </dl>

      {canManage && (
        <div className="adm-form-grid">
          <Field label="Status">
            <select className="adm-input" value={status} onChange={(e) => setStatus(e.target.value)}>
              {EDITABLE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
              {!EDITABLE_STATUSES.includes(lead.status) && <option value={lead.status}>{STATUS_META[lead.status]?.label || lead.status}</option>}
            </select>
          </Field>
          <Field label="Assigned to">
            {canAssign ? (
              <select className="adm-input" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                <option value="">Unassigned</option>
                {assignable.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            ) : (
              <input className="adm-input" value={lead.assignee?.name || 'Unassigned'} readOnly />
            )}
          </Field>
          <Field label="Follow-up" full>
            <input type="datetime-local" className="adm-input" value={followUpAt} onChange={(e) => setFollowUpAt(e.target.value)} />
          </Field>
          <div className="adm-full adm-row-end">
            <button type="button" className="adm-btn" disabled={!dirty || busy === 'save'} onClick={save}>
              {busy === 'save' ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      )}

      <div className="adm-btn-row">
        {canManage && (
          <button type="button" className="adm-btn-o sm" disabled={busy === 'resend'} onClick={resend}>
            {busy === 'resend' ? 'Sending…' : 'Resend emails'}
          </button>
        )}
        {canConvert && lead.status !== 'CONVERTED' && (
          <button type="button" className="adm-btn-o sm" onClick={() => setShowConvert(true)}>
            Convert to booking
          </button>
        )}
        {lead.convertedBookingId && <span className="adm-hint">Converted to booking {lead.convertedBookingId}</span>}
      </div>

      <h3 className="adm-sub">Delivery &amp; activity</h3>
      <ol className="adm-timeline">
        {timeline.map((t) => (
          <li key={t.key} className={t.tone}>
            <div>
              <strong>{t.title}</strong>
              <time>{fmtDateTime(t.at)}</time>
            </div>
            {t.text && <p>{t.text}</p>}
            {t.who && <small>by {t.who}</small>}
          </li>
        ))}
      </ol>

      {canManage && (
        <form className="adm-note" onSubmit={addNote}>
          <label className="adm-k" htmlFor="adm-note">
            Internal note
          </label>
          <textarea
            id="adm-note"
            className="adm-input"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Visible to staff only"
          />
          <button type="submit" className="adm-btn-o sm" disabled={note.trim().length < 2 || busy === 'note'}>
            Add note
          </button>
        </form>
      )}

      {showConvert && (
        <ConvertModal
          lead={lead}
          hotels={hotels}
          notify={notify}
          onClose={() => setShowConvert(false)}
          onDone={async () => {
            setShowConvert(false);
            await load();
            onChanged();
          }}
        />
      )}
    </Card>
  );
}

function ConvertModal({
  lead,
  hotels,
  notify,
  onClose,
  onDone,
}: {
  lead: any;
  hotels: Array<{ id: string; name: string }>;
  notify: Notify;
  onClose: () => void;
  onDone: () => void;
}) {
  const [hotelId, setHotelId] = useState<string>(lead.hotelId || '');
  const [rooms, setRooms] = useState<any[]>([]);
  const [roomId, setRoomId] = useState('');
  const [amount, setAmount] = useState(lead.estimatedValue ? String(lead.estimatedValue) : '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!hotelId) {
      setRooms([]);
      return;
    }
    adminFetch<{ data: any[] }>(`/api/v1/admin/rooms?hotelId=${hotelId}`)
      .then((r) => {
        const active = r.data.filter((x) => x.status === 'ACTIVE');
        setRooms(active);
        setRoomId(active[0]?.id || '');
      })
      .catch(() => setRooms([]));
  }, [hotelId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await adminFetch(`/api/v1/admin/booking-requests/${lead.id}/convert`, {
        method: 'POST',
        body: JSON.stringify({ hotelId, roomId, totalAmount: amount ? Number(amount) : undefined }),
      });
      notify('Booking created from request.');
      onDone();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Convert ${lead.requestNumber || lead.leadNumber} to a booking`} onClose={onClose}>
      <form className="adm-form-grid" onSubmit={submit}>
        <p className="adm-hint adm-full">
          Only convert once the guest has agreed the room and rate. This creates a booking record in the Bookings module.
        </p>
        <Field label="Hotel" full>
          <select className="adm-input" required value={hotelId} onChange={(e) => setHotelId(e.target.value)}>
            <option value="">Choose a hotel</option>
            {hotels.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Room" full hint={hotelId && rooms.length === 0 ? 'This hotel has no active rooms. Add one under Hotels → Rooms first.' : undefined}>
          <select className="adm-input" required value={roomId} onChange={(e) => setRoomId(e.target.value)} disabled={rooms.length === 0}>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Agreed total (₹)" full>
          <input className="adm-input" type="number" min={0} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <div className="adm-full adm-row-end">
          <button type="button" className="adm-btn-o" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn" disabled={busy || !hotelId || !roomId}>
            {busy ? 'Converting…' : 'Create booking'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AddRequestModal({
  hotels,
  notify,
  onClose,
  onCreated,
}: {
  hotels: Array<{ id: string; name: string }>;
  notify: Notify;
  onClose: () => void;
  onCreated: (id?: string) => void;
}) {
  const [form, setForm] = useState({
    guestName: '',
    phone: '',
    email: '',
    hotelId: '',
    checkIn: '',
    checkOut: '',
    adults: 2,
    children: 0,
    rooms: 1,
    message: '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.checkIn && form.checkOut && form.checkOut <= form.checkIn) {
      notify('Check-out must be after check-in.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await adminFetch<{ data: { id: string } }>('/api/v1/admin/leads', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          hotelId: form.hotelId || null,
          checkIn: form.checkIn || null,
          checkOut: form.checkOut || null,
          message: form.message || null,
          source: 'MANUAL',
        }),
      });
      notify('Request added.');
      onCreated(res.data?.id);
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Add a request manually" onClose={onClose} wide>
      <form className="adm-form-grid" onSubmit={submit}>
        <p className="adm-hint adm-full">For requests received by phone or walk-in. No emails are sent to the guest from here.</p>
        <Field label="Guest name">
          <input className="adm-input" required minLength={2} value={form.guestName} onChange={set('guestName')} />
        </Field>
        <Field label="Phone">
          <input className="adm-input" required minLength={7} value={form.phone} onChange={set('phone')} />
        </Field>
        <Field label="Email">
          <input className="adm-input" type="email" required value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Hotel">
          <select className="adm-input" value={form.hotelId} onChange={set('hotelId')}>
            <option value="">Any Terraa hotel</option>
            {hotels.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Check-in">
          <input className="adm-input" type="date" value={form.checkIn} onChange={set('checkIn')} />
        </Field>
        <Field label="Check-out">
          <input className="adm-input" type="date" min={form.checkIn || undefined} value={form.checkOut} onChange={set('checkOut')} />
        </Field>
        <Field label="Adults">
          <input className="adm-input" type="number" min={1} max={30} value={form.adults} onChange={set('adults')} />
        </Field>
        <Field label="Children">
          <input className="adm-input" type="number" min={0} max={20} value={form.children} onChange={set('children')} />
        </Field>
        <Field label="Rooms">
          <input className="adm-input" type="number" min={1} max={20} value={form.rooms} onChange={set('rooms')} />
        </Field>
        <Field label="Notes" full>
          <textarea className="adm-input" rows={3} value={form.message} onChange={set('message')} />
        </Field>
        <div className="adm-full adm-row-end">
          <button type="button" className="adm-btn-o" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn" disabled={busy}>
            {busy ? 'Saving…' : 'Add request'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
