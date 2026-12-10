import React from 'react';
import { Link } from 'react-router-dom';

/**
 * Centred photo hero used by inner pages in the Hero A design
 * (Hotels, Destinations, Destination, Offers, Experiences, About).
 * The site header sits over it (`<SiteHeader solid={false} />`).
 */
export interface PageHeroCrumb {
  label: string;
  to?: string;
}

export function PageHero({
  image,
  imageAlt = '',
  crumbs,
  kicker,
  title,
  lead,
  height = 620,
  padBottom = 80,
  children,
}: {
  image: string;
  imageAlt?: string;
  crumbs: PageHeroCrumb[];
  kicker?: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  height?: number;
  /** Extra space at the bottom, e.g. for an overlapping booking bar. */
  padBottom?: number;
  children?: React.ReactNode;
}) {
  return (
    <section className="ph" style={{ height: `${height}px` }}>
      <img className="ph__img" src={image} alt={imageAlt} decoding="async" {...{ fetchpriority: 'high' }} />
      <div className="ph__shade" />
      <div className="ph__in pad" style={{ paddingBottom: `${padBottom}px` }}>
        <nav className="ph__crumbs" aria-label="Breadcrumb">
          {crumbs.map((c, i) => (
            <React.Fragment key={`${c.label}-${i}`}>
              {i > 0 && ' / '}
              {c.to ? <Link to={c.to}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
            </React.Fragment>
          ))}
        </nav>
        {kicker && <p className="ph__k">{kicker}</p>}
        <h1 className="ph__title serif">{title}</h1>
        {lead && <p className="ph__lead">{lead}</p>}
        {children}
      </div>
    </section>
  );
}
