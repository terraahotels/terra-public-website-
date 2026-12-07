import React, { useCallback, useEffect, useRef, useState } from 'react';
import { adminFetch } from '../AdminApi';
import { Card, Empty, Field, Modal, Notify, PageHead, Toggle, fmtDate, uploadMedia } from './ui';

type Tab = 'video' | 'written';

function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/i);
  return m ? m[1] : null;
}

function posterFor(v: any): string | null {
  if (v.posterUrl) return v.posterUrl;
  if (v.sourceType === 'YOUTUBE') {
    const id = youtubeId(v.videoUrl);
    if (id) return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  }
  return null;
}

export function AdminReviews({ notify }: { notify: Notify }) {
  const [tab, setTab] = useState<Tab>('video');
  const [hotels, setHotels] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    adminFetch<{ data: any[] }>('/api/v1/admin/hotels')
      .then((r) => setHotels(r.data.filter((h) => h.status !== 'ARCHIVED').map((h) => ({ id: h.id, name: h.name }))))
      .catch(() => setHotels([]));
  }, []);

  return (
    <div className="adm-stack">
      <PageHead
        title="Reviews"
        sub="Only publish reviews from real guests. Video reviews need the guest's consent before they go live."
      />
      <div className="adm-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'video'} className={tab === 'video' ? 'on' : ''} onClick={() => setTab('video')}>
          Video reviews
        </button>
        <button type="button" role="tab" aria-selected={tab === 'written'} className={tab === 'written' ? 'on' : ''} onClick={() => setTab('written')}>
          Written reviews
        </button>
      </div>
      {tab === 'video' ? <VideoReviews hotels={hotels} notify={notify} /> : <WrittenReviews notify={notify} />}
    </div>
  );
}

function VideoReviews({ hotels, notify }: { hotels: Array<{ id: string; name: string }>; notify: Notify }) {
  const [items, setItems] = useState<any[] | null>(null);
  const [editing, setEditing] = useState<any>(null);
  const dragId = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminFetch<{ data: any[] }>('/api/v1/admin/video-reviews');
      setItems(r.data);
    } catch (e: any) {
      notify(e.message, 'error');
      setItems([]);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const setPublished = async (v: any, on: boolean) => {
    if (on && !v.consentConfirmed) {
      notify('Confirm the guest consent (Edit) before publishing this video.', 'error');
      return;
    }
    try {
      await adminFetch(`/api/v1/admin/video-reviews/${v.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: on ? 'PUBLISHED' : 'HIDDEN' }),
      });
      setItems((list) => (list || []).map((x) => (x.id === v.id ? { ...x, status: on ? 'PUBLISHED' : 'HIDDEN' } : x)));
    } catch (e: any) {
      notify(e.message, 'error');
    }
  };

  const remove = async (v: any) => {
    if (!window.confirm(`Delete the video review from ${v.guestName}? This cannot be undone.`)) return;
    try {
      await adminFetch(`/api/v1/admin/video-reviews/${v.id}`, { method: 'DELETE' });
      notify('Video review deleted.');
      load();
    } catch (e: any) {
      notify(e.message, 'error');
    }
  };

  const reorder = async (fromId: string, toId: string) => {
    if (!items || fromId === toId) return;
    const ids = items.map((x) => x.id);
    ids.splice(ids.indexOf(toId), 0, ids.splice(ids.indexOf(fromId), 1)[0]);
    const byId = new Map(items.map((x) => [x.id, x]));
    setItems(ids.map((id) => byId.get(id)));
    try {
      await adminFetch('/api/v1/admin/video-reviews/reorder', { method: 'PATCH', body: JSON.stringify({ ids }) });
    } catch (e: any) {
      notify(e.message, 'error');
      load();
    }
  };

  if (!items) return <p className="adm-loading">Loading video reviews…</p>;

  return (
    <div className="adm-stack">
      <div className="adm-row-between">
        <p className="adm-hint">Drag cards to set the order on the website. Published videos appear in the home and hotel page sliders.</p>
        <button type="button" className="adm-btn" onClick={() => setEditing({})}>
          Add video review
        </button>
      </div>
      {items.length === 0 ? (
        <Card>
          <Empty>No video reviews yet. The video section stays hidden on the website until one is published.</Empty>
        </Card>
      ) : (
        <ul className="adm-video-grid">
          {items.map((v) => {
            const poster = posterFor(v);
            return (
              <li
                key={v.id}
                className="adm-card"
                draggable
                onDragStart={() => (dragId.current = v.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => dragId.current && reorder(dragId.current, v.id)}
              >
                <div className="adm-video-poster">
                  {poster ? <img src={poster} alt="" loading="lazy" /> : <span>{v.sourceType}</span>}
                  <span className="adm-tag">{({ UPLOAD: 'Upload', YOUTUBE: 'YouTube', VIMEO: 'Vimeo', INSTAGRAM: 'Instagram' } as Record<string, string>)[v.sourceType] || v.sourceType}</span>
                </div>
                <div className="adm-video-body">
                  <strong>{v.guestName}</strong>
                  <small>
                    {v.hotel?.name || 'Any hotel'}
                    {v.stayPeriod ? ` · ${v.stayPeriod}` : ''}
                  </small>
                  <p>“{v.quote}”</p>
                  {!v.consentConfirmed && <p className="adm-warn-text">Consent not confirmed</p>}
                </div>
                <footer>
                  <span className="adm-inline">
                    <Toggle checked={v.status === 'PUBLISHED'} onChange={(on) => setPublished(v, on)} label={`Publish video from ${v.guestName}`} />
                    <small>{v.status === 'PUBLISHED' ? 'Live' : v.status === 'DRAFT' ? 'Draft' : 'Hidden'}</small>
                  </span>
                  <span className="adm-inline">
                    <button type="button" className="adm-link" onClick={() => setEditing(v)}>
                      Edit
                    </button>
                    <button type="button" className="adm-link danger" onClick={() => remove(v)}>
                      Delete
                    </button>
                  </span>
                </footer>
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <VideoModal
          initial={editing}
          hotels={hotels}
          notify={notify}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function VideoModal({
  initial,
  hotels,
  notify,
  onClose,
  onSaved,
}: {
  initial: any;
  hotels: Array<{ id: string; name: string }>;
  notify: Notify;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState({
    sourceType: initial.sourceType || 'YOUTUBE',
    videoUrl: initial.videoUrl || '',
    guestName: initial.guestName || '',
    stayPeriod: initial.stayPeriod || '',
    hotelId: initial.hotelId || '',
    quote: initial.quote || '',
    posterUrl: initial.posterUrl || '',
    consentConfirmed: Boolean(initial.consentConfirmed),
    publish: initial.id ? initial.status === 'PUBLISHED' : false,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: any) => setF((x) => ({ ...x, [k]: v }));

  const upload = async (file: File, kind: 'video' | 'poster') => {
    setBusy(kind);
    try {
      const url = await uploadMedia(file, `${kind === 'video' ? 'Guest video' : 'Video cover'} – ${f.guestName || 'guest review'}`);
      set(kind === 'video' ? 'videoUrl' : 'posterUrl', url);
    } catch (e: any) {
      notify(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.publish && !f.consentConfirmed) {
      notify('Tick the consent box before publishing.', 'error');
      return;
    }
    setBusy('save');
    const body = JSON.stringify({
      sourceType: f.sourceType,
      videoUrl: f.videoUrl.trim(),
      guestName: f.guestName.trim(),
      stayPeriod: f.stayPeriod.trim() || null,
      hotelId: f.hotelId || null,
      quote: f.quote.trim(),
      posterUrl: f.posterUrl.trim() || null,
      consentConfirmed: f.consentConfirmed,
      status: f.publish ? 'PUBLISHED' : initial.id && initial.status === 'HIDDEN' ? 'HIDDEN' : 'DRAFT',
    });
    try {
      if (initial.id) await adminFetch(`/api/v1/admin/video-reviews/${initial.id}`, { method: 'PATCH', body });
      else await adminFetch('/api/v1/admin/video-reviews', { method: 'POST', body });
      notify('Video review saved.');
      onSaved();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal title={initial.id ? 'Edit video review' : 'Add video review'} onClose={onClose} wide>
      <form className="adm-form-grid" onSubmit={submit}>
        <Field label="Source">
          <select className="adm-input" value={f.sourceType} onChange={(e) => set('sourceType', e.target.value)}>
            <option value="YOUTUBE">YouTube link</option>
            <option value="VIMEO">Vimeo link</option>
            <option value="INSTAGRAM">Instagram reel link</option>
            <option value="UPLOAD">Upload a video file</option>
          </select>
        </Field>
        {f.sourceType === 'UPLOAD' ? (
          <Field label="Video file (MP4)" hint={f.videoUrl ? `Uploaded: ${f.videoUrl}` : 'Vertical 9:16, under 60 seconds works best.'}>
            <input type="file" accept="video/mp4,video/webm" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], 'video')} disabled={busy === 'video'} />
          </Field>
        ) : (
          <Field label="Video URL">
            <input
              className="adm-input"
              required
              type="url"
              placeholder={
                f.sourceType === 'YOUTUBE'
                  ? 'https://youtube.com/shorts/…'
                  : f.sourceType === 'VIMEO'
                    ? 'https://vimeo.com/123456789/abcdef1234'
                    : 'https://www.instagram.com/reel/…'
              }
              value={f.videoUrl}
              onChange={(e) => set('videoUrl', e.target.value)}
            />
          </Field>
        )}
        <Field label="Guest name">
          <input className="adm-input" required minLength={2} value={f.guestName} onChange={(e) => set('guestName', e.target.value)} />
        </Field>
        <Field label="Stay period (optional)">
          <input className="adm-input" placeholder="e.g. October 2026" value={f.stayPeriod} onChange={(e) => set('stayPeriod', e.target.value)} />
        </Field>
        <Field label="Hotel">
          <select className="adm-input" value={f.hotelId} onChange={(e) => set('hotelId', e.target.value)}>
            <option value="">Any hotel</option>
            {hotels.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Cover image (optional)" hint={f.posterUrl ? 'Cover uploaded' : 'YouTube and Vimeo videos use their own thumbnail if left blank.'}>
          <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], 'poster')} disabled={busy === 'poster'} />
        </Field>
        <Field label="Pull quote" full hint={`${f.quote.length}/300 · the guest's own words`}>
          <textarea className="adm-input" required minLength={3} maxLength={300} rows={2} value={f.quote} onChange={(e) => set('quote', e.target.value)} />
        </Field>
        <label className="adm-check adm-full adm-consent">
          <input type="checkbox" checked={f.consentConfirmed} onChange={(e) => set('consentConfirmed', e.target.checked)} required={f.publish} />
          I confirm the guest has given permission for Terraa Hotels to show this video on the website.
        </label>
        <label className="adm-check adm-full">
          <input type="checkbox" checked={f.publish} onChange={(e) => set('publish', e.target.checked)} /> Publish on the website
        </label>
        <div className="adm-full adm-row-end">
          <button type="button" className="adm-btn-o" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn" disabled={busy !== null || !f.videoUrl}>
            {busy === 'save' ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function WrittenReviews({ notify }: { notify: Notify }) {
  const [items, setItems] = useState<any[] | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'PUBLISHED' | 'HIDDEN'>('PENDING');

  const load = useCallback(async () => {
    try {
      const r = await adminFetch<{ data: any[] }>('/api/v1/admin/reviews');
      setItems(r.data);
    } catch (e: any) {
      notify(e.message, 'error');
      setItems([]);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const update = async (r: any, body: Record<string, unknown>) => {
    try {
      const res = await adminFetch<{ data: any }>(`/api/v1/admin/reviews/${r.id}/status`, { method: 'PATCH', body: JSON.stringify(body) });
      setItems((list) => (list || []).map((x) => (x.id === r.id ? { ...x, ...res.data } : x)));
    } catch (e: any) {
      notify(e.message, 'error');
    }
  };

  if (!items) return <p className="adm-loading">Loading reviews…</p>;
  const shown = items.filter((r) => filter === 'ALL' || r.status === filter);
  const count = (s: string) => items.filter((r) => r.status === s).length;

  return (
    <Card className="adm-flush">
      <div className="adm-tabs inner">
        {(['PENDING', 'PUBLISHED', 'HIDDEN', 'ALL'] as const).map((s) => (
          <button key={s} type="button" className={filter === s ? 'on' : ''} aria-pressed={filter === s} onClick={() => setFilter(s)}>
            {s === 'ALL' ? 'All' : s === 'PENDING' ? 'Pending' : s === 'PUBLISHED' ? 'Published' : 'Hidden'}
            {s !== 'ALL' && <span className="adm-count">{count(s)}</span>}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <Empty>No reviews here.</Empty>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Guest</th>
                <th>Hotel</th>
                <th>Rating</th>
                <th>Review</th>
                <th>Source</th>
                <th>Home</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.guestName}</strong>
                    <small className="muted block">{r.stayDate || fmtDate(r.createdAt, true)}</small>
                  </td>
                  <td>{r.hotel?.name || 'Any hotel'}</td>
                  <td aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}</td>
                  <td className="adm-cell-text">
                    {r.title && <strong className="block">{r.title}</strong>}
                    {r.review}
                  </td>
                  <td className="muted">{r.source === 'DIRECT' ? 'Direct' : r.source === 'GOOGLE' ? 'Google' : 'Tripadvisor'}</td>
                  <td>
                    <Toggle checked={Boolean(r.featuredOnHome)} onChange={(on) => update(r, { featuredOnHome: on })} label={`Feature ${r.guestName}'s review on home page`} />
                  </td>
                  <td className="nowrap">
                    {r.status !== 'PUBLISHED' && (
                      <button type="button" className="adm-btn-o sm" onClick={() => update(r, { status: 'PUBLISHED' })}>
                        Approve
                      </button>
                    )}{' '}
                    {r.status !== 'HIDDEN' && (
                      <button type="button" className="adm-btn-o sm" onClick={() => update(r, { status: 'HIDDEN' })}>
                        Hide
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
