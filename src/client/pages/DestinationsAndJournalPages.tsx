import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { HotelCard } from '../components/SharedWidgets';
import { useSiteData } from '../context/SiteDataContext';

// ============================================================================
// DESTINATIONS LISTING (/destinations)
// ============================================================================
export function DestinationsPage() {
  const { initialData } = useSiteData();
  const [destinations, setDestinations] = useState<any[]>(() => initialData?.destinationsListing || []);
  const [loading, setLoading] = useState(!initialData?.destinationsListing);

  useEffect(() => {
    if (!initialData?.destinationsListing) {
      fetch('/api/v1/destinations')
        .then((r) => r.json())
        .then((res) => {
          setDestinations(res.data || []);
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, []);

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      <section className="container-terraa" style={{ paddingTop: '56px', paddingBottom: '40px', textAlign: 'center' }}>
        <p style={{ margin: '0 0 18px', fontSize: '13px', color: '#6B6B63' }}>
          <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>Home</Link> / Destinations
        </p>
        <p className="lbl">ACROSS INDIA</p>
        <h1 className="serif" style={{ margin: '0 0 14px', fontSize: '60px', lineHeight: 1.04 }}>
          Explore by Destination
        </h1>
        <p style={{ margin: '0 auto', maxWidth: '580px', fontSize: '16px', lineHeight: 1.7, color: '#4A4B44' }}>
          Royal lakefront cities, snow-crowned Himalayan valleys, sunlit Konkan beaches, and misty coffee estates.
        </p>
      </section>

      <section className="container-terraa" style={{ paddingBottom: '84px' }}>
        {loading ? (
          <p style={{ textAlign: 'center', padding: '48px 0' }}>Loading destinations...</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(360px, 100%), 1fr))', gap: '32px' }}>
            {destinations.map((d) => (
              <Link
                key={d.id}
                to={`/destinations/${d.slug}`}
                className="card-terraa lift"
                style={{ textDecoration: 'none', color: '#24251F', display: 'block' }}
              >
                <div style={{ height: '280px', overflow: 'hidden' }}>
                  <img className="img" loading="lazy" src={d.heroImage} alt={d.heroImageAlt || d.name} />
                </div>
                <div style={{ padding: '28px' }}>
                  <p className="lbl">
                    {d.state || 'INDIA'} · {d.hotelCount ?? 0} {d.hotelCount === 1 ? 'PROPERTY' : 'PROPERTIES'}
                  </p>
                  <h2 className="serif" style={{ margin: '0 0 10px', fontSize: '34px' }}>{d.name}</h2>
                  <p style={{ margin: '0 0 18px', fontSize: '14px', lineHeight: 1.65, color: '#4A4B44' }}>
                    {d.shortDescription || d.description.slice(0, 150)}
                  </p>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#14232E', letterSpacing: '.06em' }}>
                    EXPLORE DESTINATION →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
      <SiteFooter />
    </div>
  );
}

// ============================================================================
// DESTINATION DETAIL (/destinations/:slug) — SECTION 9
// ============================================================================
export function DestinationDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { initialData } = useSiteData();

  const matchesInitial =
    initialData?.destinationDetail && initialData.destinationDetail.slug === slug;

  const [dest, setDest] = useState<any>(() => (matchesInitial ? initialData.destinationDetail : null));
  const [loading, setLoading] = useState(!matchesInitial);

  useEffect(() => {
    if (matchesInitial && dest?.slug === slug) return;
    setLoading(true);
    fetch(`/api/v1/destinations/${encodeURIComponent(slug || '')}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((res) => {
        setDest(res.data);
        setLoading(false);
      })
      .catch(() => {
        setDest(null);
        setLoading(false);
      });
  }, [slug]);

  if (loading) {
    return (
      <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
        <SiteHeader />
        <div className="container-terraa" style={{ padding: '96px 40px', textAlign: 'center' }}>
          <p className="serif" style={{ fontSize: '32px' }}>Loading destination guide...</p>
        </div>
        <SiteFooter />
      </div>
    );
  }

  if (!dest) {
    return (
      <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
        <SiteHeader />
        <div className="container-terraa" style={{ padding: '96px 40px', textAlign: 'center' }}>
          <h1 className="serif" style={{ fontSize: '44px' }}>Destination Not Found</h1>
          <Link to="/destinations" className="btn-primary">All Destinations</Link>
        </div>
        <SiteFooter />
      </div>
    );
  }

  const attractions: any[] = Array.isArray(dest.attractions) ? dest.attractions : [];
  const travelInfo: any = dest.travelInfo || {};
  const faqs: any[] = Array.isArray(dest.faqs) ? dest.faqs : [];
  const blogs: any[] = Array.isArray(dest.blogPosts) ? dest.blogPosts : [];
  const related: any[] = Array.isArray(dest.relatedDestinations) ? dest.relatedDestinations : [];

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />

      {/* Hero */}
      <section style={{ position: 'relative', minHeight: '440px', background: '#0E1A22', color: '#F4F0E8', display: 'flex', alignItems: 'flex-end' }}>
        <img
          src={dest.heroImage}
          alt={dest.heroImageAlt || dest.name}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.5 }}
        />
        <div className="container-terraa" style={{ position: 'relative', zIndex: 2, width: '100%', padding: '64px 40px' }}>
          <p style={{ margin: '0 0 12px', fontSize: '13px', color: 'rgba(244,240,232,0.85)' }}>
            <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>Home</Link> /{' '}
            <Link to="/destinations" style={{ color: 'inherit', textDecoration: 'none' }}>Destinations</Link> /{' '}
            {dest.name}
          </p>
          <p className="lbl" style={{ color: '#E6BE55' }}>{dest.state || 'INDIA'}</p>
          <h1 className="serif" style={{ margin: '0 0 12px', fontSize: '58px', lineHeight: 1.04, color: '#F4F0E8' }}>
            {dest.name}
          </h1>
          {dest.shortDescription && (
            <p style={{ margin: 0, maxWidth: '640px', fontSize: '17px', lineHeight: 1.65 }}>
              {dest.shortDescription}
            </p>
          )}
        </div>
      </section>

      {/* Introduction & Travel Information */}
      <section className="container-terraa" style={{ paddingTop: '64px', paddingBottom: '56px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '48px' }}>
          <div>
            <p className="lbl">DESTINATION OVERVIEW</p>
            <h2 className="serif" style={{ margin: '0 0 16px', fontSize: '38px' }}>
              Discovering {dest.name}
            </h2>
            <p style={{ margin: 0, fontSize: '16px', lineHeight: 1.8, color: '#4A4B44', whiteSpace: 'pre-line' }}>
              {dest.description}
            </p>
          </div>

          <div className="card-terraa" style={{ padding: '32px' }}>
            <p className="lbl">ESSENTIAL TRAVEL NOTES</p>
            <h3 className="serif" style={{ margin: '0 0 18px', fontSize: '28px' }}>Planning Your Arrival</h3>
            <div style={{ display: 'grid', gap: '12px', fontSize: '14px', lineHeight: 1.6 }}>
              {travelInfo.bestTime && <p style={{ margin: 0 }}><strong>Best Season:</strong> {travelInfo.bestTime}</p>}
              {travelInfo.nearestAirport && <p style={{ margin: 0 }}><strong>Air Access:</strong> {travelInfo.nearestAirport}</p>}
              {travelInfo.nearestRail && <p style={{ margin: 0 }}><strong>Railhead:</strong> {travelInfo.nearestRail}</p>}
              {travelInfo.roadAccess && <p style={{ margin: 0 }}><strong>By Road:</strong> {travelInfo.roadAccess}</p>}
            </div>
          </div>
        </div>
      </section>

      {/* Available Terraa Hotels */}
      <section className="container-terraa" style={{ paddingBottom: '68px' }}>
        <p className="lbl">WHERE TO STAY</p>
        <h2 className="serif" style={{ margin: '0 0 28px', fontSize: '42px' }}>
          Terraa Hotels in {dest.name}
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(330px, 100%), 1fr))', gap: '28px' }}>
          {(dest.hotels || []).map((h: any) => (
            <HotelCard key={h.id} hotel={h} />
          ))}
        </div>
      </section>

      {/* Local Attractions */}
      {attractions.length > 0 && (
        <section style={{ background: '#ECE6DA', paddingTop: '64px', paddingBottom: '64px' }}>
          <div className="container-terraa">
            <p className="lbl">AROUND THE REGION</p>
            <h2 className="serif" style={{ margin: '0 0 28px', fontSize: '38px' }}>Local Highlights &amp; Excursions</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}>
              {attractions.map((a, idx) => (
                <div key={idx} className="card-terraa" style={{ padding: '24px' }}>
                  {a.distance && <p className="lbl">{a.distance}</p>}
                  <h3 className="serif" style={{ margin: '0 0 8px', fontSize: '26px' }}>{a.title}</h3>
                  <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.65, color: '#4A4B44' }}>{a.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Related Blog Posts & FAQs */}
      {(blogs.length > 0 || faqs.length > 0) && (
        <section className="container-terraa" style={{ paddingTop: '64px', paddingBottom: '64px' }}>
          {blogs.length > 0 && (
            <div style={{ marginBottom: faqs.length > 0 ? '48px' : 0 }}>
              <p className="lbl">FROM THE JOURNAL</p>
              <h2 className="serif" style={{ margin: '0 0 24px', fontSize: '36px' }}>Stories From {dest.name}</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))', gap: '28px' }}>
                {blogs.map((b: any) => (
                  <Link key={b.id} to={`/blogs/${b.slug}`} className="card-terraa lift" style={{ padding: '24px', textDecoration: 'none', color: '#24251F' }}>
                    <p className="lbl">{b.category?.name || 'JOURNAL'}</p>
                    <h3 className="serif" style={{ margin: '0 0 8px', fontSize: '26px' }}>{b.title}</h3>
                    <p style={{ margin: 0, fontSize: '14px', color: '#4A4B44', lineHeight: 1.6 }}>{b.excerpt}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {faqs.length > 0 && (
            <div>
              <p className="lbl">TRAVELLER QUESTIONS</p>
              <h2 className="serif" style={{ margin: '0 0 20px', fontSize: '36px' }}>Destination FAQs</h2>
              <div style={{ display: 'grid', gap: '12px' }}>
                {faqs.map((f, i) => (
                  <details key={i} className="card-terraa" style={{ padding: '18px 22px' }}>
                    <summary style={{ fontWeight: 700, cursor: 'pointer' }}>{f.question}</summary>
                    <p style={{ margin: '10px 0 0', fontSize: '14px', color: '#4A4B44', lineHeight: 1.6 }}>{f.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Related Destinations */}
      {related.length > 0 && (
        <section className="container-terraa" style={{ paddingBottom: '76px' }}>
          <p className="lbl">FURTHER AFIELD</p>
          <h2 className="serif" style={{ margin: '0 0 24px', fontSize: '36px' }}>Related Destinations</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '24px' }}>
            {related.map((rd: any) => (
              <Link key={rd.id} to={`/destinations/${rd.slug}`} className="card-terraa" style={{ padding: '22px', textDecoration: 'none', color: '#24251F' }}>
                <p className="lbl">{rd.state}</p>
                <h3 className="serif" style={{ margin: '0 0 6px', fontSize: '26px' }}>{rd.name}</h3>
                <span style={{ fontSize: '13px', color: '#14232E', fontWeight: 600 }}>Explore →</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <SiteFooter />
    </div>
  );
}

// ============================================================================
// BLOG LISTING (/blogs) — EXACT 1:1 REPRODUCTION OF APPROVED REFERENCE DESIGN
// ============================================================================
export function BlogsPage() {
  const { initialData } = useSiteData();
  const [selectedCat, setSelectedCat] = useState('All');
  const [page, setPage] = useState(1);

  const [categories, setCategories] = useState<any[]>(() => initialData?.blogsListing?.categories || []);
  const [featuredPost, setFeaturedPost] = useState<any>(() => initialData?.blogsListing?.featuredPost || null);
  const [posts, setPosts] = useState<any[]>(() => initialData?.blogsListing?.posts || []);
  const [pagination, setPagination] = useState<any>({ page: 1, totalPages: 1, total: initialData?.blogsListing?.total || 0 });

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: '6' });
    if (selectedCat !== 'All') params.set('category', selectedCat);

    fetch(`/api/v1/blogs?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (res.categories) setCategories(res.categories);
        if (res.featuredPost !== undefined) setFeaturedPost(res.featuredPost);
        setPosts(res.data || []);
        if (res.pagination) setPagination(res.pagination);
      })
      .catch(() => {});
  }, [selectedCat, page]);

  const catTabs = ['All', ...categories.map((c: any) => c.name)];
  const formatDate = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

  return (
    <div style={{ fontFamily: 'Manrope, system-ui, sans-serif', color: '#24251F', background: '#F4F0E8', width: '100%', minHeight: '100vh' }}>
      <SiteHeader />

      {/* Header Intro — matches template.html lines 331-336 */}
      <section className="pad" style={{ maxWidth: '1360px', margin: '0 auto', padding: '56px 40px 40px', textAlign: 'center' }}>
        <p style={{ margin: '0 0 18px', fontSize: '13px', color: '#6B6B63' }}>
          <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>Home</Link> / Travel Inspiration
        </p>
        <p className="lbl">THE TERRAA JOURNAL</p>
        <h1 className="serif" style={{ margin: '0 0 14px', fontSize: '64px', lineHeight: 1 }}>
          Travel Inspiration
        </h1>
        <p style={{ margin: '0 auto', maxWidth: '560px', fontSize: '16px', lineHeight: 1.7, color: '#4A4B44' }}>
          Destination guides, food and culture, and ideas for your next journey in Himachal Pradesh.
        </p>
      </section>

      {/* Category Filter Tabs — matches template.html lines 338-340 */}
      <nav
        className="pad"
        aria-label="Blog categories"
        style={{
          maxWidth: '1360px',
          margin: '0 auto',
          padding: '0 40px',
          display: 'flex',
          justifyContent: 'center',
          flexWrap: 'wrap',
          gap: '6px',
          borderBottom: '1px solid #E2DBCD',
        }}
      >
        {catTabs.map((name) => {
          const on = name === selectedCat;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setSelectedCat(name);
                setPage(1);
              }}
              style={{
                border: 0,
                background: 'none',
                padding: '14px 16px',
                minHeight: '48px',
                font: '600 14px Manrope, sans-serif',
                color: on ? '#0E1A22' : '#6B6B63',
                borderBottom: on ? '2px solid #14232E' : '2px solid transparent',
                cursor: 'pointer',
              }}
            >
              {name}
            </button>
          );
        })}
      </nav>

      {/* Featured Article Card — matches template.html lines 342-352 */}
      {featuredPost && selectedCat === 'All' && (
        <section className="pad" style={{ maxWidth: '1360px', margin: '0 auto', padding: '48px 40px 0' }}>
          <Link
            className="lift"
            to={`/blogs/${featuredPost.slug}`}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))',
              background: '#FFFFFF',
              border: '1px solid #E6E0D4',
              textDecoration: 'none',
              color: '#24251F',
            }}
          >
            <div style={{ minHeight: '420px', overflow: 'hidden' }}>
              <img
                className="img"
                src={featuredPost.featuredImage}
                alt={featuredPost.featuredImageAlt || featuredPost.title}
              />
            </div>
            <div style={{ padding: '56px 52px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <p className="lbl">
                FEATURED · {(featuredPost.category?.name || 'DESTINATION GUIDE').toUpperCase()}
              </p>
              <h2 className="serif" style={{ margin: '0 0 16px', fontSize: '44px', lineHeight: 1.1 }}>
                {featuredPost.title}
              </h2>
              <p style={{ margin: '0 0 24px', fontSize: '16px', lineHeight: 1.75, color: '#4A4B44' }}>
                {featuredPost.excerpt}
              </p>
              <p style={{ margin: '0 0 28px', fontSize: '13px', color: '#6B6B63' }}>
                {featuredPost.authorName} · {formatDate(featuredPost.publishAt || featuredPost.createdAt)} ·{' '}
                {featuredPost.readingTimeMinutes || 5} min read
              </p>
              <span
                style={{
                  alignSelf: 'flex-start',
                  background: '#14232E',
                  color: '#F4F0E8',
                  padding: '14px 26px',
                  fontSize: '13px',
                  fontWeight: 700,
                  letterSpacing: '.08em',
                }}
              >
                READ ARTICLE
              </span>
            </div>
          </Link>
        </section>
      )}

      {/* Latest Articles Grid — matches template.html lines 354-374 */}
      <section className="pad" style={{ maxWidth: '1360px', margin: '0 auto', padding: '56px 40px 64px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '28px' }}>
          <h2 className="serif" style={{ margin: 0, fontSize: '36px' }}>Latest articles</h2>
          <span style={{ fontSize: '14px', color: '#6B6B63' }}>
            {pagination.total ?? posts.length} articles
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))', gap: '40px 32px' }}>
          {posts.map((b: any) => (
            <Link
              key={b.id}
              className="lift"
              to={`/blogs/${b.slug}`}
              style={{ display: 'block', textDecoration: 'none', color: '#24251F' }}
            >
              <div style={{ height: '250px', overflow: 'hidden', marginBottom: '18px' }}>
                <img
                  className="img"
                  loading="lazy"
                  src={b.featuredImage}
                  alt={b.featuredImageAlt || b.title}
                />
              </div>
              <p className="lbl" style={{ marginBottom: '10px' }}>
                {(b.category?.name || 'JOURNAL').toUpperCase()}
              </p>
              <h3 className="serif" style={{ margin: '0 0 10px', fontSize: '27px', lineHeight: 1.2 }}>
                {b.title}
              </h3>
              <p style={{ margin: '0 0 14px', fontSize: '14px', lineHeight: 1.65, color: '#4A4B44' }}>
                {b.excerpt}
              </p>
              <p style={{ margin: 0, fontSize: '12px', color: '#6B6B63' }}>
                {formatDate(b.publishAt || b.createdAt)} · {b.readingTimeMinutes || 5} min read
              </p>
            </Link>
          ))}
        </div>

        {posts.length === 0 && (
          <p style={{ margin: 0, padding: '48px 0', textAlign: 'center', color: '#6B6B63' }}>
            No articles in this category yet.
          </p>
        )}

        {pagination.totalPages > 1 && (
          <nav aria-label="Pagination" style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginTop: '56px' }}>
            {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                aria-current={p === page ? 'page' : undefined}
                style={{
                  width: '44px',
                  height: '44px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: p === page ? '#14232E' : 'transparent',
                  color: p === page ? '#F4F0E8' : '#14232E',
                  border: p === page ? '0' : '1px solid #DAD3C4',
                  fontWeight: p === page ? 700 : 600,
                  cursor: 'pointer',
                }}
              >
                {p}
              </button>
            ))}
          </nav>
        )}
      </section>

      <SiteFooter />
    </div>
  );
}

// ============================================================================
// BLOG DETAIL (/blogs/:slug)
// ============================================================================
export function BlogDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const preview = searchParams.get('preview') === 'true';
  const { initialData, openEnquiryModal } = useSiteData();

  const matchesInitial = initialData?.blogDetail && initialData.blogDetail.slug === slug;
  const [post, setPost] = useState<any>(() => (matchesInitial ? initialData.blogDetail : null));
  const [loading, setLoading] = useState(!matchesInitial);

  useEffect(() => {
    if (matchesInitial && post?.slug === slug) return;
    setLoading(true);
    fetch(`/api/v1/blogs/${encodeURIComponent(slug || '')}${preview ? '?preview=true' : ''}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((res) => {
        setPost({ ...res.data, isPreview: res.isPreview });
        setLoading(false);
      })
      .catch(() => {
        setPost(null);
        setLoading(false);
      });
  }, [slug, preview]);

  if (loading) {
    return (
      <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
        <SiteHeader />
        <div className="container-terraa" style={{ padding: '96px 40px', textAlign: 'center' }}>
          <p className="serif" style={{ fontSize: '32px' }}>Loading article...</p>
        </div>
        <SiteFooter />
      </div>
    );
  }

  if (!post) {
    return (
      <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
        <SiteHeader />
        <div className="container-terraa" style={{ padding: '96px 40px', textAlign: 'center' }}>
          <h1 className="serif" style={{ fontSize: '44px' }}>Article Not Found</h1>
          <Link to="/blogs" className="btn-primary">Back to Travel Inspiration</Link>
        </div>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />
      {post.isPreview && (
        <div style={{ background: '#E6BE55', color: '#0E1A22', padding: '10px', textAlign: 'center', fontWeight: 700, fontSize: '13px' }}>
          EDITORIAL PREVIEW MODE — Status: {post.status}
        </div>
      )}

      <article className="container-terraa" style={{ maxWidth: '920px', paddingTop: '48px', paddingBottom: '72px' }}>
        <p style={{ margin: '0 0 18px', fontSize: '13px', color: '#6B6B63' }}>
          <Link to="/" style={{ color: 'inherit', textDecoration: 'none' }}>Home</Link> /{' '}
          <Link to="/blogs" style={{ color: 'inherit', textDecoration: 'none' }}>Travel Inspiration</Link> /{' '}
          {post.title}
        </p>

        <p className="lbl">{post.category?.name || 'THE TERRAA JOURNAL'}</p>
        <h1 className="serif" style={{ margin: '0 0 16px', fontSize: '52px', lineHeight: 1.08 }}>
          {post.title}
        </h1>
        <p style={{ margin: '0 0 28px', fontSize: '14px', color: '#6B6B63' }}>
          By <strong>{post.authorName}</strong> ·{' '}
          {new Date(post.publishAt || post.createdAt).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}{' '}
          · {post.readingTimeMinutes || 5} min read
        </p>

        <div style={{ height: '420px', overflow: 'hidden', marginBottom: '36px', border: '1px solid #E6E0D4' }}>
          <img className="img" src={post.featuredImage} alt={post.featuredImageAlt || post.title} />
        </div>

        <p className="serif" style={{ margin: '0 0 28px', fontSize: '24px', lineHeight: 1.5, color: '#14232E' }}>
          {post.excerpt}
        </p>

        <div
          style={{ fontSize: '16px', lineHeight: 1.85, color: '#24251F' }}
          dangerouslySetInnerHTML={{ __html: post.content }}
        />

        {Array.isArray(post.tags) && post.tags.length > 0 && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '36px', paddingTop: '20px', borderTop: '1px solid #E2DBCD' }}>
            {post.tags.map((t: string) => (
              <span key={t} style={{ background: '#FFFFFF', border: '1px solid #E6E0D4', padding: '5px 12px', fontSize: '12px', color: '#4A4B44' }}>
                #{t}
              </span>
            ))}
          </div>
        )}

        <div className="card-terraa" style={{ marginTop: '44px', padding: '32px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '20px' }}>
          <div>
            <p className="lbl" style={{ marginBottom: '6px' }}>INSPIRED TO TRAVEL?</p>
            <h2 className="serif" style={{ margin: 0, fontSize: '30px' }}>
              Plan Your Journey With Our Concierge
            </h2>
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              type="button"
              onClick={() =>
                openEnquiryModal({
                  destination: post.destination?.name,
                  source: 'BLOG',
                  prefillMessage: `Inspired by article: ${post.title}`,
                })
              }
              className="btn-primary"
            >
              Enquire Now
            </button>
            <Link to="/hotels" className="btn-outline">Explore Hotels</Link>
          </div>
        </div>
      </article>

      <SiteFooter />
    </div>
  );
}
