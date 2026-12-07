import React, { useEffect, useState } from 'react';
import { adminFetch, formatAdminCurrency } from '../AdminApi';
import { HOTEL_CATEGORIES } from '../../shared/constants/index';

function toSlug(v: string): string {
  return v.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// ============================================================================
// 4. HOTELS & PROPERTIES ADMINISTRATION (SECTION 13)
// ============================================================================
export function HotelsModule({ notify }: { notify: (msg: string) => void }) {
  const [hotels, setHotels] = useState<any[]>([]);
  const [destinations, setDestinations] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);

  const emptyHotel = {
    name: '',
    slug: '',
    destinationId: '',
    shortDescription: '',
    fullDescription: '',
    category: 'Heritage Palace',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    latitude: '',
    longitude: '',
    phone: '',
    whatsapp: '',
    email: '',
    checkInTime: '14:00',
    checkOutTime: '11:00',
    startingPrice: '14000',
    amenitiesText: 'Complimentary Wi-Fi, Fine Dining, Spa, Pool, Valet Parking',
    cancellationPolicy: 'Free cancellation up to 72 hours before check-in.',
    heroImageUrl: '/images/hero-udaipur-palace.jpg',
    heroImageAlt: '',
    featured: false,
    status: 'DRAFT',
    seoTitle: '',
    seoDescription: '',
    canonicalUrl: '',
  };

  const [form, setForm] = useState<any>(emptyHotel);

  const load = () => {
    adminFetch('/api/v1/admin/hotels').then((r) => setHotels(r.data || [])).catch(() => {});
    adminFetch('/api/v1/destinations').then((r) => setDestinations(r.data || [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const startEdit = (h: any) => {
    setEditing(h);
    setForm({
      name: h.name,
      slug: h.slug,
      destinationId: h.destinationId || '',
      shortDescription: h.shortDescription,
      fullDescription: h.fullDescription,
      category: h.category,
      address: h.address,
      city: h.city,
      state: h.state,
      postalCode: h.postalCode || '',
      country: h.country || 'India',
      latitude: h.latitude ?? '',
      longitude: h.longitude ?? '',
      phone: h.phone,
      whatsapp: h.whatsapp || '',
      email: h.email,
      checkInTime: h.checkInTime || '14:00',
      checkOutTime: h.checkOutTime || '11:00',
      startingPrice: h.startingPrice ?? '',
      amenitiesText: Array.isArray(h.amenities) ? h.amenities.join(', ') : '',
      cancellationPolicy: h.policies?.cancellation || 'Free cancellation up to 72 hours before check-in.',
      heroImageUrl: h.images?.[0]?.imageUrl || '/images/hero-udaipur-palace.jpg',
      heroImageAlt: h.images?.[0]?.altText || h.name,
      featured: Boolean(h.featured),
      status: h.status,
      seoTitle: h.seoTitle || '',
      seoDescription: h.seoDescription || '',
      canonicalUrl: h.canonicalUrl || '',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: form.name,
        slug: form.slug || toSlug(form.name),
        destinationId: form.destinationId || null,
        shortDescription: form.shortDescription,
        fullDescription: form.fullDescription,
        category: form.category,
        address: form.address,
        city: form.city,
        state: form.state,
        postalCode: form.postalCode || null,
        country: form.country || 'India',
        latitude: form.latitude !== '' ? Number(form.latitude) : null,
        longitude: form.longitude !== '' ? Number(form.longitude) : null,
        phone: form.phone,
        whatsapp: form.whatsapp || null,
        email: form.email,
        checkInTime: form.checkInTime,
        checkOutTime: form.checkOutTime,
        startingPrice: form.startingPrice !== '' ? Number(form.startingPrice) : null,
        amenities: String(form.amenitiesText)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        policies: {
          ...(editing?.policies || {}),
          cancellation: form.cancellationPolicy,
        },
        dining: editing?.dining || [],
        faqs: editing?.faqs || [],
        images: [
          {
            imageUrl: form.heroImageUrl,
            altText: form.heroImageAlt || form.name,
            imageType: 'HERO',
            sortOrder: 0,
          },
          ...(editing?.images?.slice(1) || []),
        ],
        featured: Boolean(form.featured),
        status: form.status,
        seoTitle: form.seoTitle || null,
        seoDescription: form.seoDescription || null,
        canonicalUrl: form.canonicalUrl || null,
      };

      if (editing?.id) {
        await adminFetch(`/api/v1/admin/hotels/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Property updated successfully.');
      } else {
        await adminFetch('/api/v1/admin/hotels', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('New hotel created.');
      }

      setEditing(null);
      setForm(emptyHotel);
      load();
    } catch (err: any) {
      notify(err.message);
    }
  };

  const changeStatus = async (id: string, status: string) => {
    try {
      await adminFetch(`/api/v1/admin/hotels/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      load();
      notify(`Hotel status set to ${status}.`);
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      {/* Create / Edit Form */}
      <form onSubmit={handleSave} className="card-terraa" style={{ padding: '28px', display: 'grid', gap: '14px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>
            {editing ? `Edit Property: ${editing.name}` : 'Create New Terraa Property'}
          </h3>
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm(emptyHotel);
              }}
              className="btn-outline"
              style={{ padding: '8px 14px', fontSize: '12px' }}
            >
              + New Property
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Hotel Name *</label>
            <input
              required
              className="input-terraa"
              value={form.name}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value, slug: editing ? form.slug : toSlug(e.target.value) })
              }
            />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>URL Slug *</label>
            <input required className="input-terraa" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Destination</label>
            <select className="input-terraa" value={form.destinationId} onChange={(e) => setForm({ ...form, destinationId: e.target.value })}>
              <option value="">Select Destination</option>
              {destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Property Category</label>
            <select className="input-terraa" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {HOTEL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Address *</label>
            <input required className="input-terraa" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>City *</label>
            <input required className="input-terraa" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>State *</label>
            <input required className="input-terraa" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Phone *</label>
            <input required className="input-terraa" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Property Email *</label>
            <input required type="email" className="input-terraa" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Short Summary *</label>
            <textarea required rows={2} className="input-terraa" value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Full Description *</label>
            <textarea required rows={2} className="input-terraa" value={form.fullDescription} onChange={(e) => setForm({ ...form, fullDescription: e.target.value })} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Primary Hero Image URL *</label>
            <input required className="input-terraa" value={form.heroImageUrl} onChange={(e) => setForm({ ...form, heroImageUrl: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Amenities (comma-separated)</label>
            <input className="input-terraa" value={form.amenitiesText} onChange={(e) => setForm({ ...form, amenitiesText: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Starting Price (INR)</label>
            <input type="number" className="input-terraa" value={form.startingPrice} onChange={(e) => setForm({ ...form, startingPrice: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Publication Status</label>
            <select className="input-terraa" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="DRAFT">DRAFT</option>
              <option value="PUBLISHED">PUBLISHED</option>
              <option value="UNPUBLISHED">UNPUBLISHED</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>SEO Title</label>
            <input className="input-terraa" value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} placeholder="Property SEO Meta Title" />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>SEO Meta Description</label>
            <input className="input-terraa" value={form.seoDescription} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} placeholder="Property SEO Meta Description" />
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600 }}>
          <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} />
          Feature on Homepage
        </label>

        <button type="submit" className="btn-primary" style={{ justifySelf: 'start' }}>
          {editing ? 'Save Property Changes' : 'Create Property'}
        </button>
      </form>

      {/* Portfolio Table */}
      <div className="card-terraa" style={{ padding: '22px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #DAD3C4', textAlign: 'left' }}>
              <th style={{ padding: '10px 8px' }}>Property</th>
              <th style={{ padding: '10px 8px' }}>Location</th>
              <th style={{ padding: '10px 8px' }}>Category</th>
              <th style={{ padding: '10px 8px' }}>Rooms / Bookings</th>
              <th style={{ padding: '10px 8px' }}>Status</th>
              <th style={{ padding: '10px 8px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {hotels.map((h) => (
              <tr key={h.id} style={{ borderBottom: '1px solid #E6E0D4' }}>
                <td style={{ padding: '10px 8px', fontWeight: 700 }}>{h.name}</td>
                <td style={{ padding: '10px 8px' }}>{h.city}, {h.state}</td>
                <td style={{ padding: '10px 8px' }}>{h.category}</td>
                <td style={{ padding: '10px 8px' }}>{h._count?.rooms ?? 0} rooms · {h._count?.bookings ?? 0} bookings</td>
                <td style={{ padding: '10px 8px', fontWeight: 700 }}>{h.status}</td>
                <td style={{ padding: '10px 8px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => startEdit(h)} className="btn-outline" style={{ padding: '5px 10px', fontSize: '11px' }}>
                    Edit
                  </button>
                  <a href={`/hotels/${h.slug}?preview=true`} target="_blank" rel="noreferrer" className="btn-outline" style={{ padding: '5px 10px', fontSize: '11px' }}>
                    Preview ↗
                  </a>
                  {h.status !== 'PUBLISHED' ? (
                    <button type="button" onClick={() => changeStatus(h.id, 'PUBLISHED')} className="btn-primary" style={{ padding: '5px 10px', fontSize: '11px' }}>
                      Publish
                    </button>
                  ) : (
                    <button type="button" onClick={() => changeStatus(h.id, 'UNPUBLISHED')} className="btn-outline" style={{ padding: '5px 10px', fontSize: '11px' }}>
                      Unpublish
                    </button>
                  )}
                  {h.status !== 'ARCHIVED' && (
                    <button type="button" onClick={() => changeStatus(h.id, 'ARCHIVED')} className="btn-outline" style={{ padding: '5px 10px', fontSize: '11px' }}>
                      Archive
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 5. ROOMS & INVENTORY CALENDAR MODULE (SECTION 14)
// ============================================================================
export function RoomsInventoryModule({ notify }: { notify: (msg: string) => void }) {
  const [hotels, setHotels] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [inventoryRows, setInventoryRows] = useState<any[]>([]);

  const today = new Date().toISOString().slice(0, 10);
  const twoWeeks = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const [roomForm, setRoomForm] = useState({
    hotelId: '',
    name: '',
    slug: '',
    description: '',
    roomSize: '450 sq. ft.',
    bedType: 'King Bed',
    maxAdults: 2,
    maxChildren: 1,
    maxOccupancy: 3,
    totalPhysicalRooms: 6,
    baseRate: 14500,
    defaultTaxPercent: 18,
    cancellationPolicy: 'Free cancellation up to 72 hours before arrival.',
    imageUrl: '/images/room-heritage-suite.jpg',
  });

  const [invBulk, setInvBulk] = useState({
    startDate: today,
    endDate: twoWeeks,
    totalRooms: 6,
    availableRooms: 6,
    stopSell: false,
  });

  const loadRooms = () => {
    adminFetch('/api/v1/admin/rooms').then((r) => {
      const list = r.data || [];
      setRooms(list);
      if (!selectedRoomId && list[0]) setSelectedRoomId(list[0].id);
    }).catch(() => {});
  };

  useEffect(() => {
    adminFetch('/api/v1/admin/hotels').then((r) => {
      const h = r.data || [];
      setHotels(h);
      if (h[0]) setRoomForm((f) => ({ ...f, hotelId: h[0].id }));
    }).catch(() => {});
    loadRooms();
  }, []);

  useEffect(() => {
    if (!selectedRoomId) return;
    adminFetch(`/api/v1/admin/inventory?roomId=${encodeURIComponent(selectedRoomId)}`)
      .then((r) => setInventoryRows(r.data || []))
      .catch(() => {});
  }, [selectedRoomId]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/v1/admin/rooms', {
        method: 'POST',
        body: JSON.stringify({
          ...roomForm,
          slug: roomForm.slug || toSlug(roomForm.name),
          mealPlans: ['CP', 'MAP'],
          amenities: ['King Bed', 'Rain Shower', 'Wi-Fi', 'Artisanal Minibar'],
          images: [{ imageUrl: roomForm.imageUrl, altText: roomForm.name, sortOrder: 0 }],
        }),
      });
      setRoomForm({ ...roomForm, name: '', slug: '', description: '' });
      loadRooms();
      notify('Room category created with 60-day initial calendar.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  const handleBulkInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId) return;
    try {
      await adminFetch('/api/v1/admin/inventory/bulk', {
        method: 'POST',
        body: JSON.stringify({ roomId: selectedRoomId, ...invBulk }),
      });
      const refreshed = await adminFetch(`/api/v1/admin/inventory?roomId=${encodeURIComponent(selectedRoomId)}`);
      setInventoryRows(refreshed.data || []);
      notify('Room inventory calendar updated.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      <form onSubmit={handleCreateRoom} className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '12px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>Add Room Category</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
          <select required className="input-terraa" value={roomForm.hotelId} onChange={(e) => setRoomForm({ ...roomForm, hotelId: e.target.value })}>
            <option value="">Select Property</option>
            {hotels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
          <input required className="input-terraa" placeholder="Room Category Name *" value={roomForm.name} onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value, slug: toSlug(e.target.value) })} />
          <input required className="input-terraa" placeholder="Size (e.g. 520 sq. ft.)" value={roomForm.roomSize} onChange={(e) => setRoomForm({ ...roomForm, roomSize: e.target.value })} />
          <input required className="input-terraa" placeholder="Bed Type" value={roomForm.bedType} onChange={(e) => setRoomForm({ ...roomForm, bedType: e.target.value })} />
          <input required type="number" min={1} className="input-terraa" placeholder="Base Rate (INR)" value={roomForm.baseRate} onChange={(e) => setRoomForm({ ...roomForm, baseRate: Number(e.target.value) })} />
          <input required type="number" min={1} className="input-terraa" placeholder="Physical Rooms" value={roomForm.totalPhysicalRooms} onChange={(e) => setRoomForm({ ...roomForm, totalPhysicalRooms: Number(e.target.value) })} />
        </div>
        <textarea required rows={2} className="input-terraa" placeholder="Room description..." value={roomForm.description} onChange={(e) => setRoomForm({ ...roomForm, description: e.target.value })} />
        <button type="submit" className="btn-primary" style={{ justifySelf: 'start' }}>Create Room Category</button>
      </form>

      {/* Calendar Inventory Control */}
      <div className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>Calendar Inventory Manager</h3>
          <select className="input-terraa" style={{ width: 'auto', minWidth: '280px' }} value={selectedRoomId} onChange={(e) => setSelectedRoomId(e.target.value)}>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>{r.hotel?.name} — {r.name}</option>
            ))}
          </select>
        </div>

        <form onSubmit={handleBulkInventory} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', alignItems: 'end', background: '#F4F0E8', padding: '16px' }}>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>Start Date</label>
            <input type="date" className="input-terraa" value={invBulk.startDate} onChange={(e) => setInvBulk({ ...invBulk, startDate: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>End Date</label>
            <input type="date" className="input-terraa" value={invBulk.endDate} onChange={(e) => setInvBulk({ ...invBulk, endDate: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>Total Rooms</label>
            <input type="number" min={0} className="input-terraa" value={invBulk.totalRooms} onChange={(e) => setInvBulk({ ...invBulk, totalRooms: Number(e.target.value) })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>Available</label>
            <input type="number" min={0} className="input-terraa" value={invBulk.availableRooms} onChange={(e) => setInvBulk({ ...invBulk, availableRooms: Number(e.target.value) })} />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, paddingBottom: '12px' }}>
            <input type="checkbox" checked={invBulk.stopSell} onChange={(e) => setInvBulk({ ...invBulk, stopSell: e.target.checked })} />
            Stop Sell
          </label>
          <button type="submit" className="btn-primary">Update Dates</button>
        </form>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '8px' }}>
          {inventoryRows.slice(0, 21).map((row) => (
            <div
              key={row.id}
              style={{
                padding: '10px',
                border: '1px solid #E2DBCD',
                background: row.stopSell || row.availableRooms === 0 ? '#FCE8E6' : '#FFFFFF',
                fontSize: '12px',
              }}
            >
              <strong>{String(row.inventoryDate).slice(0, 10)}</strong>
              <div>Avail: <strong>{row.availableRooms}</strong> / {row.totalRooms}</div>
              <div style={{ color: '#6B6B63' }}>Held: {row.reservedRooms}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 6. RATE MANAGEMENT MODULE
// ============================================================================
export function RateManagementModule({ notify }: { notify: (msg: string) => void }) {
  const [rooms, setRooms] = useState<any[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [rates, setRates] = useState<any[]>([]);

  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    startDate: today,
    endDate: nextMonth,
    basePrice: 15500,
    taxPercent: 18,
    extraAdultPrice: 2500,
    mealPlan: 'CP',
    ratePlan: 'STANDARD',
    seasonName: 'Peak Season Tariff',
    cancellationPolicy: 'Free cancellation up to 72 hours prior to arrival.',
  });

  useEffect(() => {
    adminFetch('/api/v1/admin/rooms').then((r) => {
      const list = r.data || [];
      setRooms(list);
      if (list[0]) setSelectedRoomId(list[0].id);
    }).catch(() => {});
  }, []);

  const loadRates = (rmId: string) => {
    if (!rmId) return;
    adminFetch(`/api/v1/admin/rates?roomId=${encodeURIComponent(rmId)}`)
      .then((r) => setRates(r.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadRates(selectedRoomId);
  }, [selectedRoomId]);

  const handleBulkRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId) return;
    try {
      await adminFetch('/api/v1/admin/rates/bulk', {
        method: 'POST',
        body: JSON.stringify({ roomId: selectedRoomId, ...form }),
      });
      loadRates(selectedRoomId);
      notify('Seasonal tariffs updated.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>Seasonal &amp; Meal-Plan Rate Calendar</h3>
        <select className="input-terraa" style={{ width: 'auto', minWidth: '280px' }} value={selectedRoomId} onChange={(e) => setSelectedRoomId(e.target.value)}>
          {rooms.map((r) => <option key={r.id} value={r.id}>{r.hotel?.name} — {r.name}</option>)}
        </select>
      </div>

      <form onSubmit={handleBulkRate} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', alignItems: 'end', background: '#F4F0E8', padding: '16px' }}>
        <div>
          <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>From</label>
          <input type="date" className="input-terraa" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
        </div>
        <div>
          <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>To</label>
          <input type="date" className="input-terraa" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
        </div>
        <div>
          <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>Meal Plan</label>
          <select className="input-terraa" value={form.mealPlan} onChange={(e) => setForm({ ...form, mealPlan: e.target.value })}>
            <option value="CP">CP (Breakfast)</option>
            <option value="MAP">MAP (Half Board)</option>
            <option value="AP">AP (All Meals)</option>
            <option value="EP">EP (Room Only)</option>
          </select>
        </div>
        <div>
          <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>Base Price (INR)</label>
          <input type="number" min={100} className="input-terraa" value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: Number(e.target.value) })} />
        </div>
        <div>
          <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>GST %</label>
          <input type="number" min={0} max={28} className="input-terraa" value={form.taxPercent} onChange={(e) => setForm({ ...form, taxPercent: Number(e.target.value) })} />
        </div>
        <button type="submit" className="btn-primary">Save Tariffs</button>
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: '8px' }}>
        {rates.slice(0, 21).map((rt) => (
          <div key={rt.id} style={{ padding: '10px', border: '1px solid #E2DBCD', fontSize: '12px' }}>
            <strong>{String(rt.date).slice(0, 10)}</strong> ({rt.mealPlan})
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#172A20' }}>{formatAdminCurrency(rt.basePrice)}</div>
            <div style={{ color: '#6B6B63' }}>+ {formatAdminCurrency(rt.taxes)} tax</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 7. DESTINATIONS MODULE
// ============================================================================
export function DestinationsModule({ notify }: { notify: (msg: string) => void }) {
  const [list, setList] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    name: '',
    slug: '',
    state: '',
    shortDescription: '',
    description: '',
    heroImage: '/images/hero-udaipur-palace.jpg',
    status: 'PUBLISHED',
    seoTitle: '',
    seoDescription: '',
  });

  const load = () => {
    adminFetch('/api/v1/admin/destinations').then((r) => setList(r.data || [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        slug: form.slug || toSlug(form.name),
        featured: true,
        attractions: editing?.attractions || [],
        travelInfo: editing?.travelInfo || {},
        faqs: editing?.faqs || [],
      };
      if (editing?.id) {
        await adminFetch(`/api/v1/admin/destinations/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await adminFetch('/api/v1/admin/destinations', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setEditing(null);
      setForm({ name: '', slug: '', state: '', shortDescription: '', description: '', heroImage: '/images/hero-udaipur-palace.jpg', status: 'PUBLISHED', seoTitle: '', seoDescription: '' });
      load();
      notify('Destination saved.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <form onSubmit={handleSave} className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '12px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>
          {editing ? `Edit Destination: ${editing.name}` : 'Create Destination'}
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          <input required className="input-terraa" placeholder="Destination Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: editing ? form.slug : toSlug(e.target.value) })} />
          <input required className="input-terraa" placeholder="Slug *" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          <input className="input-terraa" placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          <input required className="input-terraa" placeholder="Hero Image URL" value={form.heroImage} onChange={(e) => setForm({ ...form, heroImage: e.target.value })} />
          <select className="input-terraa" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="PUBLISHED">PUBLISHED</option>
            <option value="DRAFT">DRAFT</option>
          </select>
        </div>
        <input className="input-terraa" placeholder="Short Summary" value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} />
        <textarea required rows={3} className="input-terraa" placeholder="Destination editorial overview (minimum 20 chars) *" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <button type="submit" className="btn-primary" style={{ justifySelf: 'start' }}>Save Destination</button>
      </form>

      <div className="card-terraa" style={{ padding: '20px' }}>
        <div style={{ display: 'grid', gap: '10px' }}>
          {list.map((d) => (
            <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '10px', borderBottom: '1px solid #E6E0D4' }}>
              <div>
                <strong>{d.name}</strong> ({d.state}) — <span style={{ fontSize: '12px', color: '#6B6B63' }}>/destinations/{d.slug} · {d.status}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditing(d);
                  setForm({
                    name: d.name,
                    slug: d.slug,
                    state: d.state || '',
                    shortDescription: d.shortDescription || '',
                    description: d.description,
                    heroImage: d.heroImage,
                    status: d.status,
                    seoTitle: d.seoTitle || '',
                    seoDescription: d.seoDescription || '',
                  });
                }}
                className="btn-outline"
                style={{ padding: '6px 12px', fontSize: '11px' }}
              >
                Edit
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 8. OFFERS & EXPERIENCES MODULE (SECTION 19)
// ============================================================================
export function OffersExperiencesModule({ notify }: { notify: (msg: string) => void }) {
  const [offers, setOffers] = useState<any[]>([]);
  const [experiences, setExperiences] = useState<any[]>([]);
  const [hotels, setHotels] = useState<any[]>([]);

  const today = new Date().toISOString().slice(0, 10);
  const future = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);

  const [offerForm, setOfferForm] = useState({
    title: '',
    slug: '',
    promoCode: '',
    discountType: 'PERCENTAGE',
    discountValue: 15,
    minNights: 2,
    startDate: today,
    endDate: future,
    image: '/images/hero-goa-coast.jpg',
    description: '',
    terms: 'Valid on direct website bookings.',
    status: 'PUBLISHED',
  });

  const [expForm, setExpForm] = useState({
    title: '',
    slug: '',
    category: 'Culinary & Heritage',
    hotelId: '',
    shortDescription: '',
    description: '',
    image: '/images/exp-royal-dining.jpg',
    duration: '2 Hours',
    priceIndication: '₹3,500 per guest',
    status: 'PUBLISHED',
  });

  const load = () => {
    adminFetch('/api/v1/admin/offers').then((r) => setOffers(r.data || [])).catch(() => {});
    adminFetch('/api/v1/admin/experiences').then((r) => setExperiences(r.data || [])).catch(() => {});
    adminFetch('/api/v1/admin/hotels').then((r) => setHotels(r.data || [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const saveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/v1/admin/offers', {
        method: 'POST',
        body: JSON.stringify({
          ...offerForm,
          slug: offerForm.slug || toSlug(offerForm.title),
          applicableHotels: [],
          featured: true,
        }),
      });
      setOfferForm({ ...offerForm, title: '', slug: '', promoCode: '', description: '' });
      load();
      notify('Offer published.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  const saveExperience = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/v1/admin/experiences', {
        method: 'POST',
        body: JSON.stringify({
          ...expForm,
          slug: expForm.slug || toSlug(expForm.title),
          featured: true,
        }),
      });
      setExpForm({ ...expForm, title: '', slug: '', shortDescription: '', description: '' });
      load();
      notify('Experience created.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      <form onSubmit={saveOffer} className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '12px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>Create Promotional Offer</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
          <input required className="input-terraa" placeholder="Offer Title *" value={offerForm.title} onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value, slug: toSlug(e.target.value) })} />
          <input className="input-terraa" placeholder="Promo Code (e.g. WINTER15)" value={offerForm.promoCode} onChange={(e) => setOfferForm({ ...offerForm, promoCode: e.target.value.toUpperCase() })} />
          <select className="input-terraa" value={offerForm.discountType} onChange={(e) => setOfferForm({ ...offerForm, discountType: e.target.value })}>
            <option value="PERCENTAGE">Percentage (%)</option>
            <option value="FIXED_AMOUNT">Fixed Amount (INR)</option>
          </select>
          <input type="number" className="input-terraa" placeholder="Discount Value" value={offerForm.discountValue} onChange={(e) => setOfferForm({ ...offerForm, discountValue: Number(e.target.value) })} />
          <input type="date" className="input-terraa" value={offerForm.startDate} onChange={(e) => setOfferForm({ ...offerForm, startDate: e.target.value })} />
          <input type="date" className="input-terraa" value={offerForm.endDate} onChange={(e) => setOfferForm({ ...offerForm, endDate: e.target.value })} />
        </div>
        <textarea required rows={2} className="input-terraa" placeholder="Offer description *" value={offerForm.description} onChange={(e) => setOfferForm({ ...offerForm, description: e.target.value })} />
        <button type="submit" className="btn-primary" style={{ justifySelf: 'start' }}>Save Offer</button>

        <div style={{ marginTop: '10px', fontSize: '13px' }}>
          {offers.map((o) => (
            <div key={o.id} style={{ padding: '8px 0', borderBottom: '1px solid #E6E0D4' }}>
              <strong>{o.title}</strong> {o.promoCode ? `(Code: ${o.promoCode})` : ''} — {o.status}
            </div>
          ))}
        </div>
      </form>

      <form onSubmit={saveExperience} className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '12px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>Create Signature Experience</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
          <input required className="input-terraa" placeholder="Experience Title *" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value, slug: toSlug(e.target.value) })} />
          <input required className="input-terraa" placeholder="Category" value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} />
          <select className="input-terraa" value={expForm.hotelId} onChange={(e) => setExpForm({ ...expForm, hotelId: e.target.value })}>
            <option value="">All Properties</option>
            {hotels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
          <input className="input-terraa" placeholder="Duration" value={expForm.duration} onChange={(e) => setExpForm({ ...expForm, duration: e.target.value })} />
        </div>
        <input required className="input-terraa" placeholder="Short summary *" value={expForm.shortDescription} onChange={(e) => setExpForm({ ...expForm, shortDescription: e.target.value })} />
        <textarea required rows={2} className="input-terraa" placeholder="Full experience description *" value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} />
        <button type="submit" className="btn-primary" style={{ justifySelf: 'start' }}>Save Experience</button>

        <div style={{ marginTop: '10px', fontSize: '13px' }}>
          {experiences.map((ex) => (
            <div key={ex.id} style={{ padding: '8px 0', borderBottom: '1px solid #E6E0D4' }}>
              <strong>{ex.title}</strong> ({ex.category}) — {ex.hotel?.name || 'Portfolio-wide'}
            </div>
          ))}
        </div>
      </form>
    </div>
  );
}
