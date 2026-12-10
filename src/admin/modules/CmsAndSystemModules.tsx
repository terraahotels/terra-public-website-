import React, { useEffect, useState } from 'react';
import { adminFetch, formatAdminCurrency } from '../AdminApi';

function toSlug(v: string): string {
  return v.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// ============================================================================
// 9. BLOG MANAGER MODULE (SECTION 16)
// ============================================================================
export function BlogManagerModule({ notify }: { notify: (msg: string) => void }) {
  const [posts, setPosts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [editing, setEditing] = useState<any>(null);

  const emptyForm = {
    title: '',
    slug: '',
    excerpt: '',
    content: '<p>Write your destination story here...</p>',
    featuredImage: '/images/mood-hero-manali-peaks.jpg',
    featuredImageAlt: '',
    authorName: 'Terraa Editorial',
    categoryId: '',
    tagsText: 'Himachal',
    readingTimeMinutes: 5,
    featured: false,
    status: 'DRAFT',
    publishAt: '',
    seoTitle: '',
    seoDescription: '',
    canonicalUrl: '',
    focusKeyword: '',
    ogImage: '',
    noIndex: false,
  };
  const [form, setForm] = useState<any>(emptyForm);

  const load = () => {
    adminFetch('/api/v1/admin/blogs').then((r) => {
      setPosts(r.data || []);
      setCategories(r.categories || []);
    }).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        slug: form.slug || toSlug(form.title),
        categoryId: form.categoryId || null,
        tags: String(form.tagsText).split(',').map((t) => t.trim()).filter(Boolean),
        publishAt: form.publishAt || null,
      };
      if (editing?.id) {
        await adminFetch(`/api/v1/admin/blogs/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await adminFetch('/api/v1/admin/blogs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setEditing(null);
      setForm(emptyForm);
      load();
      notify('Blog article saved.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  const deleteDraft = async (id: string) => {
    try {
      await adminFetch(`/api/v1/admin/blogs/${id}`, { method: 'DELETE' });
      load();
      notify('Draft deleted.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      <form onSubmit={handleSave} className="card-terraa" style={{ padding: '26px', display: 'grid', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>
            {editing ? `Edit Article: ${editing.title}` : 'Compose Journal Article'}
          </h3>
          {editing && (
            <button type="button" onClick={() => { setEditing(null); setForm(emptyForm); }} className="btn-outline" style={{ padding: '6px 12px' }}>
              + New Article
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
          <input required className="input-terraa" placeholder="Article Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value, slug: editing ? form.slug : toSlug(e.target.value) })} />
          <input required className="input-terraa" placeholder="URL Slug *" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          <select className="input-terraa" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
            <option value="">Select Category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input className="input-terraa" placeholder="Author Name" value={form.authorName} onChange={(e) => setForm({ ...form, authorName: e.target.value })} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
          <input required className="input-terraa" placeholder="Featured Image URL *" value={form.featuredImage} onChange={(e) => setForm({ ...form, featuredImage: e.target.value })} />
          <input className="input-terraa" placeholder="Image Alt Text" value={form.featuredImageAlt} onChange={(e) => setForm({ ...form, featuredImageAlt: e.target.value })} />
          <select className="input-terraa" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="DRAFT">Save as Draft</option>
            <option value="SCHEDULED">Schedule Publication</option>
            <option value="PUBLISHED">Publish Immediately</option>
          </select>
          {form.status === 'SCHEDULED' && (
            <input type="datetime-local" required className="input-terraa" value={form.publishAt} onChange={(e) => setForm({ ...form, publishAt: e.target.value })} />
          )}
        </div>

        <textarea required rows={2} className="input-terraa" placeholder="Excerpt (2-3 sentences) *" value={form.excerpt} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} />
        <textarea required rows={6} className="input-terraa" placeholder="Article HTML / Rich Content *" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', background: '#F4F0E8', padding: '14px' }}>
          <input className="input-terraa" placeholder="SEO Meta Title" value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} />
          <input className="input-terraa" placeholder="SEO Meta Description" value={form.seoDescription} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} />
          <input className="input-terraa" placeholder="Focus Keyword" value={form.focusKeyword} onChange={(e) => setForm({ ...form, focusKeyword: e.target.value })} />
          <input className="input-terraa" placeholder="Tags (comma-separated)" value={form.tagsText} onChange={(e) => setForm({ ...form, tagsText: e.target.value })} />
        </div>

        <button type="submit" className="btn-primary" style={{ justifySelf: 'start' }}>
          {editing ? 'Update Article' : 'Save Article'}
        </button>
      </form>

      <div className="card-terraa" style={{ padding: '22px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #DAD3C4', textAlign: 'left' }}>
              <th style={{ padding: '10px 8px' }}>Title</th>
              <th style={{ padding: '10px 8px' }}>Category</th>
              <th style={{ padding: '10px 8px' }}>Status</th>
              <th style={{ padding: '10px 8px' }}>Views</th>
              <th style={{ padding: '10px 8px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {posts.map((p) => (
              <tr key={p.id} style={{ borderBottom: '1px solid #E6E0D4' }}>
                <td style={{ padding: '10px 8px', fontWeight: 700 }}>{p.title}</td>
                <td style={{ padding: '10px 8px' }}>{p.category?.name || 'Uncategorized'}</td>
                <td style={{ padding: '10px 8px', fontWeight: 700 }}>{p.status}</td>
                <td style={{ padding: '10px 8px' }}>{p.viewCount}</td>
                <td style={{ padding: '10px 8px', display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(p);
                      setForm({
                        title: p.title,
                        slug: p.slug,
                        excerpt: p.excerpt,
                        content: p.content,
                        featuredImage: p.featuredImage,
                        featuredImageAlt: p.featuredImageAlt || '',
                        authorName: p.authorName,
                        categoryId: p.categoryId || '',
                        tagsText: Array.isArray(p.tags) ? p.tags.join(', ') : '',
                        readingTimeMinutes: p.readingTimeMinutes || 5,
                        featured: Boolean(p.featured),
                        status: p.status,
                        publishAt: p.publishAt ? String(p.publishAt).slice(0, 16) : '',
                        seoTitle: p.seoTitle || '',
                        seoDescription: p.seoDescription || '',
                        canonicalUrl: p.canonicalUrl || '',
                        focusKeyword: p.focusKeyword || '',
                        ogImage: p.ogImage || '',
                        noIndex: Boolean(p.noIndex),
                      });
                    }}
                    className="btn-outline"
                    style={{ padding: '5px 10px', fontSize: '11px' }}
                  >
                    Edit
                  </button>
                  <a href={`/blogs/${p.slug}?preview=true`} target="_blank" rel="noreferrer" className="btn-outline" style={{ padding: '5px 10px', fontSize: '11px' }}>
                    Preview ↗
                  </a>
                  {p.status === 'DRAFT' && (
                    <button type="button" onClick={() => deleteDraft(p.id)} className="btn-outline" style={{ padding: '5px 10px', fontSize: '11px', color: '#9E2A2B' }}>
                      Delete Draft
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
// 10. PAGES & WEBSITE CONTENT MANAGER (SECTION 17 — DRAFT, PREVIEW & PUBLISH)
// ============================================================================
export function PagesContentModule({ notify }: { notify: (msg: string) => void }) {
  const [pages, setPages] = useState<any[]>([]);
  const [selectedSlug, setSelectedSlug] = useState('home');
  const [title, setTitle] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [jsonContent, setJsonContent] = useState('{}');

  const load = () => {
    adminFetch('/api/v1/admin/cms-pages').then((res) => {
      const list = res.pages || [];
      setPages(list);
      const current = list.find((p: any) => p.slug === selectedSlug) || list[0];
      if (current) {
        setTitle(current.title);
        setSeoTitle(current.seoTitle || '');
        setSeoDescription(current.seoDescription || '');
        setJsonContent(JSON.stringify(current.draftContent || current.content || {}, null, 2));
      }
    }).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [selectedSlug]);

  const saveCms = async (action: 'save_draft' | 'publish') => {
    try {
      const parsed = JSON.parse(jsonContent);
      await adminFetch(`/api/v1/admin/cms-pages/${selectedSlug}`, {
        method: 'PUT',
        body: JSON.stringify({
          title,
          seoTitle,
          seoDescription,
          content: parsed,
          action,
        }),
      });
      load();
      notify(action === 'save_draft' ? 'Draft saved for preview.' : 'CMS page published live!');
    } catch (err: any) {
      notify(err.message || 'Invalid JSON structure.');
    }
  };

  return (
    <div className="card-terraa" style={{ padding: '26px', display: 'grid', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>Website CMS &amp; Homepage Section Manager</h3>
        <select className="input-terraa" style={{ width: 'auto', minWidth: '240px' }} value={selectedSlug} onChange={(e) => setSelectedSlug(e.target.value)}>
          {pages.map((p) => (
            <option key={p.slug} value={p.slug}>{p.title} (/{p.slug === 'home' ? '' : p.slug})</option>
          ))}
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
        <input className="input-terraa" placeholder="Page Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="input-terraa" placeholder="SEO Meta Title" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} />
        <input className="input-terraa" placeholder="SEO Meta Description" value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} />
      </div>

      <div>
        <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>
          Structured Section Content (Hero Slides, Headings, Featured Sections, Newsletter, Legal Copy)
        </label>
        <textarea
          rows={16}
          className="input-terraa"
          style={{ fontFamily: 'ui-monospace, monospace', fontSize: '12px' }}
          value={jsonContent}
          onChange={(e) => setJsonContent(e.target.value)}
        />
      </div>

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => saveCms('publish')} className="btn-primary">
          Publish Live
        </button>
        <button type="button" onClick={() => saveCms('save_draft')} className="btn-outline">
          Save Draft
        </button>
        <a
          href={selectedSlug === 'home' ? '/?draft=true' : `/${selectedSlug}?draft=true`}
          target="_blank"
          rel="noreferrer"
          className="btn-outline"
        >
          Preview Draft ↗
        </a>
      </div>
    </div>
  );
}

// ============================================================================
// 11. MEDIA LIBRARY MODULE (SECTION 23)
// ============================================================================
export function MediaLibraryModule({ notify }: { notify: (msg: string) => void }) {
  const [items, setItems] = useState<any[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [altText, setAltText] = useState('');
  const [folder, setFolder] = useState('hotels');
  const [uploading, setUploading] = useState(false);

  const load = () => {
    adminFetch('/api/v1/media').then((r) => setItems(r.data || [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('altText', altText);
      fd.append('folder', folder);
      await adminFetch('/api/v1/media/upload', { method: 'POST', body: fd });
      setFile(null);
      setAltText('');
      load();
      notify('Media uploaded & optimized.');
    } catch (err: any) {
      notify(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await adminFetch(`/api/v1/media/${id}`, { method: 'DELETE' });
      load();
      notify('Media asset removed.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <form onSubmit={handleUpload} className="card-terraa" style={{ padding: '24px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px', alignItems: 'end' }}>
        <div>
          <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Select File (JPEG/PNG/WebP/SVG/PDF)</label>
          <input type="file" required onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </div>
        <div>
          <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Alt Text</label>
          <input className="input-terraa" value={altText} onChange={(e) => setAltText(e.target.value)} placeholder="Descriptive image alt text" />
        </div>
        <div>
          <label className="lbl" style={{ display: 'block', marginBottom: '6px' }}>Folder</label>
          <select className="input-terraa" value={folder} onChange={(e) => setFolder(e.target.value)}>
            <option value="hotels">hotels</option>
            <option value="rooms">rooms</option>
            <option value="blogs">blogs</option>
            <option value="destinations">destinations</option>
          </select>
        </div>
        <button type="submit" disabled={uploading} className="btn-primary">
          {uploading ? 'Uploading...' : 'Upload Asset'}
        </button>
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '16px' }}>
        {items.map((m) => (
          <div key={m.id} className="card-terraa" style={{ padding: '12px', fontSize: '12px' }}>
            <div style={{ height: '130px', background: '#F4F0E8', marginBottom: '8px', overflow: 'hidden' }}>
              {m.mimeType?.startsWith('image/') ? (
                <img className="img" src={m.fileUrl} alt={m.altText} />
              ) : (
                <div style={{ padding: '20px' }}>{m.mimeType}</div>
              )}
            </div>
            <div style={{ fontWeight: 700, wordBreak: 'break-all', marginBottom: '6px' }}>{m.fileUrl}</div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(m.fileUrl);
                  notify('Copied URL to clipboard.');
                }}
                className="btn-outline"
                style={{ padding: '4px 8px', fontSize: '11px' }}
              >
                Copy URL
              </button>
              <button type="button" onClick={() => handleDelete(m.id)} className="btn-outline" style={{ padding: '4px 8px', fontSize: '11px', color: '#9E2A2B' }}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 12. CONTACT DETAILS MODULE (SECTION 18)
// ============================================================================
export function ContactDetailsModule({ notify }: { notify: (msg: string) => void }) {
  const [corporate, setCorporate] = useState<any>({
    companyName: '',
    corporatePhone: '',
    supportPhone: '',
    whatsapp: '',
    email: '',
    reservationsEmail: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
    officeTimings: '',
    googleMapsUrl: '',
    gstNumber: '',
    bankAccountName: '',
    bankAccountNumber: '',
    bankAccountType: '',
    bankName: '',
    bankBranch: '',
    bankIfsc: '',
    socialLinks: { instagram: '', facebook: '', youtube: '', linkedin: '' },
  });
  const [properties, setProperties] = useState<any[]>([]);
  const field = (key: string, label: string, opts: { type?: string; required?: boolean; placeholder?: string } = {}) => (
    <div>
      <label className="lbl" htmlFor={`cs-${key}`} style={{ display: 'block', marginBottom: '4px' }}>
        {label}
        {opts.required ? ' *' : ''}
      </label>
      <input
        id={`cs-${key}`}
        type={opts.type || 'text'}
        required={opts.required}
        placeholder={opts.placeholder}
        className="input-terraa"
        value={corporate[key] || ''}
        onChange={(e) => setCorporate({ ...corporate, [key]: e.target.value })}
      />
    </div>
  );

  useEffect(() => {
    adminFetch('/api/v1/contact-settings').then((res) => {
      if (res.data?.corporate) setCorporate(res.data.corporate);
      setProperties(res.data?.properties || []);
    }).catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/v1/admin/contact-settings', {
        method: 'PUT',
        body: JSON.stringify(corporate),
      });
      notify('Corporate contact settings updated across website header/footer/contact page.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      <form onSubmit={handleSave} className="card-terraa" style={{ padding: '26px', display: 'grid', gap: '14px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>Corporate Contact Details</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>Company Name *</label>
            <input required className="input-terraa" value={corporate.companyName || ''} onChange={(e) => setCorporate({ ...corporate, companyName: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>Corporate Phone *</label>
            <input required className="input-terraa" value={corporate.corporatePhone || ''} onChange={(e) => setCorporate({ ...corporate, corporatePhone: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>Support Phone</label>
            <input className="input-terraa" value={corporate.supportPhone || ''} onChange={(e) => setCorporate({ ...corporate, supportPhone: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>WhatsApp</label>
            <input className="input-terraa" value={corporate.whatsapp || ''} onChange={(e) => setCorporate({ ...corporate, whatsapp: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>Corporate Email *</label>
            <input required type="email" className="input-terraa" value={corporate.email || ''} onChange={(e) => setCorporate({ ...corporate, email: e.target.value })} />
          </div>
          <div>
            <label className="lbl" style={{ display: 'block', marginBottom: '4px' }}>Office Timings</label>
            <input className="input-terraa" value={corporate.officeTimings || ''} onChange={(e) => setCorporate({ ...corporate, officeTimings: e.target.value })} />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
          {field('reservationsEmail', 'Reservations Email', { type: 'email' })}
          {field('googleMapsUrl', 'Google Maps Link', { type: 'url', placeholder: 'https://maps.google.com/…' })}
          {field('gstNumber', 'GST Number', { placeholder: 'e.g. 02ABACA2586K1ZS' })}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '12px' }}>
          <input required className="input-terraa" aria-label="Corporate address" placeholder="Corporate Address *" value={corporate.address || ''} onChange={(e) => setCorporate({ ...corporate, address: e.target.value })} />
          <input className="input-terraa" aria-label="City" placeholder="City" value={corporate.city || ''} onChange={(e) => setCorporate({ ...corporate, city: e.target.value })} />
          <input className="input-terraa" aria-label="State" placeholder="State" value={corporate.state || ''} onChange={(e) => setCorporate({ ...corporate, state: e.target.value })} />
          <input className="input-terraa" aria-label="Postal code" placeholder="Postal Code" value={corporate.postalCode || ''} onChange={(e) => setCorporate({ ...corporate, postalCode: e.target.value })} />
        </div>

        <h4 className="serif" style={{ margin: '12px 0 0', fontSize: '20px' }}>Bank transfer details</h4>
        <p style={{ margin: 0, fontSize: '13px', color: '#6B6B63' }}>
          Shown on the Contact page in the “Pay by bank transfer” card. The card is hidden until the account number and IFSC are both filled in. Double-check every digit before saving.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
          {field('bankAccountName', 'Account Name')}
          {field('bankAccountNumber', 'Account Number')}
          {field('bankAccountType', 'Account Type', { placeholder: 'Current' })}
          {field('bankName', 'Bank')}
          {field('bankBranch', 'Branch')}
          {field('bankIfsc', 'IFSC')}
        </div>
        <button type="submit" className="btn-primary" style={{ justifySelf: 'start' }}>Save Corporate Contacts</button>
      </form>

      <div className="card-terraa" style={{ padding: '24px' }}>
        <h3 className="serif" style={{ margin: '0 0 12px', fontSize: '26px' }}>Individual Property Contact Directory</h3>
        <p style={{ margin: '0 0 14px', fontSize: '13px', color: '#6B6B63' }}>
          Property-level phone numbers and emails are managed per property inside Hotels &amp; Properties.
        </p>
        {properties.map((p) => (
          <div key={p.id} style={{ padding: '8px 0', borderBottom: '1px solid #E6E0D4', fontSize: '13px' }}>
            <strong>{p.name}</strong> ({p.city}) — {p.phone} · {p.email}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 13. REVIEWS MODERATION MODULE
// ============================================================================
export function ReviewsModule({ notify }: { notify: (msg: string) => void }) {
  const [reviews, setReviews] = useState<any[]>([]);
  const [hotels, setHotels] = useState<any[]>([]);
  const [form, setForm] = useState({
    hotelId: '',
    guestName: '',
    guestLocation: '',
    stayDate: 'November 2026',
    rating: 5,
    review: '',
    verified: true,
    featuredOnHome: true,
    status: 'PUBLISHED',
  });

  const load = () => {
    adminFetch('/api/v1/admin/reviews').then((r) => setReviews(r.data || [])).catch(() => {});
    adminFetch('/api/v1/admin/hotels').then((r) => setHotels(r.data || [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const createReview = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminFetch('/api/v1/admin/reviews', { method: 'POST', body: JSON.stringify(form) });
    setForm({ ...form, guestName: '', review: '' });
    load();
    notify('Verified guest review recorded.');
  };

  const toggleReview = async (id: string, patch: Record<string, any>) => {
    await adminFetch(`/api/v1/admin/reviews/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    load();
    notify('Review updated.');
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <form onSubmit={createReview} className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '12px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '26px' }}>Record Verified Resident Review</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
          <select className="input-terraa" value={form.hotelId} onChange={(e) => setForm({ ...form, hotelId: e.target.value })}>
            <option value="">Portfolio Review</option>
            {hotels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
          <input required className="input-terraa" placeholder="Guest Name *" value={form.guestName} onChange={(e) => setForm({ ...form, guestName: e.target.value })} />
          <input className="input-terraa" placeholder="City" value={form.guestLocation} onChange={(e) => setForm({ ...form, guestLocation: e.target.value })} />
          <select className="input-terraa" value={form.rating} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} Stars</option>)}
          </select>
        </div>
        <textarea required rows={2} className="input-terraa" placeholder="Guest review text *" value={form.review} onChange={(e) => setForm({ ...form, review: e.target.value })} />
        <button type="submit" className="btn-primary" style={{ justifySelf: 'start' }}>Save Verified Review</button>
      </form>

      <div className="card-terraa" style={{ padding: '20px' }}>
        {reviews.map((r) => (
          <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '12px 0', borderBottom: '1px solid #E6E0D4', fontSize: '13px' }}>
            <div>
              <strong>{r.guestName}</strong> ({r.rating}★) — {r.hotel?.name || 'General'} · <em>{r.status}</em> {r.verified ? '· Verified' : '· Unverified'}
              <div style={{ color: '#4A4B44' }}>{r.review}</div>
            </div>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button type="button" onClick={() => toggleReview(r.id, { verified: !r.verified })} className="btn-outline" style={{ padding: '5px 10px', fontSize: '11px' }}>
                {r.verified ? 'Unverify' : 'Verify'}
              </button>
              <button
                type="button"
                onClick={() => toggleReview(r.id, { status: r.status === 'PUBLISHED' ? 'HIDDEN' : 'PUBLISHED' })}
                className="btn-outline"
                style={{ padding: '5px 10px', fontSize: '11px' }}
              >
                {r.status === 'PUBLISHED' ? 'Hide' : 'Publish'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 14. REPORTS & ANALYTICS MODULE (SECTION 25)
// ============================================================================
export function ReportsAnalyticsModule() {
  const [report, setReport] = useState<any>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    const qs = new URLSearchParams();
    if (startDate) qs.set('startDate', startDate);
    if (endDate) qs.set('endDate', endDate);
    adminFetch(`/api/v1/admin/reports?${qs.toString()}`)
      .then((res) => setReport(res.data))
      .catch(() => {});
  }, [startDate, endDate]);

  const s = report?.summary || {};

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <div className="card-terraa" style={{ padding: '20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <input type="date" className="input-terraa" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <span>to</span>
          <input type="date" className="input-terraa" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <a href="/api/v1/admin/reports/export.csv" className="btn-primary" style={{ padding: '10px 16px', fontSize: '12px' }}>
          Export Property Report CSV
        </a>
      </div>

      {/* Strictly Separated Financial & Conversion Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
        <div className="card-terraa" style={{ padding: '20px' }}>
          <p className="lbl">CONFIRMED PAID REVENUE</p>
          <strong className="serif" style={{ fontSize: '32px', color: '#172A20' }}>{formatAdminCurrency(s.confirmedBookingRevenue)}</strong>
        </div>
        <div className="card-terraa" style={{ padding: '20px' }}>
          <p className="lbl">PENDING CHECKOUT PAYMENTS</p>
          <strong className="serif" style={{ fontSize: '32px', color: '#7F6432' }}>{formatAdminCurrency(s.pendingPaymentValue)}</strong>
        </div>
        <div className="card-terraa" style={{ padding: '20px' }}>
          <p className="lbl">ENQUIRY PIPELINE VALUE</p>
          <strong className="serif" style={{ fontSize: '32px' }}>{formatAdminCurrency(s.enquiryPipelineValue)}</strong>
        </div>
        <div className="card-terraa" style={{ padding: '20px' }}>
          <p className="lbl">LEAD CONVERSION / OCCUPANCY</p>
          <strong className="serif" style={{ fontSize: '32px' }}>{s.leadConversionRate ?? 0}% / {s.occupancyRate ?? 0}%</strong>
        </div>
      </div>

      <div className="card-terraa" style={{ padding: '22px', overflowX: 'auto' }}>
        <h3 className="serif" style={{ margin: '0 0 14px', fontSize: '26px' }}>Bookings &amp; Enquiries by Property</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #DAD3C4', textAlign: 'left' }}>
              <th style={{ padding: '8px' }}>Property</th>
              <th style={{ padding: '8px' }}>Enquiries</th>
              <th style={{ padding: '8px' }}>Confirmed Bookings</th>
              <th style={{ padding: '8px' }}>Confirmed Revenue</th>
            </tr>
          </thead>
          <tbody>
            {(report?.byHotel || []).map((row: any) => (
              <tr key={row.hotelId} style={{ borderBottom: '1px solid #E6E0D4' }}>
                <td style={{ padding: '8px', fontWeight: 700 }}>{row.hotelName}</td>
                <td style={{ padding: '8px' }}>{row.enquiries}</td>
                <td style={{ padding: '8px' }}>{row.confirmedBookings}</td>
                <td style={{ padding: '8px', fontWeight: 700 }}>{formatAdminCurrency(row.confirmedRevenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 15. USERS & ROLES MODULE (SECTION 22)
// ============================================================================
export function UsersRolesModule({ notify }: { notify: (msg: string) => void }) {
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', roleId: '' });

  const load = () => {
    adminFetch('/api/v1/users').then((r) => setUsers(r.data || [])).catch(() => {});
    adminFetch('/api/v1/roles').then((r) => {
      const list = r.data || [];
      setRoles(list);
      if (!form.roleId && list[0]) setForm((f) => ({ ...f, roleId: list[0].id }));
    }).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/v1/users', { method: 'POST', body: JSON.stringify(form) });
      setForm({ ...form, name: '', email: '', phone: '', password: '' });
      load();
      notify('Staff account created.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <form onSubmit={createUser} className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '12px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '26px' }}>Invite Team Member</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
          <input required className="input-terraa" placeholder="Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input required type="email" className="input-terraa" placeholder="Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input required type="password" minLength={8} className="input-terraa" placeholder="Password (min 8 chars) *" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select required className="input-terraa" value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <button type="submit" className="btn-primary" style={{ justifySelf: 'start' }}>Create User</button>
      </form>

      <div className="card-terraa" style={{ padding: '20px' }}>
        <h3 className="serif" style={{ margin: '0 0 12px', fontSize: '26px' }}>Team Accounts &amp; Roles</h3>
        {users.map((u) => (
          <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #E6E0D4', fontSize: '13px' }}>
            <div>
              <strong>{u.name}</strong> ({u.email}) — <span style={{ color: '#203B2A', fontWeight: 700 }}>{u.roleName}</span>
            </div>
            <span>{u.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 16. SEO MANAGER MODULE (SECTION 20)
// ============================================================================
export function SeoManagerModule({ notify }: { notify: (msg: string) => void }) {
  const [redirects, setRedirects] = useState<any[]>([]);
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [statusCode, setStatusCode] = useState(301);

  const load = () => {
    adminFetch('/api/v1/admin/seo/redirects').then((r) => setRedirects(r.data || [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const addRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch('/api/v1/admin/seo/redirects', {
        method: 'POST',
        body: JSON.stringify({ fromPath, toPath, statusCode }),
      });
      setFromPath('');
      setToPath('');
      load();
      notify('URL redirect rule active.');
    } catch (err: any) {
      notify(err.message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <div className="card-terraa" style={{ padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <p className="lbl">SEARCH ENGINE DISCOVERY</p>
          <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>SSR, XML Sitemap &amp; Robots</h3>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="btn-outline">View /sitemap.xml ↗</a>
          <a href="/robots.txt" target="_blank" rel="noreferrer" className="btn-outline">View /robots.txt ↗</a>
        </div>
      </div>

      <form onSubmit={addRedirect} className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '12px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '26px' }}>301 / 302 URL Redirect Manager</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto auto', gap: '10px' }}>
          <input required className="input-terraa" placeholder="/old-hotel-url" value={fromPath} onChange={(e) => setFromPath(e.target.value)} />
          <input required className="input-terraa" placeholder="/hotels/terraa-mewar-haveli-udaipur" value={toPath} onChange={(e) => setToPath(e.target.value)} />
          <select className="input-terraa" value={statusCode} onChange={(e) => setStatusCode(Number(e.target.value))}>
            <option value={301}>301 Permanent</option>
            <option value={302}>302 Temporary</option>
          </select>
          <button type="submit" className="btn-primary">Add Rule</button>
        </div>

        <div style={{ marginTop: '10px', fontSize: '13px' }}>
          {redirects.map((r) => (
            <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #E6E0D4' }}>
              <span><code>{r.fromPath}</code> → <code>{r.toPath}</code> ({r.statusCode}) · {r.hits} hits</span>
              <button
                type="button"
                onClick={async () => {
                  await adminFetch(`/api/v1/admin/seo/redirects/${r.id}`, { method: 'DELETE' });
                  load();
                }}
                className="btn-outline"
                style={{ padding: '4px 8px', fontSize: '11px' }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </form>
    </div>
  );
}

// ============================================================================
// 17. SETTINGS & MARKETING / NOTIFICATIONS MODULE (SECTIONS 21 & 24)
// ============================================================================
export function SettingsModule({ notify }: { notify: (msg: string) => void }) {
  const [analytics, setAnalytics] = useState({
    ga4MeasurementId: '',
    gtmContainerId: '',
    googleAdsConversionId: '',
    metaPixelId: '',
    consentBannerEnabled: true,
  });
  const [templates, setTemplates] = useState<any[]>([]);

  useEffect(() => {
    adminFetch('/api/v1/site-bootstrap').then((r) => {
      if (r.data?.analytics) setAnalytics((prev) => ({ ...prev, ...r.data.analytics }));
    }).catch(() => {});
    adminFetch('/api/v1/admin/notification-templates').then((r) => setTemplates(r.templates || [])).catch(() => {});
  }, []);

  const saveAnalytics = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminFetch('/api/v1/admin/settings/analytics_marketing', {
      method: 'PUT',
      body: JSON.stringify({ settingGroup: 'MARKETING', settingValue: analytics }),
    });
    notify('Marketing & consent settings saved.');
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <form onSubmit={saveAnalytics} className="card-terraa" style={{ padding: '24px', display: 'grid', gap: '12px' }}>
        <h3 className="serif" style={{ margin: 0, fontSize: '28px' }}>Google Ads, GA4, GTM &amp; Meta Pixel Settings</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
          <input className="input-terraa" placeholder="GA4 Measurement ID (G-XXXXXXXX)" value={analytics.ga4MeasurementId} onChange={(e) => setAnalytics({ ...analytics, ga4MeasurementId: e.target.value })} />
          <input className="input-terraa" placeholder="Google Tag Manager (GTM-XXXXXX)" value={analytics.gtmContainerId} onChange={(e) => setAnalytics({ ...analytics, gtmContainerId: e.target.value })} />
          <input className="input-terraa" placeholder="Google Ads ID (AW-XXXXXXXX)" value={analytics.googleAdsConversionId} onChange={(e) => setAnalytics({ ...analytics, googleAdsConversionId: e.target.value })} />
          <input className="input-terraa" placeholder="Meta Pixel ID" value={analytics.metaPixelId} onChange={(e) => setAnalytics({ ...analytics, metaPixelId: e.target.value })} />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600 }}>
          <input type="checkbox" checked={analytics.consentBannerEnabled} onChange={(e) => setAnalytics({ ...analytics, consentBannerEnabled: e.target.checked })} />
          Require Cookie Consent Banner before firing marketing tags
        </label>
        <button type="submit" className="btn-primary" style={{ justifySelf: 'start' }}>Save Marketing Configuration</button>
      </form>

      <div className="card-terraa" style={{ padding: '24px' }}>
        <h3 className="serif" style={{ margin: '0 0 14px', fontSize: '26px' }}>Automated Notification Templates</h3>
        <div style={{ display: 'grid', gap: '12px', fontSize: '13px' }}>
          {templates.map((t) => (
            <div key={t.id} style={{ paddingBottom: '10px', borderBottom: '1px solid #E6E0D4' }}>
              <strong>{t.name}</strong> (<code>{t.eventKey}</code>) — Subject: {t.subject}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
