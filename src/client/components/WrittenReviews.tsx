import React from 'react';
import { useSiteData } from '../context/SiteDataContext';

export interface WrittenReviewItem {
  id: string;
  guestName: string;
  guestLocation?: string | null;
  stayDate?: string | null;
  rating: number;
  title?: string | null;
  review: string;
  source?: string | null;
  hotel?: { name: string; slug: string; city?: string } | null;
}

export function WrittenReviews({
  reviews,
  heading = 'Words from Our Guests',
  eyebrow = 'VERIFIED REVIEWS',
  showExternalBadges = true,
}: {
  reviews: WrittenReviewItem[];
  heading?: string;
  eyebrow?: string;
  showExternalBadges?: boolean;
}) {
  const { bootstrap } = useSiteData();
  const revCfg = bootstrap?.bookingConfig?.reviews || {};

  const hasGoogle = Boolean(revCfg.googleRating && revCfg.googleCount);
  const hasTripadvisor = Boolean(revCfg.tripadvisorRating && revCfg.tripadvisorCount);

  if ((!reviews || reviews.length === 0) && !hasGoogle && !hasTripadvisor) {
    return null;
  }

  return (
    <section style={{ padding: '76px 0', background: '#F4F0E8' }}>
      <div className="container-terraa">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: '20px',
            flexWrap: 'wrap',
            marginBottom: '36px',
          }}
        >
          <div>
            <p className="eyebrow">{eyebrow}</p>
            <h2 className="serif" style={{ margin: 0, fontSize: '34px', lineHeight: 1.1, color: '#0E1A22' }}>
              {heading}
            </h2>
          </div>

          {showExternalBadges && (hasGoogle || hasTripadvisor) && (
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              {hasGoogle && (
                <a
                  href={revCfg.googleProfileUrl || '#'}
                  target={revCfg.googleProfileUrl ? '_blank' : undefined}
                  rel="noreferrer"
                  className="card-terraa"
                  style={{
                    padding: '12px 18px',
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <span style={{ color: '#E6BE55', fontSize: '16px' }}>★</span>
                  <div>
                    <div className="tabular" style={{ fontSize: '15px', fontWeight: 700, color: '#0E1A22' }}>
                      {revCfg.googleRating} / 5 on Google
                    </div>
                    <div style={{ fontSize: '11px', color: '#6B6B63' }}>{revCfg.googleCount} guest reviews</div>
                  </div>
                </a>
              )}
              {hasTripadvisor && (
                <a
                  href={revCfg.tripadvisorProfileUrl || '#'}
                  target={revCfg.tripadvisorProfileUrl ? '_blank' : undefined}
                  rel="noreferrer"
                  className="card-terraa"
                  style={{
                    padding: '12px 18px',
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <span style={{ color: '#E6BE55', fontSize: '16px' }}>★</span>
                  <div>
                    <div className="tabular" style={{ fontSize: '15px', fontWeight: 700, color: '#0E1A22' }}>
                      {revCfg.tripadvisorRating} / 5 on Tripadvisor
                    </div>
                    <div style={{ fontSize: '11px', color: '#6B6B63' }}>
                      {revCfg.tripadvisorCount} guest reviews
                    </div>
                  </div>
                </a>
              )}
            </div>
          )}
        </div>

        {reviews && reviews.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '22px',
            }}
          >
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="card-terraa"
                style={{
                  padding: '28px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '12px',
                    }}
                  >
                    <span style={{ color: '#E6BE55', letterSpacing: '2px', fontSize: '14px' }}>
                      {'★'.repeat(Math.max(1, Math.min(5, rev.rating)))}
                    </span>
                    {rev.source && (
                      <span className="badge-terraa" style={{ fontSize: '9px' }}>
                        {rev.source}
                      </span>
                    )}
                  </div>
                  {rev.title && (
                    <h3 className="serif" style={{ margin: '0 0 8px', fontSize: '20px', color: '#0E1A22' }}>
                      {rev.title}
                    </h3>
                  )}
                  <p style={{ margin: '0 0 18px', fontSize: '14px', lineHeight: 1.7, color: '#4A4B44' }}>
                    “{rev.review}”
                  </p>
                </div>

                <div style={{ borderTop: '1px solid #E6E0D4', paddingTop: '14px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#0E1A22' }}>{rev.guestName}</div>
                  <div style={{ fontSize: '12px', color: '#6B6B63', marginTop: '2px' }}>
                    {[rev.hotel?.name, rev.guestLocation, rev.stayDate].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
