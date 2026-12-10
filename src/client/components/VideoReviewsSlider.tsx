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
  heading,
  eyebrow = 'VIDEO STORIES',
}: {
  videos: VideoReviewItem[];
  heading?: string;
  eyebrow?: string;
  /** @deprecated the Hero A design is always dark */
  subtitle?: string;
  /** @deprecated the Hero A design is always dark */
  dark?: boolean;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [activeVideo, setActiveVideo] = useState<VideoReviewItem | null>(null);
  const [pos, setPos] = useState(1);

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

  const CARD = 320; // 300px card + 20px gap
  const scrollByCards = (dir: -1 | 1) => {
    if (!scrollerRef.current) return;
    scrollerRef.current.scrollBy({ left: dir * CARD, behavior: 'smooth' });
  };
  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    setPos(Math.min(videos.length, Math.round(el.scrollLeft / CARD) + 1));
  };

  const where = (v: VideoReviewItem) =>
    [v.hotel?.name?.replace(/\s+by\s+Terraa\s+Hotels\s*$/i, ''), v.hotel?.city].filter(Boolean).join(', ') || 'Terraa Hotels';

  return (
    <section className="vr" aria-label="Video reviews">
      <div className="vr__in pad">
        <div className="vr__head">
          <div>
            <p className="vr__k">{eyebrow}</p>
            <h2 className="vr__h">
              {heading || (
                <>
                  Guests, in their
                  <br />
                  own words.
                </>
              )}
            </h2>
          </div>
          {videos.length > 1 && (
            <div className="vr__nav">
              <span aria-live="polite">
                {pos} / {videos.length}
              </span>
              <button type="button" aria-label="Previous videos" onClick={() => scrollByCards(-1)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M15 6l-6 6 6 6" />
                </svg>
              </button>
              <button type="button" className="is-next" aria-label="Next videos" onClick={() => scrollByCards(1)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
            </div>
          )}
        </div>

        <div ref={scrollerRef} className="vr__track" onScroll={onScroll}>
          {videos.map((v) => (
            <button
              key={v.id}
              type="button"
              className="vr__card"
              onClick={() => setActiveVideo(v)}
              aria-label={`Play video review by ${v.guestName}`}
            >
              {v.posterUrl ? (
                <img src={v.posterUrl} alt="" loading="lazy" decoding="async" />
              ) : (
                <span className="vr__blank" />
              )}
              <span className="vr__shade" />
              <span className="vr__badge">
                {v.durationSec ? formatDuration(v.durationSec) : SOURCE_LABEL[v.sourceType] || v.sourceType}
              </span>
              <span className="vr__play" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24">
                  <path d="M8 5l12 7-12 7z" fill="#FFFFFF" />
                </svg>
              </span>
              <span className="vr__txt">
                <span className="vr__line">“{v.quote}”</span>
                <span className="vr__who">{String(v.guestName).toUpperCase()}</span>
                <span className="vr__hotel">{where(v)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      {activeVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Video review by ${activeVideo.guestName}`}
          className="vr-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveVideo(null);
          }}
        >
          <button type="button" className="vr-modal__close" aria-label="Close video player" onClick={() => setActiveVideo(null)}>
            CLOSE
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E6BE55" strokeWidth="1.4" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
          <div className="vr-modal__body">
            <div className="vr-modal__player">
              {activeVideo.sourceType === 'UPLOAD' ? (
                <video src={activeVideo.videoUrl} poster={activeVideo.posterUrl || undefined} controls autoPlay playsInline />
              ) : (
                <iframe
                  src={playerSrc(activeVideo)}
                  title={`Video review by ${activeVideo.guestName}`}
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              )}
            </div>
            <div className="vr-modal__info">
              <p className="vr__k">{where(activeVideo).toUpperCase()}</p>
              <p className="vr-modal__quote">“{activeVideo.quote}”</p>
              <p className="vr-modal__who">
                {activeVideo.guestName}
                {activeVideo.stayPeriod ? ` · ${activeVideo.stayPeriod}` : ''}
              </p>
              <a className="vr-modal__btn" href={activeVideo.hotel?.slug ? `/hotels/${activeVideo.hotel.slug}` : '/hotels'}>
                BOOK THIS STAY
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
