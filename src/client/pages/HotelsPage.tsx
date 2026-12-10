import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SiteHeader } from '../components/SiteHeader';
import { SiteFooter } from '../components/SiteFooter';
import { BookingWidget } from '../components/BookingWidget';
import { HotelCard } from '../components/SharedWidgets';
import { PageHero } from '../components/PageHero';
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

  const WORDS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE'];
  const word = (n: number) => WORDS[n] || String(n);
  const destTabs: { slug: string; name: string; count: number }[] = (facets.destinations || []).filter((d: any) => d.count !== 0);
  const totalStays: number =
    facets.totalStays ?? destTabs.reduce((sum, d) => sum + (d.count || 0), 0);
  const published = hotels.filter((h) => h.status !== 'COMING_SOON');
  const comingSoon = hotels.filter((h) => h.status === 'COMING_SOON');
  const filtered = Boolean(q || destination || category || amenity);
  const heroImg =
    hotels.find((h) => /mountain-nest/.test(h.slug))?.images?.[0]?.imageUrl || '/images/hotel-mountain-nest.jpg';

  return (
    <div style={{ background: '#F4F0E8', minHeight: '100vh' }}>
      <SiteHeader solid={false} />

      <PageHero
        image={heroImg}
        imageAlt="Terraa hotel at dusk"
        height={620}
        padBottom={130}
        crumbs={[{ label: 'Home', to: '/' }, { label: 'Hotels' }]}
        kicker={
          totalStays > 0 && destTabs.length > 0
            ? `${word(totalStays)} STAYS · ${word(destTabs.length)} DESTINATIONS`
            : 'TERRAA COLLECTION'
        }
        title={
          <>
            Our <em>hotels.</em>
          </>
        }
      />

      <div className="ph-book pad">
        <BookingWidget layout="bar" tone="light" sourcePage="HOTELS_LIST" />
      </div>

      <section className="pad" style={{ maxWidth: '1440px', margin: '0 auto', padding: '72px 48px 128px', boxSizing: 'border-box' }}>
        <div className="hl-bar">
          <div role="group" aria-label="Filter by destination" className="hl-tabs">
            <button type="button" aria-pressed={!destination} className={!destination ? 'is-on' : ''} onClick={() => updateFilter('destination', '')}>
              ALL <span>{totalStays || ''}</span>
            </button>
            {destTabs.map((d) => (
              <button
                key={d.slug}
                type="button"
                aria-pressed={destination === d.slug}
                className={destination === d.slug ? 'is-on' : ''}
                onClick={() => updateFilter('destination', d.slug)}
              >
                {String(d.name).toUpperCase()} <span>{d.count || ''}</span>
              </button>
            ))}
          </div>
          <label className="hl-sort">
            SORT
            <select value={sort} onChange={(e) => updateFilter('sort', e.target.value)}>
              <option value="recommended">Recommended</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="rating_desc">Guest rating</option>
            </select>
          </label>
        </div>

        {(q || category || amenity) && (
          <p className="hl-note">
            Showing results{q ? ` for “${q}”` : ''}
            {category ? ` · ${category}` : ''}
            {amenity ? ` · ${amenity}` : ''}.{' '}
            <button type="button" className="ul" onClick={clearFilters}>
              CLEAR FILTERS
            </button>
          </p>
        )}

        {loading && hotels.length === 0 ? (
          <div style={{ padding: '60px 0', textAlign: 'center', color: '#6B6B63' }}>Loading Terraa hotels…</div>
        ) : published.length === 0 && comingSoon.length === 0 ? (
          <div style={{ padding: '80px 0', textAlign: 'center' }}>
            <p className="serif" style={{ margin: '0 0 16px', fontSize: '28px' }}>
              No hotels match your search.
            </p>
            <button type="button" onClick={clearFilters} className="ul" style={{ border: 0, background: 'none', cursor: 'pointer' }}>
              CLEAR FILTERS
            </button>
          </div>
        ) : (
          <div className="hc-grid" aria-busy={loading}>
            {published.map((hotel) => (
              <HotelCard key={hotel.id} hotel={hotel} />
            ))}
            {!filtered &&
              (comingSoon.length > 0 ? comingSoon : [null]).map((h: any, i: number) => (
                <div key={h?.id || `soon-${i}`} className="hm-soon" style={{ height: '440px' }}>
                  <img src="/logo/mark.png" alt="" width={104} height={104} />
                  <p className="lbl">COMING SOON</p>
                  <p className="serif hm-soon__t" style={{ fontSize: '26px' }}>
                    {h ? (
                      <>
                        {h.name}
                        <br />
                        <em>{h.destination?.name || h.city}</em>
                      </>
                    ) : (
                      <>
                        A new Terraa stay
                        <br />
                        <em>is on its way.</em>
                      </>
                    )}
                  </p>
                </div>
              ))}
          </div>
        )}
      </section>

      <SiteFooter />
    </div>
  );
}
