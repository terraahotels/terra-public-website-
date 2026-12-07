import React, { useEffect, useRef, useState } from 'react';

export interface VideoReviewItem {
  id: string;
  guestName: string;
  stayPeriod?: string | null;
  quote: string;
  sourceType: 'UPLOAD' | 'YOUTUBE' | 'INSTAGRAM' | 'VIMEO';
  videoUrl: string;
  posterUrl?: string | null;
  durationSec?: number | null;
  hotel?: { id: string; name: string; slug: string; city?: string } | null;
}

const SOURCE_LABEL: Record<VideoReviewItem['sourceType'], string> = {
  UPLOAD: 'GUEST REEL',
  YOUTUBE: 'YOUTUBE',
  INSTAGRAM: 'INSTAGRAM',
  VIMEO: 'VIMEO',
};

/** Starts playback as soon as the lightbox opens (the guest has just clicked play). */
function playerSrc(v: VideoReviewItem): string {
  if (v.sourceType === 'VIMEO' || v.sourceType === 'YOUTUBE') {
    return `${v.videoUrl}${v.videoUrl.includes('?') ? '&' : '?'}autoplay=1`;
  }
  return v.videoUrl;
}

function formatDuration(sec?: number | null): string {
  if (!sec || sec <= 0) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function VideoReviewsSlider({
  videos,
  heading = 'Guest Stories in Motion',
  eyebrow = 'VIDEO REVIEWS',
  subtitle = 'Moments from our Himachal Pradesh stays, shared by guests and by our team.',
  dark = false,
}: {
  videos: VideoReviewItem[];
  heading?: string;
  eyebrow?: string;
  subtitle?: string;
  dark?: boolean;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [activeVideo, setActiveVideo] = useState<VideoReviewItem | null>(null);

  useEffect(() => {
    if (!activeVideo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveVideo(null);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [activeVideo]);

  if (!videos || videos.length === 0) return null;

  const scrollByCards = (dir: -1 | 1) => {
    if (!scrollerRef.current) return;
    scrollerRef.current.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  return (
    <section
      style={{
        background: dark ? '#0E1A22' : '#FFFFFF',
        color: dark ? '#F4F0E8' : '#24251F',
        padding: '76px 0',
        borderTop: dark ? '1px solid rgba(244,240,232,0.08)' : '1px solid #E6E0D4',
        borderBottom: dark ? '1px solid rgba(244,240,232,0.08)' : '1px solid #E6E0D4',
      }}
    >
      <div className="container-terraa">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: '20px',
            flexWrap: 'wrap',
            marginBottom: '34px',
          }}
        >
          <div style={{ maxWidth: '620px' }}>
            <p className={dark ? 'eyebrow-light' : 'eyebrow'}>{eyebrow}</p>
            <h2
              className="serif"
              style={{
                margin: '0 0 10px',
                fontSize: '42px',
                lineHeight: 1.1,
                color: dark ? '#F4F0E8' : '#0E1A22',
              }}
            >
              {heading}
            </h2>
            <p style={{ margin: 0, fontSize: '15px', color: dark ? 'rgba(244,240,232,0.75)' : '#6B6B63' }}>
              {subtitle}
            </p>
          </div>

          {videos.length > 3 && (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                aria-label="Scroll video reviews left"
                onClick={() => scrollByCards(-1)}
                style={navBtnStyle(dark)}
              >
                ←
              </button>
              <button
                type="button"
                aria-label="Scroll video reviews right"
                onClick={() => scrollByCards(1)}
                style={navBtnStyle(dark)}
              >
                →
              </button>
            </div>
          )}
        </div>

        <div
          ref={scrollerRef}
          style={{
            display: 'flex',
            gap: '20px',
            overflowX: 'auto',
            scrollSnapType: 'x mandatory',
            paddingBottom: '8px',
          }}
        >
          {videos.map((v) => (
            <article
              key={v.id}
              style={{
                flex: '0 0 280px',
                scrollSnapAlign: 'start',
                background: dark ? '#14232E' : '#F4F0E8',
                border: dark ? '1px solid rgba(244,240,232,0.12)' : '1px solid #DAD3C4',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <button
                type="button"
                onClick={() => setActiveVideo(v)}
                aria-label={`Play video review by ${v.guestName}`}
                style={{
                  position: 'relative',
                  width: '100%',
                  aspectRatio: '9 / 14',
                  padding: 0,
                  border: 0,
                  background: '#0E1A22',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                {v.posterUrl ? (
                  <img
                    src={v.posterUrl}
                    alt={`${v.guestName} at ${v.hotel?.name || 'Terraa Hotels'}`}
                    loading="lazy"
                    className="img"
                  />
                ) : (
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      background: 'linear-gradient(145deg, #0E1A22 0%, #1F3545 100%)',
                    }}
                  />
                )}

                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background:
                      'linear-gradient(180deg, rgba(14,26,34,0.15) 0%, rgba(14,26,34,0.35) 55%, rgba(14,26,34,0.88) 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    padding: '14px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge-dark">{SOURCE_LABEL[v.sourceType] || v.sourceType}</span>
                    {v.durationSec ? (
                      <span
                        className="tabular"
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          color: '#F4F0E8',
                          background: 'rgba(14,26,34,0.75)',
                          padding: '3px 7px',
                        }}
                      >
                        {formatDuration(v.durationSec)}
                      </span>
                    ) : null}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <span
                      style={{
                        width: '56px',
                        height: '56px',
                        background: 'rgba(168, 38, 44, 0.92)',
                        border: '1px solid #E6BE55',
                        color: '#FFFFFF',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '18px',
                      }}
                    >
                      ▶
                    </span>
                  </div>

                  <div>
                    <p
                      className="serif"
                      style={{
                        margin: '0 0 8px',
                        fontSize: '19px',
                        lineHeight: 1.25,
                        color: '#F4F0E8',
                      }}
                    >
                      “{v.quote}”
                    </p>
                    <p style={{ margin: 0, fontSize: '12px', fontWeight: 700, color: '#E6BE55' }}>
                      {v.guestName}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: '11px', color: 'rgba(244,240,232,0.75)' }}>
                      {v.hotel?.name || 'Terraa Hotels'}
                      {v.stayPeriod ? ` · ${v.stayPeriod}` : ''}
                    </p>
                  </div>
                </div>
              </button>
            </article>
          ))}
        </div>
      </div>

      {/* Video Lightbox Modal */}
      {activeVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Video review by ${activeVideo.guestName}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveVideo(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 70,
            background: 'rgba(14, 26, 34, 0.88)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              background: '#0E1A22',
              border: '1px solid rgba(230, 190, 85, 0.4)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '14px 18px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1px solid rgba(244,240,232,0.12)',
              }}
            >
              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#F4F0E8' }}>{activeVideo.guestName}</div>
                <div style={{ fontSize: '11px', color: '#E6BE55' }}>
                  {activeVideo.hotel?.name || 'Terraa Hotels'}
                  {activeVideo.stayPeriod ? ` · ${activeVideo.stayPeriod}` : ''}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close video player"
                onClick={() => setActiveVideo(null)}
                style={{
                  width: '34px',
                  height: '34px',
                  border: '1px solid rgba(244,240,232,0.3)',
                  background: 'none',
                  color: '#F4F0E8',
                  fontSize: '18px',
                  cursor: 'pointer',
                }}
              >
                ×
              </button>
            </div>

            <div style={{ aspectRatio: '9 / 14', background: '#000000', width: '100%' }}>
              {activeVideo.sourceType === 'UPLOAD' ? (
                <video
                  src={activeVideo.videoUrl}
                  poster={activeVideo.posterUrl || undefined}
                  controls
                  autoPlay
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <iframe
                  src={playerSrc(activeVideo)}
                  title={`Video review by ${activeVideo.guestName}`}
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                  allowFullScreen
                  style={{ width: '100%', height: '100%', border: 0 }}
                />
              )}
            </div>

            <div style={{ padding: '14px 18px', color: 'rgba(244,240,232,0.85)', fontSize: '13px' }}>
              “{activeVideo.quote}”
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function navBtnStyle(dark: boolean): React.CSSProperties {
  return {
    width: '42px',
    height: '42px',
    border: dark ? '1px solid rgba(244,240,232,0.3)' : '1px solid #DAD3C4',
    background: 'transparent',
    color: dark ? '#F4F0E8' : '#0E1A22',
    fontSize: '16px',
    cursor: 'pointer',
  };
}
