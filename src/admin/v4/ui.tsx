import React, { useCallback, useEffect, useRef, useState } from 'react';
import { adminFetch } from '../AdminApi';

export type Notify = (msg: string, tone?: 'ok' | 'error') => void;

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  roleName: string;
  permissions: string[];
}

export const STATUS_META: Record<string, { label: string; color: string }> = {
  NEW: { label: 'New', color: '#3A6EA5' },
  CONTACTED: { label: 'Contacted', color: '#C08A2E' },
  QUALIFIED: { label: 'Qualified', color: '#C08A2E' },
  FOLLOW_UP: { label: 'Follow-up', color: '#C08A2E' },
  CONFIRMED: { label: 'Confirmed', color: '#2F7A47' },
  CONVERTED: { label: 'Converted', color: '#2F7A47' },
  CANCELLED: { label: 'Cancelled', color: '#8A8A80' },
  LOST: { label: 'Lost', color: '#A04A4A' },
};

export const EMAIL_META: Record<string, { label: string; color: string }> = {
  SENT: { label: 'Sent', color: '#2F7A47' },
  FAILED: { label: 'Failed', color: '#A04A4A' },
  PENDING: { label: 'Queued', color: '#C08A2E' },
  QUEUED: { label: 'Queued', color: '#C08A2E' },
  SKIPPED: { label: 'Off', color: '#8A8A80' },
  DISABLED: { label: 'Off', color: '#8A8A80' },
};

export function Pill({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="adm-pill" style={{ color, borderColor: color }}>
      <span className="adm-dot" style={{ background: color }} aria-hidden="true" />
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const m = STATUS_META[status] || { label: status, color: '#8A8A80' };
  return <Pill color={m.color}>{m.label}</Pill>;
}

export function EmailPill({ status }: { status?: string | null }) {
  const m = EMAIL_META[status || ''] || { label: status || '—', color: '#8A8A80' };
  return <Pill color={m.color}>{m.label}</Pill>;
}

export function Field({
  label,
  hint,
  children,
  full,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <label className={`adm-fld${full ? ' adm-full' : ''}`}>
      <span className="adm-k">{label}</span>
      {children}
      {hint && <span className="adm-hint">{hint}</span>}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`adm-switch${checked ? ' on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

export function ToggleRow({
  title,
  sub,
  checked,
  onChange,
}: {
  title: string;
  sub?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="adm-toggle-row">
      <div>
        <strong>{title}</strong>
        {sub && <p>{sub}</p>}
      </div>
      <Toggle checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

export function Card({
  title,
  action,
  children,
  className,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`adm-card${className ? ` ${className}` : ''}`}>
      {(title || action) && (
        <header className="adm-card-h">
          {title && <h2>{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="adm-empty">{children}</p>;
}

export function PageHead({ title, sub, actions }: { title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="adm-pagehead">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="adm-actions">{actions}</div>}
    </div>
  );
}

export function useAdminQuery<T>(url: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(url));
  const seq = useRef(0);

  const reload = useCallback(async () => {
    if (!url) return;
    const mySeq = ++seq.current;
    setLoading(true);
    try {
      const res = await adminFetch<{ data: T }>(url);
      if (mySeq === seq.current) {
        setData(res.data);
        setError(null);
      }
    } catch (e: any) {
      if (mySeq === seq.current) setError(e.message || 'Could not load data.');
    } finally {
      if (mySeq === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, setData, error, loading, reload };
}

export function fmtDate(v?: string | Date | null, withYear = false): string {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

export function fmtDateTime(v?: string | Date | null): string {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(v?: string | Date | null): string {
  if (!v) return '';
  const diff = Date.now() - new Date(v).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} d ago`;
}

export function digitsOnly(v?: string | null): string {
  return String(v || '').replace(/\D/g, '');
}

export function hasPerm(user: AdminUser | null, perm: string): boolean {
  if (!user) return false;
  if (user.roleName === 'Super Admin') return true;
  return Array.isArray(user.permissions) && user.permissions.includes(perm);
}

export function slugify(v: string): string {
  return v
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');
}

/** Upload a file to the media library and return the public URL. */
export async function uploadMedia(file: File, altText: string): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('altText', altText);
  const res = await adminFetch<{ data: { fileUrl: string } }>('/api/v1/media/upload', {
    method: 'POST',
    body: fd,
  });
  return res.data.fileUrl;
}

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input,select,textarea,button');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="adm-modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`adm-modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="adm-x" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
