import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { adminFetch } from '../AdminApi';
import { HOTEL_CATEGORIES, IMAGE_CATEGORIES, MEAL_PLANS, PERMISSIONS } from '../../shared/constants';
import {
  AdminUser,
  Card,
  Empty,
  Field,
  Modal,
  Notify,
  PageHead,
  hasPerm,
  slugify,
  uploadMedia,
} from './ui';

const TABS = [
  { key: 'details', label: 'Details' },
  { key: 'photos', label: 'Photos' },
  { key: 'rooms', label: 'Rooms' },
  { key: 'downloads', label: 'Downloads' },
  { key: 'routing', label: 'Contact & routing' },
  { key: 'seo', label: 'SEO' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

const AMENITY_PRESETS = [
  'Free Wi-Fi',
  'Parking',
  'Restaurant',
  'Room service',
  'Mountain views',
  'River views',
  'Garden',
  'Bonfire',
  'Heating',
  'Power backup',
  'Hot water 24x7',
  'Travel desk',
  'Laundry',
  'Family rooms',
  'Pet friendly',
  'Doctor on call',
];

const STATUS_LABEL: Record<string, string> = {
  PUBLISHED: 'Live',
  DRAFT: 'Draft',
  COMING_SOON: 'Coming soon',
  UNPUBLISHED: 'Hidden',
  ARCHIVED: 'Archived',
};

interface ImageRow {
  imageUrl: string;
  altText: string;
  caption?: string | null;
  category: string;
  sortOrder: number;
}

function emptyHotel(): any {
  return {
    id: '',
    name: '',
    slug: '',
    destinationId: '',
    shortDescription: '',
    fullDescription: '',
    category: HOTEL_CATEGORIES[0],
    address: '',
    city: '',
    state: 'Himachal Pradesh',
    postalCode: '',
    country: 'India',
    latitude: '',
    longitude: '',
    phone: '',
    receptionPhone: '',
    whatsappNumber: '',
    reservationEmail: '',
    ccEmails: '',
    email: '',
    checkInTime: '14:00',
    checkOutTime: '11:00',
    startingPrice: '',
    amenities: [],
    dining: [],
    policies: {},
    faqs: [],
    gettingThere: null,
    nearby: null,
    images: [],
    featured: false,
    status: 'DRAFT',
    h1Title: '',
    seoTitle: '',
    seoDescription: '',
    canonicalUrl: '',
    ogImage: '',
    sortOrder: 0,
  };
}

function toPayload(h: any) {
  const nul = (v: any) => (v === '' || v === undefined ? null : v);
  return {
    name: h.name,
    slug: h.slug,
    destinationId: nul(h.destinationId),
    shortDescription: h.shortDescription,
    fullDescription: h.fullDescription,
    category: h.category,
    address: h.address,
    city: h.city,
    state: h.state,
    postalCode: nul(h.postalCode),
    country: h.country || 'India',
    latitude: nul(h.latitude),
    longitude: nul(h.longitude),
    phone: h.phone || '',
    receptionPhone: nul(h.receptionPhone),
    whatsapp: nul(h.whatsapp),
    whatsappNumber: nul(String(h.whatsappNumber || '').replace(/\D/g, '')),
    reservationEmail: nul(h.reservationEmail),
    ccEmails: nul(h.ccEmails),
    email: h.email,
    checkInTime: h.checkInTime || '14:00',
    checkOutTime: h.checkOutTime || '11:00',
    startingPrice: nul(h.startingPrice),
    sortOrder: Number(h.sortOrder) || 0,
    gettingThere: h.gettingThere ?? null,
    nearby: h.nearby ?? null,
    amenities: Array.isArray(h.amenities) ? h.amenities : [],
    dining: Array.isArray(h.dining) ? h.dining : [],
    policies: h.policies && typeof h.policies === 'object' ? h.policies : {},
    faqs: Array.isArray(h.faqs) ? h.faqs : [],
    images: (h.images || []).map((img: ImageRow, i: number) => ({
      imageUrl: img.imageUrl,
      altText: img.altText || '',
      caption: img.caption || null,
      imageType: 'GALLERY',
      category: img.category || 'EXTERIOR',
      sortOrder: i,
    })),
    featured: Boolean(h.featured),
    status: h.status,
    h1Title: nul(h.h1Title),
    seoTitle: nul(h.seoTitle),
    seoDescription: nul(h.seoDescription),
    canonicalUrl: nul(h.canonicalUrl),
    ogImage: nul(h.ogImage),
  };
}

function validate(h: any): string | null {
  if (h.name.trim().length < 2) return 'Hotel name is required.';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(h.slug)) return 'URL slug can only use lowercase letters, numbers and hyphens.';
  if (h.shortDescription.trim().length < 10) return 'Short description needs at least 10 characters.';
  if (h.fullDescription.trim().length < 20) return 'Full description needs at least 20 characters.';
  if (h.address.trim().length < 5) return 'Address is required.';
  if (h.city.trim().length < 2 || h.state.trim().length < 2) return 'City and state are required.';
  if (!/^\S+@\S+\.\S+$/.test(h.email || '')) return 'A valid hotel email is required (Contact & routing).';
  const missingAlt = (h.images || []).findIndex((i: ImageRow) => !i.altText?.trim());
  if (missingAlt >= 0) return `Photo ${missingAlt + 1} needs alt text describing the image.`;
  if (h.whatsappNumber && String(h.whatsappNumber).replace(/\D/g, '').length < 10) return 'WhatsApp number looks too short.';
  return null;
}

export function AdminHotels({ user, notify }: { user: AdminUser; notify: Notify }) {
  const [hotels, setHotels] = useState<any[]>([]);
  const [destinations, setDestinations] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<any>(null);
  const [tab, setTab] = useState<TabKey>('details');
  const [saving, setSaving] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const dragId = useRef<string | null>(null);

  const canManage = hasPerm(user, PERMISSIONS.HOTELS_MANAGE);
  const canPublish = hasPerm(user, PERMISSIONS.HOTELS_PUBLISH);

  const load = useCallback(async (keepId?: string | null) => {
    setLoading(true);
    try {
      const [h, d] = await Promise.all([
        adminFetch<{ data: any[] }>('/api/v1/admin/hotels'),
        adminFetch<{ data: any[] }>('/api/v1/destinations').catch(() => ({ data: [] })),
      ]);
      setHotels(h.data);
      setDestinations(d.data.map((x: any) => ({ id: x.id, name: x.name })));
      const pick = keepId !== undefined ? keepId : h.data.find((x) => x.status !== 'ARCHIVED')?.id || null;
      if (pick) {
        const found = h.data.find((x) => x.id === pick);
        if (found) {
          setSelectedId(found.id);
          setDraft(structuredClone(found));
        }
      }
    } catch (e: any) {
      notify(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visible = useMemo(
    () => hotels.filter((h) => showArchived || h.status !== 'ARCHIVED'),
    [hotels, showArchived]
  );

  const original = hotels.find((h) => h.id === selectedId) || null;
  const dirty = draft && (draft.id === '' || JSON.stringify(toPayload(draft)) !== JSON.stringify(toPayload(original || emptyHotel())));

  const pick = (id: string) => {
    if (dirty && !window.confirm('Discard unsaved changes to this hotel?')) return;
    const h = hotels.find((x) => x.id === id);
    setSelectedId(id);
    setDraft(structuredClone(h));
    setTab('details');
  };

  const startNew = () => {
    if (dirty && !window.confirm('Discard unsaved changes to this hotel?')) return;
    setSelectedId(null);
    setDraft(emptyHotel());
    setTab('details');
  };

  const set = (k: string, v: any) => setDraft((d: any) => ({ ...d, [k]: v }));

  const save = async () => {
    if (!draft) return;
    const err = validate(draft);
    if (err) {
      notify(err, 'error');
      return;
    }
    if (draft.status === 'PUBLISHED' && original?.status !== 'PUBLISHED' && !canPublish) {
      notify('You do not have permission to publish hotels. Save as draft and ask an admin to publish.', 'error');
      return;
    }
    setSaving(true);
    try {
      const body = JSON.stringify(toPayload(draft));
      const res = draft.id
        ? await adminFetch<{ data: any }>(`/api/v1/admin/hotels/${draft.id}`, { method: 'PUT', body })
        : await adminFetch<{ data: any }>('/api/v1/admin/hotels', { method: 'POST', body });
      notify(`${draft.name} saved.`);
      await load(res.data.id);
    } catch (e: any) {
      notify(e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const reorder = async (fromId: string, toId: string) => {
    if (fromId === toId) return;
    const ids = visible.map((h) => h.id);
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(toId);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    const byId = new Map(hotels.map((h) => [h.id, h]));
    setHotels([...ids.map((id) => byId.get(id)), ...hotels.filter((h) => !ids.includes(h.id))]);
    try {
      await adminFetch('/api/v1/admin/hotels/reorder', { method: 'PATCH', body: JSON.stringify({ ids }) });
      notify('Hotel order saved. The website lists hotels in this order.');
    } catch (e: any) {
      notify(e.message, 'error');
      load(selectedId);
    }
  };

  const move = (id: string, dir: -1 | 1) => {
    const ids = visible.map((h) => h.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    reorder(id, ids[j]);
  };

  return (
    <div className="adm-stack">
      <PageHead
        title="Hotels & rooms"
        sub="Edit property details, photos, rooms and where booking requests for each hotel are sent."
        actions={
          canManage && (
            <button type="button" className="adm-btn" onClick={startNew}>
              Add hotel
            </button>
          )
        }
      />
      {loading && hotels.length === 0 ? (
        <p className="adm-loading">Loading hotels…</p>
      ) : (
        <div className="adm-editor">
          <Card className="adm-flush adm-hotel-list">
            <ul aria-label="Hotels (drag to reorder)">
              {visible.map((h, i) => (
                <li
                  key={h.id}
                  className={h.id === selectedId ? 'sel' : ''}
                  draggable={canManage}
                  onDragStart={() => (dragId.current = h.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => dragId.current && reorder(dragId.current, h.id)}
                >
                  <button type="button" className="adm-hotel-pick" onClick={() => pick(h.id)}>
                    {h.images?.[0]?.imageUrl ? (
                      <img src={h.images[0].imageUrl} alt="" />
                    ) : (
                      <span className="adm-thumb-empty" aria-hidden="true" />
                    )}
                    <span>
                      <strong>{h.name}</strong>
                      <small>
                        {h.city} · <span className={`adm-st st-${h.status}`}>{STATUS_LABEL[h.status] || h.status}</span>
                      </small>
                    </span>
                  </button>
                  {canManage && (
                    <span className="adm-order">
                      <button type="button" aria-label={`Move ${h.name} up`} disabled={i === 0} onClick={() => move(h.id, -1)}>
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${h.name} down`}
                        disabled={i === visible.length - 1}
                        onClick={() => move(h.id, 1)}
                      >
                        ↓
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <label className="adm-check sm">
              <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived
            </label>
          </Card>

          {!draft ? (
            <Card>
              <Empty>Select a hotel to edit.</Empty>
            </Card>
          ) : (
            <Card className="adm-hotel-edit">
              <header className="adm-edit-h">
                <div>
                  <span className="adm-k">{draft.id ? 'Editing' : 'New hotel'}</span>
                  <h2>{draft.name || 'Untitled hotel'}</h2>
                </div>
                <div className="adm-actions">
                  {draft.id && draft.slug && (
                    <a className="adm-btn-o sm" href={`/hotels/${draft.slug}?preview=true`} target="_blank" rel="noreferrer">
                      Preview ↗
                    </a>
                  )}
                  <select
                    className="adm-input sm"
                    aria-label="Publication status"
                    value={draft.status}
                    onChange={(e) => set('status', e.target.value)}
                    disabled={!canManage}
                  >
                    {Object.entries(STATUS_LABEL).map(([k, v]) => (
                      <option key={k} value={k} disabled={k === 'PUBLISHED' && !canPublish && original?.status !== 'PUBLISHED'}>
                        {v}
                      </option>
                    ))}
                  </select>
                  {canManage && (
                    <button type="button" className="adm-btn" disabled={!dirty || saving} onClick={save}>
                      {saving ? 'Saving…' : 'Save'}
                    </button>
                  )}
                </div>
              </header>

              <div className="adm-tabs" role="tablist">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.key}
                    className={tab === t.key ? 'on' : ''}
                    onClick={() => setTab(t.key)}
                    disabled={t.key === 'rooms' && !draft.id}
                    title={t.key === 'rooms' && !draft.id ? 'Save the hotel first' : undefined}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <fieldset disabled={!canManage} className="adm-fieldset">
                {tab === 'details' && <DetailsTab draft={draft} set={set} destinations={destinations} />}
                {tab === 'photos' && <PhotosTab draft={draft} set={set} notify={notify} />}
                {tab === 'routing' && <RoutingTab draft={draft} set={set} />}
                {tab === 'seo' && <SeoTab draft={draft} set={set} />}
              </fieldset>
              {tab === 'rooms' && draft.id && <RoomsTab hotelId={draft.id} canManage={hasPerm(user, PERMISSIONS.ROOMS_MANAGE)} notify={notify} />}
              {tab === 'downloads' &&
                (draft.id ? (
                  <DownloadsTab hotelId={draft.id} canManage={canManage && hasPerm(user, PERMISSIONS.MEDIA_MANAGE)} notify={notify} />
                ) : (
                  <p className="adm-hint">Save the hotel first, then add brochures, tariffs and menus here.</p>
                ))}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function DetailsTab({
  draft,
  set,
  destinations,
}: {
  draft: any;
  set: (k: string, v: any) => void;
  destinations: Array<{ id: string; name: string }>;
}) {
  const [custom, setCustom] = useState('');
  const amenities: string[] = Array.isArray(draft.amenities) ? draft.amenities : [];
  const chips = Array.from(new Set([...AMENITY_PRESETS, ...amenities]));
  const toggle = (a: string) => set('amenities', amenities.includes(a) ? amenities.filter((x) => x !== a) : [...amenities, a]);

  return (
    <div className="adm-form-grid">
      <Field label="Hotel name">
        <input
          className="adm-input"
          value={draft.name}
          onChange={(e) => {
            const name = e.target.value;
            set('name', name);
            if (!draft.id) set('slug', slugify(name));
          }}
        />
      </Field>
      <Field label="URL slug" hint={`terraahotels.com/hotels/${draft.slug || '…'}`}>
        <input className="adm-input mono" value={draft.slug} onChange={(e) => set('slug', slugify(e.target.value))} />
      </Field>
      <Field label="Destination">
        <select className="adm-input" value={draft.destinationId || ''} onChange={(e) => set('destinationId', e.target.value)}>
          <option value="">None</option>
          {destinations.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Category">
        <select className="adm-input" value={draft.category} onChange={(e) => set('category', e.target.value)}>
          {Array.from(new Set([...HOTEL_CATEGORIES, draft.category])).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Short description" full hint={`${draft.shortDescription.length} characters · shown on cards`}>
        <textarea className="adm-input" rows={2} value={draft.shortDescription} onChange={(e) => set('shortDescription', e.target.value)} />
      </Field>
      <Field label="Full description" full>
        <textarea className="adm-input" rows={7} value={draft.fullDescription} onChange={(e) => set('fullDescription', e.target.value)} />
      </Field>
      <Field label="Address" full>
        <input className="adm-input" value={draft.address} onChange={(e) => set('address', e.target.value)} />
      </Field>
      <Field label="City">
        <input className="adm-input" value={draft.city} onChange={(e) => set('city', e.target.value)} />
      </Field>
      <Field label="State">
        <input className="adm-input" value={draft.state} onChange={(e) => set('state', e.target.value)} />
      </Field>
      <Field label="PIN code">
        <input className="adm-input" value={draft.postalCode || ''} onChange={(e) => set('postalCode', e.target.value)} />
      </Field>
      <Field label="Starting price per night (₹)" hint="Leave blank to hide the price on the website.">
        <input className="adm-input" type="number" min={0} value={draft.startingPrice ?? ''} onChange={(e) => set('startingPrice', e.target.value)} />
      </Field>
      <Field label="Latitude">
        <input className="adm-input" value={draft.latitude ?? ''} onChange={(e) => set('latitude', e.target.value)} />
      </Field>
      <Field label="Longitude">
        <input className="adm-input" value={draft.longitude ?? ''} onChange={(e) => set('longitude', e.target.value)} />
      </Field>
      <Field label="Check-in time">
        <input className="adm-input" type="time" value={draft.checkInTime} onChange={(e) => set('checkInTime', e.target.value)} />
      </Field>
      <Field label="Check-out time">
        <input className="adm-input" type="time" value={draft.checkOutTime} onChange={(e) => set('checkOutTime', e.target.value)} />
      </Field>
      <div className="adm-full">
        <span className="adm-k">Amenities</span>
        <div className="adm-chips">
          {chips.map((a) => (
            <button key={a} type="button" className={`adm-chip${amenities.includes(a) ? ' on' : ''}`} aria-pressed={amenities.includes(a)} onClick={() => toggle(a)}>
              {a}
            </button>
          ))}
        </div>
        <div className="adm-inline">
          <input className="adm-input" placeholder="Add another amenity" value={custom} onChange={(e) => setCustom(e.target.value)} />
          <button
            type="button"
            className="adm-btn-o sm"
            disabled={!custom.trim()}
            onClick={() => {
              if (!amenities.includes(custom.trim())) set('amenities', [...amenities, custom.trim()]);
              setCustom('');
            }}
          >
            Add
          </button>
        </div>
      </div>
      <label className="adm-check adm-full">
        <input type="checkbox" checked={Boolean(draft.featured)} onChange={(e) => set('featured', e.target.checked)} /> Feature on the home page
      </label>
    </div>
  );
}

function PhotosTab({ draft, set, notify }: { draft: any; set: (k: string, v: any) => void; notify: Notify }) {
  const images: ImageRow[] = draft.images || [];
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState('');
  const [category, setCategory] = useState<string>('EXTERIOR');
  const [uploading, setUploading] = useState(false);
  const dragIdx = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const update = (i: number, patch: Partial<ImageRow>) => set('images', images.map((img, j) => (j === i ? { ...img, ...patch } : img)));
  const remove = (i: number) => set('images', images.filter((_, j) => j !== i));
  const moveTo = (from: number, to: number) => {
    if (from === to || to < 0 || to >= images.length) return;
    const next = [...images];
    next.splice(to, 0, next.splice(from, 1)[0]);
    set('images', next);
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    if (!alt.trim()) {
      notify('Describe the photo in the alt text field before uploading.', 'error');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadMedia(file, alt.trim());
      set('images', [...images, { imageUrl: url, altText: alt.trim(), category, sortOrder: images.length }]);
      setFile(null);
      setAlt('');
      if (fileRef.current) fileRef.current.value = '';
      notify('Photo uploaded. Save the hotel to publish it.');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="adm-stack">
      <form className="adm-upload" onSubmit={add}>
        <Field label="Photo file">
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </Field>
        <Field label="Alt text (required)">
          <input className="adm-input" value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="e.g. Valley-view deck at sunset" />
        </Field>
        <Field label="Category">
          <select className="adm-input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {IMAGE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.charAt(0) + c.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" className="adm-btn" disabled={!file || uploading}>
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
      </form>
      <p className="adm-hint">The first photo is the cover image. Drag to reorder.</p>
      {images.length === 0 ? (
        <Empty>No photos yet.</Empty>
      ) : (
        <ul className="adm-photos">
          {images.map((img, i) => (
            <li
              key={`${img.imageUrl}-${i}`}
              draggable
              onDragStart={() => (dragIdx.current = i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => dragIdx.current !== null && moveTo(dragIdx.current, i)}
            >
              <div className="adm-photo-img">
                <img src={img.imageUrl} alt={img.altText} loading="lazy" />
                {i === 0 && <span className="adm-tag">Cover</span>}
              </div>
              <input
                className={`adm-input sm${img.altText?.trim() ? '' : ' invalid'}`}
                aria-label={`Alt text for photo ${i + 1}`}
                value={img.altText}
                placeholder="Alt text (required)"
                onChange={(e) => update(i, { altText: e.target.value })}
              />
              <div className="adm-inline">
                <select className="adm-input sm" aria-label={`Category for photo ${i + 1}`} value={img.category} onChange={(e) => update(i, { category: e.target.value })}>
                  {IMAGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c.charAt(0) + c.slice(1).toLowerCase()}
                    </option>
                  ))}
                </select>
                <button type="button" className="adm-icon" aria-label={`Move photo ${i + 1} earlier`} disabled={i === 0} onClick={() => moveTo(i, i - 1)}>
                  ←
                </button>
                <button type="button" className="adm-icon" aria-label={`Move photo ${i + 1} later`} disabled={i === images.length - 1} onClick={() => moveTo(i, i + 1)}>
                  →
                </button>
                <button type="button" className="adm-icon danger" aria-label={`Remove photo ${i + 1}`} onClick={() => remove(i)}>
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RoutingTab({ draft, set }: { draft: any; set: (k: string, v: any) => void }) {
  return (
    <div className="adm-form-grid">
      <p className="adm-hint adm-full">
        When WhatsApp routing is set to per-hotel (Settings → WhatsApp), requests for this hotel open a chat with the number
        below. Team alert emails for this hotel go to the reservation email and CC addresses; if both are blank they go to the
        default team recipients in Settings → Email.
      </p>
      <Field label="WhatsApp number for requests" hint="Digits only, with country code, e.g. 919876543210. Blank uses the default number.">
        <input className="adm-input mono" inputMode="numeric" value={draft.whatsappNumber || ''} onChange={(e) => set('whatsappNumber', e.target.value.replace(/[^\d]/g, ''))} />
      </Field>
      <Field label="Reservation email">
        <input className="adm-input" type="email" value={draft.reservationEmail || ''} onChange={(e) => set('reservationEmail', e.target.value)} />
      </Field>
      <Field label="CC emails" full hint="Comma-separated">
        <input className="adm-input" value={draft.ccEmails || ''} onChange={(e) => set('ccEmails', e.target.value)} />
      </Field>
      <Field label="Hotel email (shown on website)">
        <input className="adm-input" type="email" value={draft.email || ''} onChange={(e) => set('email', e.target.value)} />
      </Field>
      <Field label="Phone (shown on website)">
        <input className="adm-input" value={draft.phone || ''} onChange={(e) => set('phone', e.target.value)} />
      </Field>
      <Field label="Reception phone">
        <input className="adm-input" value={draft.receptionPhone || ''} onChange={(e) => set('receptionPhone', e.target.value)} />
      </Field>
    </div>
  );
}

function SeoTab({ draft, set }: { draft: any; set: (k: string, v: any) => void }) {
  const title = draft.seoTitle || `${draft.name} | Terraa Hotels`;
  const desc = draft.seoDescription || draft.shortDescription;
  return (
    <div className="adm-form-grid">
      <Field label="SEO title" full hint={`${(draft.seoTitle || '').length}/60 characters recommended`}>
        <input className="adm-input" value={draft.seoTitle || ''} onChange={(e) => set('seoTitle', e.target.value)} />
      </Field>
      <Field label="Meta description" full hint={`${(draft.seoDescription || '').length}/160 characters recommended`}>
        <textarea className="adm-input" rows={3} value={draft.seoDescription || ''} onChange={(e) => set('seoDescription', e.target.value)} />
      </Field>
      <Field label="Page H1 (optional)">
        <input className="adm-input" value={draft.h1Title || ''} onChange={(e) => set('h1Title', e.target.value)} />
      </Field>
      <Field label="Canonical URL (optional)">
        <input className="adm-input" value={draft.canonicalUrl || ''} onChange={(e) => set('canonicalUrl', e.target.value)} />
      </Field>
      <Field label="Social share image URL (optional)" full>
        <input className="adm-input" value={draft.ogImage || ''} onChange={(e) => set('ogImage', e.target.value)} />
      </Field>
      <div className="adm-full adm-serp" aria-label="Search result preview">
        <span className="adm-k">Search preview</span>
        <p className="t">{title}</p>
        <p className="u">terraahotels.com › hotels › {draft.slug}</p>
        <p className="d">{desc?.slice(0, 160)}</p>
      </div>
    </div>
  );
}

function emptyRoom(hotelId: string) {
  return {
    id: '',
    hotelId,
    name: '',
    slug: '',
    description: '',
    roomSize: '',
    bedType: '',
    maxAdults: 2,
    maxChildren: 1,
    maxOccupancy: 3,
    totalPhysicalRooms: 1,
    baseRate: '',
    defaultTaxPercent: 12,
    mealPlans: ['CP'],
    amenities: [],
    cancellationPolicy: '',
    sortOrder: 0,
    status: 'ACTIVE',
    images: [],
  };
}

function RoomsTab({ hotelId, canManage, notify }: { hotelId: string; canManage: boolean; notify: Notify }) {
  const [rooms, setRooms] = useState<any[] | null>(null);
  const [editing, setEditing] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminFetch<{ data: any[] }>(`/api/v1/admin/rooms?hotelId=${hotelId}`);
      setRooms(r.data);
    } catch (e: any) {
      notify(e.message, 'error');
      setRooms([]);
    }
  }, [hotelId, notify]);

  useEffect(() => {
    load();
  }, [load]);

  if (!rooms) return <p className="adm-loading">Loading rooms…</p>;

  return (
    <div className="adm-stack">
      <div className="adm-row-between">
        <p className="adm-hint">Rooms shown on the hotel page. Rates are indicative; final prices are confirmed by the team.</p>
        {canManage && (
          <button type="button" className="adm-btn-o sm" onClick={() => setEditing(emptyRoom(hotelId))}>
            Add room
          </button>
        )}
      </div>
      {rooms.length === 0 ? (
        <Empty>No rooms yet.</Empty>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Room</th>
                <th>Size · bed</th>
                <th>Sleeps</th>
                <th>From</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rooms.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.name}</strong>
                  </td>
                  <td className="muted">
                    {r.roomSize} · {r.bedType}
                  </td>
                  <td>{r.maxOccupancy}</td>
                  <td>₹{Number(r.baseRate).toLocaleString('en-IN')}</td>
                  <td>{r.status === 'ACTIVE' ? 'Active' : r.status === 'INACTIVE' ? 'Hidden' : 'Archived'}</td>
                  <td>
                    {canManage && (
                      <button type="button" className="adm-link" onClick={() => setEditing(structuredClone(r))}>
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <RoomModal
          room={editing}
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

function RoomModal({ room, notify, onClose, onSaved }: { room: any; notify: Notify; onClose: () => void; onSaved: () => void }) {
  const [r, setR] = useState<any>(room);
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setR((x: any) => ({ ...x, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Number(r.maxOccupancy) < Number(r.maxAdults)) {
      notify('Max occupancy must be at least the number of adults.', 'error');
      return;
    }
    setBusy(true);
    const payload = {
      hotelId: r.hotelId,
      name: r.name,
      slug: r.slug || slugify(r.name),
      description: r.description,
      roomSize: r.roomSize,
      bedType: r.bedType,
      maxAdults: Number(r.maxAdults),
      maxChildren: Number(r.maxChildren),
      maxOccupancy: Number(r.maxOccupancy),
      totalPhysicalRooms: Number(r.totalPhysicalRooms) || 1,
      baseRate: Number(r.baseRate),
      defaultTaxPercent: Number(r.defaultTaxPercent),
      mealPlans: r.mealPlans?.length ? r.mealPlans : ['CP'],
      amenities: Array.isArray(r.amenities) ? r.amenities : [],
      cancellationPolicy: r.cancellationPolicy,
      sortOrder: Number(r.sortOrder) || 0,
      status: r.status,
      images: (r.images || []).map((img: any, i: number) => ({ imageUrl: img.imageUrl, altText: img.altText || '', sortOrder: i })),
    };
    try {
      if (r.id) await adminFetch(`/api/v1/admin/rooms/${r.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await adminFetch('/api/v1/admin/rooms', { method: 'POST', body: JSON.stringify(payload) });
      notify(`${r.name} saved.`);
      onSaved();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleMeal = (m: string) =>
    set('mealPlans', r.mealPlans.includes(m) ? r.mealPlans.filter((x: string) => x !== m) : [...r.mealPlans, m]);

  return (
    <Modal title={r.id ? `Edit ${room.name}` : 'Add room'} onClose={onClose} wide>
      <form className="adm-form-grid" onSubmit={submit}>
        <Field label="Room name">
          <input
            className="adm-input"
            required
            minLength={2}
            value={r.name}
            onChange={(e) => {
              set('name', e.target.value);
              if (!r.id) set('slug', slugify(e.target.value));
            }}
          />
        </Field>
        <Field label="Slug">
          <input className="adm-input mono" required value={r.slug} onChange={(e) => set('slug', slugify(e.target.value))} />
        </Field>
        <Field label="Description" full>
          <textarea className="adm-input" required minLength={10} rows={3} value={r.description} onChange={(e) => set('description', e.target.value)} />
        </Field>
        <Field label="Room size">
          <input className="adm-input" required placeholder="e.g. 320 sq ft" value={r.roomSize} onChange={(e) => set('roomSize', e.target.value)} />
        </Field>
        <Field label="Bed type">
          <input className="adm-input" required placeholder="e.g. King bed" value={r.bedType} onChange={(e) => set('bedType', e.target.value)} />
        </Field>
        <Field label="Max adults">
          <input className="adm-input" type="number" min={1} max={12} value={r.maxAdults} onChange={(e) => set('maxAdults', e.target.value)} />
        </Field>
        <Field label="Max children">
          <input className="adm-input" type="number" min={0} max={10} value={r.maxChildren} onChange={(e) => set('maxChildren', e.target.value)} />
        </Field>
        <Field label="Max occupancy">
          <input className="adm-input" type="number" min={1} max={16} value={r.maxOccupancy} onChange={(e) => set('maxOccupancy', e.target.value)} />
        </Field>
        <Field label="Number of rooms of this type">
          <input className="adm-input" type="number" min={1} max={500} value={r.totalPhysicalRooms ?? 1} onChange={(e) => set('totalPhysicalRooms', e.target.value)} />
        </Field>
        <Field label="Indicative rate per night (₹)">
          <input className="adm-input" type="number" min={1} required value={r.baseRate} onChange={(e) => set('baseRate', e.target.value)} />
        </Field>
        <Field label="Tax %">
          <input className="adm-input" type="number" min={0} max={50} value={r.defaultTaxPercent} onChange={(e) => set('defaultTaxPercent', e.target.value)} />
        </Field>
        <div className="adm-full">
          <span className="adm-k">Meal plans</span>
          <div className="adm-chips">
            {MEAL_PLANS.map((m) => (
              <button key={m.code} type="button" className={`adm-chip${r.mealPlans.includes(m.code) ? ' on' : ''}`} aria-pressed={r.mealPlans.includes(m.code)} onClick={() => toggleMeal(m.code)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <Field label="Room amenities" full hint="Comma-separated">
          <input
            className="adm-input"
            value={(r.amenities || []).join(', ')}
            onChange={(e) => set('amenities', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
          />
        </Field>
        <Field label="Cancellation policy" full>
          <textarea className="adm-input" required minLength={5} rows={2} value={r.cancellationPolicy} onChange={(e) => set('cancellationPolicy', e.target.value)} />
        </Field>
        <Field label="Status">
          <select className="adm-input" value={r.status} onChange={(e) => set('status', e.target.value)}>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Hidden</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </Field>
        <div className="adm-full adm-row-end">
          <button type="button" className="adm-btn-o" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn" disabled={busy}>
            {busy ? 'Saving…' : 'Save room'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ----------------------------------------------------------------------------
// Downloads: brochures, tariffs and menus listed on the hotel page
// ----------------------------------------------------------------------------
function DownloadsTab({ hotelId, canManage, notify }: { hotelId: string; canManage: boolean; notify: Notify }) {
  const [items, setItems] = useState<any[] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminFetch<{ data: any[] }>(`/api/v1/admin/hotels/${hotelId}/downloads`);
      setItems(r.data);
    } catch (e: any) {
      notify(e.message, 'error');
      setItems([]);
    }
  }, [hotelId, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim()) {
      notify('Choose a PDF and give it a title.', 'error');
      return;
    }
    if (file.type !== 'application/pdf') {
      notify('Downloads must be PDF files.', 'error');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('altText', title.trim());
      fd.append('folder', 'downloads');
      const up = await adminFetch<{ data: { fileUrl: string; size?: number } }>('/api/v1/media/upload', { method: 'POST', body: fd });
      await adminFetch(`/api/v1/admin/hotels/${hotelId}/downloads`, {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          fileUrl: up.data.fileUrl,
          fileSize: up.data.size ?? file.size,
          sortOrder: (items?.length || 0) + 1,
        }),
      });
      setFile(null);
      setTitle('');
      setDescription('');
      if (fileRef.current) fileRef.current.value = '';
      notify('Download added. It is live on the hotel page now.');
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const save = async (d: any, patch: any) => {
    try {
      await adminFetch(`/api/v1/admin/hotels/${hotelId}/downloads/${d.id}`, {
        method: 'PUT',
        body: JSON.stringify({ title: d.title, description: d.description, fileUrl: d.fileUrl, fileSize: d.fileSize, sortOrder: d.sortOrder, ...patch }),
      });
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const move = async (i: number, dir: -1 | 1) => {
    if (!items) return;
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    next.splice(j, 0, next.splice(i, 1)[0]);
    setItems(next);
    await Promise.all(next.map((d, k) => (d.sortOrder === k + 1 ? null : save(d, { sortOrder: k + 1 }))));
  };

  const remove = async (d: any) => {
    if (!window.confirm(`Remove “${d.title}” from the hotel page?`)) return;
    try {
      await adminFetch(`/api/v1/admin/hotels/${hotelId}/downloads/${d.id}`, { method: 'DELETE' });
      notify('Download removed.');
      load();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  if (!items) return <p className="adm-loading">Loading downloads…</p>;

  return (
    <div className="adm-stack">
      <p className="adm-hint">
        PDFs listed in the “Downloads” section of the hotel page (brochure, tariff card, menu, fact sheet). The section and its tab are hidden while this list is empty.
      </p>
      {canManage && (
        <form className="adm-upload" onSubmit={add}>
          <Field label="PDF file">
            <input ref={fileRef} type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </Field>
          <Field label="Title (required)">
            <input className="adm-input" value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Hotel brochure" />
          </Field>
          <Field label="Short note">
            <input className="adm-input" value={description} maxLength={255} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Rooms, dining and how to reach" />
          </Field>
          <button type="submit" className="adm-btn" disabled={!file || !title.trim() || busy}>
            {busy ? 'Uploading…' : 'Add download'}
          </button>
        </form>
      )}
      {items.length === 0 ? (
        <Empty>No downloads yet.</Empty>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Note</th>
                <th>File</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {items.map((d, i) => (
                <tr key={d.id}>
                  <td>
                    <strong>{d.title}</strong>
                  </td>
                  <td>{d.description || '—'}</td>
                  <td>
                    <a href={d.fileUrl} target="_blank" rel="noreferrer">
                      Open
                    </a>
                    {d.fileSize ? ` · ${Math.max(1, Math.round(d.fileSize / 1024))} KB` : ''}
                  </td>
                  <td>
                    {canManage && (
                      <div className="adm-inline">
                        <button type="button" className="adm-icon" aria-label={`Move ${d.title} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                          ↑
                        </button>
                        <button type="button" className="adm-icon" aria-label={`Move ${d.title} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                          ↓
                        </button>
                        <button type="button" className="adm-icon danger" aria-label={`Remove ${d.title}`} onClick={() => remove(d)}>
                          ×
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
