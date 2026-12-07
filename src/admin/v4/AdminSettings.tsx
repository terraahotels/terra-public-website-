import React, { useEffect, useMemo, useRef, useState } from 'react';
import { adminFetch } from '../AdminApi';
import { AdminUser, Card, Empty, Field, Notify, PageHead, ToggleRow, Toggle, fmtDateTime } from './ui';

const SECTIONS = [
  { key: 'smtp', label: 'Email (SMTP)', superOnly: true },
  { key: 'whatsapp', label: 'WhatsApp', superOnly: true },
  { key: 'templates', label: 'Email templates', superOnly: false },
  { key: 'booking-form', label: 'Booking form', superOnly: false },
  { key: 'reviews', label: 'Review sources', superOnly: false },
] as const;

const WA_FIELDS = ['hotel', 'check_in', 'check_out', 'nights', 'adults', 'children', 'rooms', 'name', 'phone', 'email', 'request', 'ref'];

const SAMPLE: Record<string, string> = {
  hotel: 'Tree Valley by Terraa Hotels',
  destination: 'Manali',
  check_in: '18 Dec 2026',
  check_out: '21 Dec 2026',
  nights: '3',
  adults: '2',
  children: '0',
  rooms: '1',
  name: 'Aarav Sharma',
  phone: '+91 98765 43210',
  email: 'aarav@example.com',
  request: 'Valley-facing room if available',
  ref: 'TH-REQ-000128',
};

function fill(tpl: string) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => SAMPLE[k] ?? `{{${k}}}`);
}

function useSettings<T>(group: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setData(null);
    setError(null);
    adminFetch<{ data: T }>(`/api/v1/admin/settings/${group}`)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message));
  }, [group]);
  return { data, setData, error };
}

async function saveGroup<T>(group: string, body: unknown): Promise<T> {
  const r = await adminFetch<{ data: T }>(`/api/v1/admin/settings/${group}`, { method: 'PUT', body: JSON.stringify(body) });
  return r.data;
}

export function AdminSettings({
  user,
  notify,
  section,
  go,
}: {
  user: AdminUser;
  notify: Notify;
  section?: string;
  go: (p: string) => void;
}) {
  const isSuper = user.roleName === 'Super Admin';
  const available = SECTIONS.filter((s) => isSuper || !s.superOnly);
  const active = available.find((s) => s.key === section)?.key || available[0]?.key;

  return (
    <div className="adm-stack">
      <PageHead title="Settings" sub="Booking notifications, WhatsApp hand-off and booking form options." />
      <div className="adm-settings">
        <nav className="adm-subnav" aria-label="Settings sections">
          {available.map((s) => (
            <button key={s.key} type="button" className={active === s.key ? 'on' : ''} aria-current={active === s.key ? 'page' : undefined} onClick={() => go(`/admin/settings/${s.key}`)}>
              {s.label}
            </button>
          ))}
          {!isSuper && <p className="adm-hint">Email and WhatsApp settings are managed by a Super Admin.</p>}
        </nav>
        <div>
          {active === 'smtp' && <SmtpSection user={user} notify={notify} />}
          {active === 'whatsapp' && <WhatsAppSection notify={notify} />}
          {active === 'templates' && <TemplatesSection notify={notify} />}
          {active === 'booking-form' && <BookingFormSection notify={notify} />}
          {active === 'reviews' && <ReviewSourcesSection notify={notify} />}
        </div>
      </div>
    </div>
  );
}

interface SmtpData {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  hasPassword: boolean;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  teamRecipients: string;
  guestEmailEnabled: boolean;
  teamEmailEnabled: boolean;
  whatsappRedirectEnabled: boolean;
}

function SmtpSection({ user, notify }: { user: AdminUser; notify: Notify }) {
  const { data, setData, error } = useSettings<SmtpData>('smtp');
  const [password, setPassword] = useState('');
  const [testTo, setTestTo] = useState(user.email);
  const [busy, setBusy] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string; at: Date } | null>(null);

  if (error) return <Card><Empty>{error}</Empty></Card>;
  if (!data) return <p className="adm-loading">Loading…</p>;

  const set = (k: keyof SmtpData, v: any) => setData({ ...data, [k]: v });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save');
    try {
      const next = await saveGroup<SmtpData>('smtp', { ...data, password: password || undefined });
      setData(next);
      setPassword('');
      notify('Email settings saved.');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy('test');
    try {
      await adminFetch('/api/v1/admin/settings/smtp/test', { method: 'POST', body: JSON.stringify({ to: testTo }) });
      setTestResult({ ok: true, msg: `Test email sent to ${testTo}. Check the inbox (and spam folder).`, at: new Date() });
    } catch (err: any) {
      setTestResult({ ok: false, msg: err.message, at: new Date() });
    } finally {
      setBusy(null);
    }
  };

  return (
    <form className="adm-stack" onSubmit={save}>
      <Card title="SMTP server" action={<label className="adm-inline"><Toggle checked={data.enabled} onChange={(v) => set('enabled', v)} label="Enable SMTP sending" /><small>{data.enabled ? 'Sending on' : 'Sending off'}</small></label>}>
        <div className="adm-form-grid">
          <Field label="Host" hint="Hostinger: smtp.hostinger.com">
            <input className="adm-input" value={data.host} onChange={(e) => set('host', e.target.value)} placeholder="smtp.hostinger.com" />
          </Field>
          <Field label="Port" hint="465 (SSL) or 587 (STARTTLS)">
            <input
              className="adm-input"
              type="number"
              value={data.port}
              onChange={(e) => {
                const port = Number(e.target.value);
                setData({ ...data, port, secure: port === 465 ? true : port === 587 ? false : data.secure });
              }}
            />
          </Field>
          <Field label="Username">
            <input className="adm-input" autoComplete="off" value={data.user} onChange={(e) => set('user', e.target.value)} />
          </Field>
          <Field label="Password" hint={data.hasPassword ? 'A password is saved. Leave blank to keep it.' : 'No password saved yet.'}>
            <input
              className="adm-input"
              type="password"
              autoComplete="new-password"
              value={password}
              placeholder={data.hasPassword ? '••••••••' : ''}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <label className="adm-check adm-full">
            <input type="checkbox" checked={data.secure} onChange={(e) => set('secure', e.target.checked)} /> Use SSL/TLS from the start (port 465)
          </label>
          <Field label="From name">
            <input className="adm-input" value={data.fromName} onChange={(e) => set('fromName', e.target.value)} />
          </Field>
          <Field label="From email" hint="Must be a mailbox on your domain">
            <input className="adm-input" type="email" value={data.fromEmail} onChange={(e) => set('fromEmail', e.target.value)} />
          </Field>
          <Field label="Reply-to (optional)">
            <input className="adm-input" type="email" value={data.replyTo} onChange={(e) => set('replyTo', e.target.value)} />
          </Field>
          <Field label="Team recipients" hint="Comma-separated. Used for requests without a hotel-specific reservation email.">
            <input className="adm-input" value={data.teamRecipients} onChange={(e) => set('teamRecipients', e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card title="Send a test email">
        <div className="adm-inline wrap">
          <input className="adm-input" type="email" aria-label="Test recipient" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
          <button type="button" className="adm-btn-o" disabled={busy === 'test' || !testTo.includes('@')} onClick={test}>
            {busy === 'test' ? 'Sending…' : 'Send test'}
          </button>
        </div>
        <p className="adm-hint">Save your changes first. The test uses the saved settings.</p>
        {testResult && (
          <p className={`adm-banner ${testResult.ok ? 'ok' : 'error'}`} role="status">
            {testResult.msg} <small>({fmtDateTime(testResult.at)})</small>
          </p>
        )}
      </Card>

      <Card title="When a guest submits a request">
        <ToggleRow title="Email the guest a confirmation of their request" sub="Says the request was received, not that the room is booked." checked={data.guestEmailEnabled} onChange={(v) => set('guestEmailEnabled', v)} />
        <ToggleRow title="Email the reservations team" sub="Goes to the hotel's reservation email when set, otherwise to the team recipients above." checked={data.teamEmailEnabled} onChange={(v) => set('teamEmailEnabled', v)} />
        <ToggleRow title="Open WhatsApp after submit" sub="The guest continues the conversation on WhatsApp with the request pre-filled." checked={data.whatsappRedirectEnabled} onChange={(v) => set('whatsappRedirectEnabled', v)} />
      </Card>

      <div className="adm-row-end sticky">
        <button type="submit" className="adm-btn" disabled={busy === 'save'}>
          {busy === 'save' ? 'Saving…' : 'Save email settings'}
        </button>
      </div>
    </form>
  );
}

interface WaData {
  defaultNumber: string;
  routing: 'PER_HOTEL' | 'DEFAULT_ONLY';
  afterSubmit: 'AUTO_OPEN' | 'BUTTON_ONLY';
  desktopMode: 'WEB' | 'QR';
  messageTemplate: string;
  hotels: Array<{ id: string; name: string; city: string; whatsappNumber: string | null }>;
}

function WhatsAppSection({ notify }: { notify: Notify }) {
  const { data, setData, error } = useSettings<WaData>('whatsapp');
  const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const preview = useMemo(() => (data ? fill(data.messageTemplate) : ''), [data]);

  if (error) return <Card><Empty>{error}</Empty></Card>;
  if (!data) return <p className="adm-loading">Loading…</p>;

  const set = (k: keyof WaData, v: any) => setData({ ...data, [k]: v });

  const insert = (field: string) => {
    const el = ta.current;
    const token = `{{${field}}}`;
    if (!el) return set('messageTemplate', data.messageTemplate + token);
    const s = el.selectionStart ?? data.messageTemplate.length;
    const e = el.selectionEnd ?? s;
    const next = data.messageTemplate.slice(0, s) + token + data.messageTemplate.slice(e);
    set('messageTemplate', next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + token.length, s + token.length);
    });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = data.defaultNumber.replace(/\D/g, '');
    if (digits.length < 10) {
      notify('Enter the default WhatsApp number with country code, e.g. 919876543210.', 'error');
      return;
    }
    setBusy(true);
    try {
      const next = await saveGroup<Omit<WaData, 'hotels'>>('whatsapp', {
        defaultNumber: digits,
        routing: data.routing,
        afterSubmit: data.afterSubmit,
        desktopMode: data.desktopMode,
        messageTemplate: data.messageTemplate,
      });
      setData({ ...data, ...next });
      notify('WhatsApp settings saved.');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="adm-stack" onSubmit={save}>
      <Card title="Routing">
        <div className="adm-form-grid">
          <Field label="Default WhatsApp number" hint="Digits with country code, no + or spaces.">
            <input className="adm-input mono" inputMode="numeric" value={data.defaultNumber} onChange={(e) => set('defaultNumber', e.target.value.replace(/\D/g, ''))} placeholder="919876543210" />
          </Field>
          <Field label="Which number receives requests">
            <select className="adm-input" value={data.routing} onChange={(e) => set('routing', e.target.value)}>
              <option value="PER_HOTEL">The hotel's own number (default if none)</option>
              <option value="DEFAULT_ONLY">Always the default number</option>
            </select>
          </Field>
          <Field label="After the guest submits">
            <select className="adm-input" value={data.afterSubmit} onChange={(e) => set('afterSubmit', e.target.value)}>
              <option value="AUTO_OPEN">Open WhatsApp automatically</option>
              <option value="BUTTON_ONLY">Show a "Continue on WhatsApp" button</option>
            </select>
          </Field>
          <Field label="On desktop">
            <select className="adm-input" value={data.desktopMode} onChange={(e) => set('desktopMode', e.target.value)}>
              <option value="WEB">Open WhatsApp Web</option>
              <option value="QR">Show a QR code to scan with the phone</option>
            </select>
          </Field>
        </div>
        {data.routing === 'PER_HOTEL' && (
          <ul className="adm-list compact">
            {data.hotels.map((h) => (
              <li key={h.id}>
                <span>
                  <strong>{h.name}</strong> · {h.city}
                </span>
                <span className="mono">{h.whatsappNumber ? `+${h.whatsappNumber}` : <span className="muted">uses default</span>}</span>
              </li>
            ))}
            <li className="adm-hint">Change a hotel's number under Hotels → Contact &amp; routing.</li>
          </ul>
        )}
      </Card>

      <Card title="Message template">
        <div className="adm-wa-edit">
          <div>
            <textarea ref={ta} className="adm-input mono" rows={12} value={data.messageTemplate} onChange={(e) => set('messageTemplate', e.target.value)} aria-label="WhatsApp message template" />
            <span className="adm-k">Insert field</span>
            <div className="adm-chips">
              {WA_FIELDS.map((f) => (
                <button key={f} type="button" className="adm-chip" onClick={() => insert(f)}>
                  {`{{${f}}}`}
                </button>
              ))}
            </div>
          </div>
          <div className="adm-wa-preview" aria-label="Preview">
            <span className="adm-k">Preview</span>
            <div className="adm-wa-screen">
              <div className="adm-wa-bubble">{preview}</div>
            </div>
          </div>
        </div>
      </Card>

      <div className="adm-row-end sticky">
        <button type="submit" className="adm-btn" disabled={busy}>
          {busy ? 'Saving…' : 'Save WhatsApp settings'}
        </button>
      </div>
    </form>
  );
}

interface Tpl {
  eventKey: string;
  subject: string;
  bodyHtml: string;
  enabled: boolean;
  previewHtml: string;
}

function TemplatesSection({ notify }: { notify: Notify }) {
  const { data, setData, error } = useSettings<{ guest: Tpl | null; team: Tpl | null }>('templates');
  const [which, setWhich] = useState<'guest' | 'team'>('guest');
  const [busy, setBusy] = useState(false);

  if (error) return <Card><Empty>{error}</Empty></Card>;
  if (!data) return <p className="adm-loading">Loading…</p>;

  const tpl: Tpl =
    data[which] ||
    ({
      eventKey: which === 'team' ? 'BOOKING_REQUEST_TEAM' : 'BOOKING_REQUEST_GUEST',
      subject: '',
      bodyHtml: '',
      enabled: true,
      previewHtml: '',
    } as Tpl);
  const set = (k: keyof Tpl, v: any) => setData({ ...data, [which]: { ...tpl, [k]: v } });

  const save = async () => {
    setBusy(true);
    try {
      await saveGroup('templates', { eventKey: tpl.eventKey, subject: tpl.subject, bodyHtml: tpl.bodyHtml, enabled: tpl.enabled });
      const fresh = await adminFetch<{ data: { guest: Tpl | null; team: Tpl | null } }>('/api/v1/admin/settings/templates');
      setData(fresh.data);
      notify('Template saved.');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-stack">
      <div className="adm-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={which === 'guest'} className={which === 'guest' ? 'on' : ''} onClick={() => setWhich('guest')}>
          Guest email
        </button>
        <button type="button" role="tab" aria-selected={which === 'team'} className={which === 'team' ? 'on' : ''} onClick={() => setWhich('team')}>
          Team alert
        </button>
      </div>
      <div className="adm-tpl">
        <Card>
          <div className="adm-form-grid one">
            <ToggleRow title="Send this email" checked={tpl.enabled} onChange={(v) => set('enabled', v)} />
            <Field label="Subject" hint="Fields like {{ref}} and {{hotel}} are filled in automatically.">
              <input className="adm-input" value={tpl.subject} onChange={(e) => set('subject', e.target.value)} />
            </Field>
            <Field label="Body (HTML)" hint="Available: {{name}} {{ref}} {{hotel}} {{check_in}} {{check_out}} {{nights}} {{adults}} {{children}} {{rooms}} {{phone}} {{email}} {{request}}">
              <textarea className="adm-input mono" rows={14} value={tpl.bodyHtml} onChange={(e) => set('bodyHtml', e.target.value)} />
            </Field>
            <div className="adm-row-end">
              <button type="button" className="adm-btn" disabled={busy || !tpl.subject.trim()} onClick={save}>
                {busy ? 'Saving…' : 'Save template'}
              </button>
            </div>
          </div>
        </Card>
        <Card title="Preview (sample data, last saved version)">
          {tpl.previewHtml ? (
            <iframe className="adm-email-frame" title="Email preview" sandbox="" srcDoc={tpl.previewHtml} />
          ) : (
            <Empty>Save the template to see a preview.</Empty>
          )}
        </Card>
      </div>
    </div>
  );
}

interface FormCfg {
  maxRooms: number;
  maxGuestsPerRoom: number;
  maxNights: number;
  emailRequired: boolean;
  consentText: string;
  turnstileEnabled: boolean;
  duplicateWindowMinutes: number;
  thankYouHeadline: string;
  thankYouSubtext: string;
}

function BookingFormSection({ notify }: { notify: Notify }) {
  const { data, setData, error } = useSettings<FormCfg>('booking-form');
  const [busy, setBusy] = useState(false);
  if (error) return <Card><Empty>{error}</Empty></Card>;
  if (!data) return <p className="adm-loading">Loading…</p>;
  const set = (k: keyof FormCfg, v: any) => setData({ ...data, [k]: v });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setData(await saveGroup<FormCfg>('booking-form', data));
      notify('Booking form settings saved.');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="adm-stack" onSubmit={save}>
      <Card title="Limits">
        <div className="adm-form-grid">
          <Field label="Max rooms per request">
            <input className="adm-input" type="number" min={1} max={20} value={data.maxRooms} onChange={(e) => set('maxRooms', Number(e.target.value))} />
          </Field>
          <Field label="Max guests per room">
            <input className="adm-input" type="number" min={1} max={12} value={data.maxGuestsPerRoom} onChange={(e) => set('maxGuestsPerRoom', Number(e.target.value))} />
          </Field>
          <Field label="Max nights">
            <input className="adm-input" type="number" min={1} max={90} value={data.maxNights} onChange={(e) => set('maxNights', Number(e.target.value))} />
          </Field>
          <Field label="Duplicate window (minutes)" hint="Repeat submissions in this window return the same reference.">
            <input className="adm-input" type="number" min={1} max={1440} value={data.duplicateWindowMinutes} onChange={(e) => set('duplicateWindowMinutes', Number(e.target.value))} />
          </Field>
        </div>
      </Card>
      <Card title="Fields & protection">
        <ToggleRow title="Email address is required" sub="When off, guests can submit with phone only." checked={data.emailRequired} onChange={(v) => set('emailRequired', v)} />
        <ToggleRow title="Cloudflare Turnstile check" sub="Needs TURNSTILE keys in the server environment." checked={data.turnstileEnabled} onChange={(v) => set('turnstileEnabled', v)} />
        <Field label="Consent text shown under the form">
          <textarea className="adm-input" rows={2} value={data.consentText} onChange={(e) => set('consentText', e.target.value)} />
        </Field>
      </Card>
      <Card title="Thank-you message">
        <div className="adm-form-grid one">
          <Field label="Headline">
            <input className="adm-input" value={data.thankYouHeadline} onChange={(e) => set('thankYouHeadline', e.target.value)} />
          </Field>
          <Field label="Sub-text">
            <textarea className="adm-input" rows={2} value={data.thankYouSubtext} onChange={(e) => set('thankYouSubtext', e.target.value)} />
          </Field>
        </div>
      </Card>
      <div className="adm-row-end sticky">
        <button type="submit" className="adm-btn" disabled={busy}>
          {busy ? 'Saving…' : 'Save booking form'}
        </button>
      </div>
    </form>
  );
}

interface ReviewCfg {
  googleRating: string;
  googleCount: string;
  googleProfileUrl: string;
  tripadvisorRating: string;
  tripadvisorCount: string;
  tripadvisorProfileUrl: string;
}

function ReviewSourcesSection({ notify }: { notify: Notify }) {
  const { data, setData, error } = useSettings<ReviewCfg>('reviews');
  const [busy, setBusy] = useState(false);
  if (error) return <Card><Empty>{error}</Empty></Card>;
  if (!data) return <p className="adm-loading">Loading…</p>;
  const set = (k: keyof ReviewCfg, v: string) => setData({ ...data, [k]: v });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const k of ['googleRating', 'tripadvisorRating'] as const) {
      const v = data[k].trim();
      if (v && !(Number(v) >= 1 && Number(v) <= 5)) {
        notify('Ratings must be between 1 and 5, or left blank.', 'error');
        return;
      }
    }
    setBusy(true);
    try {
      setData(await saveGroup<ReviewCfg>('reviews', data));
      notify('Review sources saved.');
    } catch (err: any) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="adm-stack" onSubmit={save}>
      <Card title="Public ratings">
        <p className="adm-hint">
          Copy these from your live Google Business and Tripadvisor profiles. Leave a source blank to hide it on the website. Never
          enter figures you can't link to.
        </p>
        <div className="adm-form-grid">
          <Field label="Google rating">
            <input className="adm-input" inputMode="decimal" placeholder="e.g. 4.6" value={data.googleRating} onChange={(e) => set('googleRating', e.target.value)} />
          </Field>
          <Field label="Google review count">
            <input className="adm-input" inputMode="numeric" value={data.googleCount} onChange={(e) => set('googleCount', e.target.value)} />
          </Field>
          <Field label="Google profile URL" full>
            <input className="adm-input" type="url" value={data.googleProfileUrl} onChange={(e) => set('googleProfileUrl', e.target.value)} />
          </Field>
          <Field label="Tripadvisor rating">
            <input className="adm-input" inputMode="decimal" value={data.tripadvisorRating} onChange={(e) => set('tripadvisorRating', e.target.value)} />
          </Field>
          <Field label="Tripadvisor review count">
            <input className="adm-input" inputMode="numeric" value={data.tripadvisorCount} onChange={(e) => set('tripadvisorCount', e.target.value)} />
          </Field>
          <Field label="Tripadvisor profile URL" full>
            <input className="adm-input" type="url" value={data.tripadvisorProfileUrl} onChange={(e) => set('tripadvisorProfileUrl', e.target.value)} />
          </Field>
        </div>
      </Card>
      <div className="adm-row-end sticky">
        <button type="submit" className="adm-btn" disabled={busy}>
          {busy ? 'Saving…' : 'Save review sources'}
        </button>
      </div>
    </form>
  );
}
