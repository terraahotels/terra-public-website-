import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { BookingWidget } from '../components/BookingWidget';
import { HotelCard } from '../components/SharedWidgets';
import { useSiteData } from '../context/SiteDataContext';

export function HotelsPage() {
  const { initialData } = useSiteData();
  const [searchParams, setSearchParams] = useSearchParams();

  const [hotels, setHotels] = useState<any[]>(initialData?.hotelsListing?.data || []);
  const [facets, setFacets] = useState<any>(
    initialData?.hotelsListing?.facets || { categories: [], amenities: [], destinations: [] }
  );
  const [loading, setLoading] = useState(!initialData?.hotelsListing);

  const q = searchParams.get('q') || '';
  const destination = searchParams.get('destination') || '';
  const category = searchParams.get('category') || '';
  const amenity = searchParams.get('amenity') || '';
  const sort = searchParams.get('sort') || 'recommended';

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (destination) params.set('destination', destination);
    if (category) params.set('category', category);
    if (amenity) params.set('amenity', amenity);
    if (sort) params.set('sort', sort);
    params.set('limit', '24');
    params.set('includeComingSoon', 'true');

    fetch(`/api/v1/hotels?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        if (!active) return;
        if (res.success) {
          setHotels(res.data || []);
          if (res.facets) setFacets(res.facets);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, destination, category, amenity, sort]);

  const updateFilter = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set(key, val);
    else next.delete(key);
    setSearchParams(next);
  };

  const clearFilters = () => setSearchParams({});

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader />

      <section style={{ background: '#0E1A22', color: '#F4F0E8', padding: '64px 0 56px' }}>
        <div className="container-terraa">
          <p className="eyebrow-light">TERRAA COLLECTION</p>
          <h1 className="serif hero-title" style={{ margin: '0 0 14px', fontSize: '54px', lineHeight: 1.08 }}>
            Our Hotels &amp; Stays in Himachal Pradesh
          </h1>
          <p style={{ margin: '0 0 32px', maxWidth: '640px', color: 'rgba(244,240,232,0.8)', fontSize: '16px' }}>
            Explore boutique mountain hotels, riverside retreats, and Himalayan camps across Manali, Kullu, Kasol, Jibhi, and Sissu.
          </p>
          <BookingWidget layout="bar" tone="light" sourcePage="HOTELS_LIST" />
        </div>
      </section>

      <section style={{ padding: '48px 0 88px' }}>
        <div className="container-terraa">
          {/* Filter Strip */}
          <div
            className="card-terraa"
            style={{
              padding: '20px 24px',
              marginBottom: '32px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '14px',
              alignItems: 'end',
            }}
          >
            <div>
              <label className="eyebrow" style={{ display: 'block', marginBottom: '6px' }}>
                Search
              </label>
              <input
                className="input-terraa"
                placeholder="Hotel name or town..."
                value={q}
                onChange={(e) => updateFilter('q', e.target.value)}
              />
            </div>

            <div>
              <label className="eyebrow" style={{ display: 'block', marginBottom: '6px' }}>
                Destination
              </label>
              <select
                className="input-terraa"
                value={destination}
                onChange={(e) => updateFilter('destination', e.target.value)}
              >
                <option value="">All Destinations</option>
                {(facets.destinations || []).map((d: any) => (
                  <option key={d.slug} value={d.slug}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="eyebrow" style={{ display: 'block', marginBottom: '6px' }}>
                Stay Style
              </label>
              <select
                className="input-terraa"
                value={category}
                onChange={(e) => updateFilter('category', e.target.value)}
              >
                <option value="">All Styles</option>
                {(facets.categories || []).map((c: string) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="eyebrow" style={{ display: 'block', marginBottom: '6px' }}>
                Sort By
              </label>
              <select
                className="input-terraa"
                value={sort}
                onChange={(e) => updateFilter('sort', e.target.value)}
              >
                <option value="recommended">Recommended</option>
                <option value="price_asc">Indicative Rate: Low to High</option>
                <option value="price_desc">Indicative Rate: High to Low</option>
                <option value="rating_desc">Guest Rating</option>
              </select>
            </div>

            {(q || destination || category || amenity) && (
              <button type="button" onClick={clearFilters} className="btn-outline" style={{ height: '44px' }}>
                Reset Filters
              </button>
            )}
          </div>

          {loading ? (
            <div style={{ padding: '60px 0', textAlign: 'center', color: '#6B6B63' }}>
              Loading Terraa properties...
            </div>
          ) : hotels.length === 0 ? (
            <div className="card-terraa" style={{ padding: '56px 24px', textAlign: 'center' }}>
              <h2 className="serif" style={{ margin: '0 0 10px', fontSize: '32px', color: '#0E1A22' }}>
                No matching properties
              </h2>
              <p style={{ margin: '0 0 22px', color: '#6B6B63' }}>
                Try clearing one of your filters to browse all Terraa Hotels stays.
              </p>
              <button type="button" onClick={clearFilters} className="btn-crimson">
                Show All Properties
              </button>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))',
                gap: '26px',
              }}
            >
              {hotels.map((hotel) => (
                <HotelCard key={hotel.id} hotel={hotel} />
              ))}
            </div>
          )}
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
