import { useEffect, useRef, useState } from 'react';
import { Check, FileText, ImagePlus, Loader2, X } from 'lucide-react';
import { auth } from '../firebase';
import { recipeAiUrl } from '../config';
import { useApp } from '../store';
import { addTrip, addTripItem } from '../actions';
import { Field, Sheet, useToast } from '../components/ui';
import { todayStr } from '../lib/dates';
import { BOOKING_TYPES } from '../lib/trips';

const MAX_FILES = 12;

function loadImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      res(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      rej(e);
    };
    img.src = url;
  });
}

function jpeg(img, max, q) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}

const readData = (file) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });

export async function prepareFile(file) {
  if (file.type === 'application/pdf') {
    const url = await readData(file);
    return { name: file.name || 'PDF', mime: 'application/pdf', send: url, keep: url.length < 900000 ? url : null };
  }
  const img = await loadImage(file);
  const send = jpeg(img, 2000, 0.85);
  let keep = jpeg(img, 1400, 0.72);
  if (keep.length > 850000) keep = jpeg(img, 1000, 0.6);
  return { name: file.name || 'Screenshot', mime: 'image/jpeg', send, keep, thumb: jpeg(img, 240, 0.7) };
}

const b64 = (url) => url.slice(url.indexOf(',') + 1);

export function takeSharedFiles() {
  return new Promise((resolve) => {
    if (!('caches' in window)) return resolve({ files: [], text: '' });
    caches
      .open('tiktik-share')
      .then(async (c) => {
        const keys = await c.keys();
        const files = [];
        let text = '';
        for (const k of keys) {
          const r = await c.match(k);
          if (k.url.endsWith('/shared-text')) text = await r.text();
          else {
            const blob = await r.blob();
            files.push(new File([blob], decodeURIComponent(r.headers.get('x-name') || 'file'), { type: blob.type }));
          }
          await c.delete(k);
        }
        resolve({ files, text });
      })
      .catch(() => resolve({ files: [], text: '' }));
  });
}

export default function TripImport({ onClose, onDone, initial }) {
  const { ctx, trips } = useApp();
  const toast = useToast();
  const [text, setText] = useState(initial?.text || '');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [keep, setKeep] = useState(false);
  const input = useRef(null);

  const addFiles = async (list) => {
    const picked = [...list].filter((f) => /^image\//.test(f.type) || f.type === 'application/pdf').slice(0, MAX_FILES - files.length);
    if (!picked.length) return;
    setBusy(true);
    try {
      const ready = [];
      for (const f of picked) {
        try {
          ready.push(await prepareFile(f));
        } catch {}
      }
      setFiles((p) => [...p, ...ready].slice(0, MAX_FILES));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (initial?.files?.length) addFiles(initial.files);
  }, []);

  const onPaste = (e) => {
    const imgs = [...(e.clipboardData?.files || [])];
    if (imgs.length) {
      e.preventDefault();
      addFiles(imgs);
    }
  };

  const read = async () => {
    setBusy(true);
    setError('');
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(`${recipeAiUrl.replace(/\/+$/, '')}/trips/import`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          text,
          today: todayStr(),
          trips: trips.map((t) => ({ id: t.id, name: t.name, from: t.from, to: t.to })),
          files: files.map((f) => ({ mime: f.mime, data: b64(f.send) })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const map = {
          quota: __t('The free AI quota for today is used up. Try again tomorrow.'),
          busy: __t('The AI is busy right now. Try again in a minute.'),
          not_found: __t('The reader is not set up yet.'),
        };
        setError(map[data.error] || (res.status === 404 ? map.not_found : __t('Could not read it. Try again.')));
        return;
      }
      const tripIds = new Set(trips.map((t) => t.id));
      const newTrips = (data.newTrips || []).map((t) => ({ ...t, key: String(t.key) }));
      const items = (data.items || []).map((it, i) => ({
        _id: i,
        _on: true,
        type: BOOKING_TYPES.some((b) => b.id === it.type) ? it.type : 'other',
        title: it.title || '',
        date: it.date || '',
        time: it.time || '',
        endDate: it.endDate || '',
        ref: it.ref || '',
        cost: it.cost ?? '',
        link: it.link || '',
        notes: it.notes || '',
        sources: (it.sources || []).filter((n) => Number.isInteger(n) && n >= 0 && n < files.length),
        target: it.tripId && tripIds.has(it.tripId) ? it.tripId : it.newTrip && newTrips.some((t) => t.key === String(it.newTrip)) ? `new:${it.newTrip}` : trips[0]?.id || (newTrips[0] ? `new:${newTrips[0].key}` : 'new:auto'),
      }));
      if (!items.length) {
        setError(__t('No booking found in what you gave me.'));
        return;
      }
      if (items.some((it) => it.target === 'new:auto')) {
        const ds = items.map((it) => it.date).filter(Boolean).sort();
        newTrips.push({ key: 'auto', name: __t('New trip'), emoji: '✈️', from: ds[0] || null, to: ds[ds.length - 1] || null });
      }
      setResult({ items, newTrips });
    } catch {
      setError(__t('Could not read it. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  };

  const setItem = (id, patch) => setResult((r) => ({ ...r, items: r.items.map((it) => (it._id === id ? { ...it, ...patch } : it)) }));
  const setTrip = (key, patch) => setResult((r) => ({ ...r, newTrips: r.newTrips.map((t) => (t.key === key ? { ...t, ...patch } : t)) }));

  const save = () => {
    const chosen = result.items.filter((it) => it._on && it.title.trim());
    if (!chosen.length) return;
    const made = {};
    let firstTrip = null;
    for (const it of chosen) {
      let tid = it.target;
      if (tid.startsWith('new:')) {
        const key = tid.slice(4);
        if (!made[key]) {
          const t = result.newTrips.find((x) => x.key === key) || { name: __t('New trip') };
          const ds = chosen.filter((x) => x.target === tid).flatMap((x) => [x.date, x.endDate]).filter(Boolean).sort();
          made[key] = addTrip(ctx, { name: t.name || __t('New trip'), emoji: t.emoji || '✈️', from: t.from || ds[0] || null, to: t.to || ds[ds.length - 1] || null });
        }
        tid = made[key];
      }
      firstTrip = firstTrip || tid;
      const data = {
        type: it.type,
        title: it.title.trim(),
        date: it.date || null,
        time: it.time || null,
        endDate: it.endDate || null,
        ref: it.ref || null,
        cost: it.cost !== '' && it.cost != null ? Number(String(it.cost).replace(',', '.')) || null : null,
        link: it.link || null,
        notes: it.notes || null,
      };
      const itemId = addTripItem(ctx, tid, 'booking', data);
      if (keep)
        it.sources.forEach((n) => {
          const f = files[n];
          if (f?.keep) addTripItem(ctx, tid, 'file', { itemId, name: f.name, mime: f.mime, data: f.keep });
        });
    }
    toast(chosen.length === 1 ? __t('1 booking added') : __tt('{0} bookings added', [chosen.length]));
    onDone?.(firstTrip);
    onClose();
  };

  const tripOptions = [...trips.map((t) => ({ id: t.id, name: `${t.emoji || '✈️'} ${t.name}` })), ...(result?.newTrips || []).map((t) => ({ id: `new:${t.key}`, name: `➕ ${t.name}` }))];

  return (
    <Sheet
      open
      onClose={onClose}
      title={__t('📩 From email')}
      footer={
        result ? (
          <>
            <button className="btn ghost" onClick={() => setResult(null)}>
              {__t('Back')}
            </button>
            <button className="btn primary grow" onClick={save} disabled={!result.items.some((it) => it._on)}>
              <Check size={16} /> {__tt('Add {0}', [result.items.filter((it) => it._on).length])}
            </button>
          </>
        ) : (
          <>
            <button className="btn ghost" onClick={onClose}>
              Cancel
            </button>
            <button className="btn primary grow" onClick={read} disabled={busy || (!text.trim() && !files.length)}>
              {busy ? <Loader2 size={16} className="spin" /> : '✨'} {busy ? __t('Reading…') : __t('Read')}
            </button>
          </>
        )
      }
    >
      {!result && (
        <div className="event-form" onPaste={onPaste}>
          <p className="muted small">{__t('Paste the text of booking emails, or add screenshots / PDFs. You can add many at once, even of different bookings.')}</p>
          <div className="import-files">
            {files.map((f, i) => (
              <div key={i} className="import-thumb">
                {f.thumb ? <img src={f.thumb} alt="" /> : <FileText size={28} />}
                <button type="button" aria-label="Remove" onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}>
                  <X size={14} />
                </button>
              </div>
            ))}
            {files.length < MAX_FILES && (
              <button type="button" className="import-add" onClick={() => input.current?.click()} disabled={busy}>
                <ImagePlus size={22} />
                <span>{__t('Screenshots / PDF')}</span>
              </button>
            )}
            <input
              ref={input}
              type="file"
              accept="image/*,application/pdf"
              multiple
              hidden
              onChange={(e) => {
                addFiles(e.target.files || []);
                e.target.value = '';
              }}
            />
          </div>
          <Field label="Email text">
            <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={__t('Paste one or more emails here…')} />
          </Field>
          {error && <p className="form-error">{error}</p>}
        </div>
      )}
      {result && (
        <div className="event-form">
          {result.newTrips.map((t) => (
            <div key={t.key} className="import-newtrip">
              <span className="muted small">{__t('New trip')}</span>
              <div className="event-row">
                <input className="emoji-input" value={t.emoji || ''} onChange={(e) => setTrip(t.key, { emoji: e.target.value })} aria-label="Emoji" />
                <input value={t.name || ''} onChange={(e) => setTrip(t.key, { name: e.target.value })} aria-label="Trip name" />
              </div>
            </div>
          ))}
          {result.items.map((it) => (
            <div key={it._id} className={`card import-item ${it._on ? '' : 'off'}`}>
              <label className="import-check">
                <input type="checkbox" checked={it._on} onChange={(e) => setItem(it._id, { _on: e.target.checked })} />
                <select value={it.type} onChange={(e) => setItem(it._id, { type: e.target.value })} aria-label="Type">
                  {BOOKING_TYPES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.icon} {b.el}
                    </option>
                  ))}
                </select>
                <input className="grow" value={it.title} onChange={(e) => setItem(it._id, { title: e.target.value })} aria-label="Title" />
              </label>
              {it._on && (
                <>
                  <div className="event-row">
                    <Field label="Date">
                      <input type="date" value={it.date} onChange={(e) => setItem(it._id, { date: e.target.value })} />
                    </Field>
                    <Field label="Time">
                      <input type="time" value={it.time} onChange={(e) => setItem(it._id, { time: e.target.value })} />
                    </Field>
                    <Field label="Until">
                      <input type="date" value={it.endDate} onChange={(e) => setItem(it._id, { endDate: e.target.value })} />
                    </Field>
                  </div>
                  <div className="event-row">
                    <Field label="Confirmation code">
                      <input value={it.ref} onChange={(e) => setItem(it._id, { ref: e.target.value })} />
                    </Field>
                    <Field label="Cost €">
                      <input inputMode="decimal" value={it.cost} onChange={(e) => setItem(it._id, { cost: e.target.value })} />
                    </Field>
                  </div>
                  {it.notes && <p className="muted small">{it.notes}</p>}
                  <Field label="Trip">
                    <select value={it.target} onChange={(e) => setItem(it._id, { target: e.target.value })}>
                      {tripOptions.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                </>
              )}
            </div>
          ))}
          {files.length > 0 && (
            <label className="import-keep">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
              <span>{__t('Keep the screenshots / PDFs in the bookings')}</span>
            </label>
          )}
        </div>
      )}
    </Sheet>
  );
}

export function Attachments({ files }) {
  const open = (f) => {
    const [head, data] = f.data.split(',');
    const bin = atob(data);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([arr], { type: head.slice(5, head.indexOf(';')) }));
    window.open(url, '_blank');
  };
  if (!files.length) return null;
  return (
    <div className="import-files">
      {files.map((f) => (
        <button type="button" key={f.id} className="import-thumb" onClick={() => open(f)} aria-label={f.name}>
          {f.mime === 'application/pdf' ? <FileText size={28} /> : <img src={f.data} alt="" />}
        </button>
      ))}
    </div>
  );
}
