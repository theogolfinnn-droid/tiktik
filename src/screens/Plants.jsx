import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Droplets, Lightbulb, Pencil, Plus, Sprout, Trash2, Undo2 } from 'lucide-react';
import { useApp } from '../store';
import { addPlant, deletePlant, seedPlants, unwaterPlant, updatePlant, waterPlant } from '../actions';
import { Empty, Field, Sheet, useConfirm, useToast } from '../components/ui';
import { todayStr } from '../lib/dates';
import { addDaysStr, DEFAULT_PLANTS, GENERAL_TIPS, glassesText, intervalText, plantStatus, SEASON_IDS, SEASON_INFO, seasonOf } from '../lib/plants';

const dayFmt = new Intl.DateTimeFormat('el-GR', { weekday: 'short', day: 'numeric', month: 'numeric' });
const fmt = (s) => dayFmt.format(new Date(`${s}T12:00:00`));

export function whenText(st, today) {
  if (st.state === 'unknown') return __t('When did you last water it?');
  if (st.state === 'late') return __t('Water it — check the soil first');
  if (st.state === 'check') return st.check === today && st.inDays === 0 ? __t('Check the soil today') : __t('Check the soil — water if dry');
  if (st.inDays === 1) return __t('Next check tomorrow');
  return __tt('Next check {0} · in {1} days', [fmt(st.check), st.inDays]);
}

const sinceText = (st, p, memberMap) => {
  if (!p.lastWatered) return null;
  const who = memberMap[p.lastBy]?.name;
  const ago = st.since === 0 ? __t('today') : st.since === 1 ? __t('yesterday') : __tt('{0} days ago', [st.since]);
  return who ? __tt('Watered {0} by {1}', [ago, who]) : __tt('Watered {0}', [ago]);
};

const ORDER = { late: 0, check: 1, unknown: 2, ok: 3, none: 4 };

export function usePlantStatuses() {
  const { plants } = useApp();
  const today = todayStr();
  return useMemo(
    () =>
      plants
        .map((p) => ({ p, st: plantStatus(p, today) }))
        .sort((a, b) => ORDER[a.st.state] - ORDER[b.st.state] || (a.st.check || '').localeCompare(b.st.check || '') || (a.p.order ?? 99) - (b.p.order ?? 99)),
    [plants, today]
  );
}

export default function Plants() {
  const { ctx, household, loaded, memberMap } = useApp();
  const toast = useToast();
  const today = todayStr();
  const season = seasonOf(today);
  const list = usePlantStatuses();
  const [open, setOpen] = useState(null);
  const [tips, setTips] = useState(false);
  const seeded = useRef(false);

  useEffect(() => {
    if (loaded.plants && list.length === 0 && !household?.plantsSeeded && !seeded.current) {
      seeded.current = true;
      seedPlants(ctx, DEFAULT_PLANTS);
    }
  }, [loaded.plants, list.length, household?.plantsSeeded]);

  const water = (p, date = today) => {
    waterPlant(ctx, p, date);
    toast(__tt('💧 {0} watered', [p.name]), { action: { label: __t('Undo'), onClick: () => unwaterPlant(ctx, { ...p, history: [{ date, by: ctx.uid }, ...(p.history || [])] }, date) } });
  };
  const snooze = (p) => {
    updatePlant(ctx, p, { snoozeUntil: addDaysStr(today, 2) });
    toast(__t('OK, I will remind you to check again in 2 days'));
  };

  const groups = [
    { id: 'late', title: 'Needs water', list: list.filter((x) => x.st.state === 'late') },
    { id: 'check', title: 'Check the soil', list: list.filter((x) => x.st.state === 'check') },
    { id: 'unknown', title: 'When did you water them?', list: list.filter((x) => x.st.state === 'unknown') },
    { id: 'ok', title: 'All good for now', list: list.filter((x) => x.st.state === 'ok' || x.st.state === 'none') },
  ].filter((g) => g.list.length);

  return (
    <div className="screen plants-screen">
      <div className="card season-card">
        <span className="season-icon">{SEASON_INFO[season].icon}</span>
        <div className="grow">
          <strong>{__tt('{0} schedule', [__t(SEASON_INFO[season].el)])}</strong>
          <div className="muted small">{__t('Finger test first. Water only if the soil has dried. 1 glass = 250 ml')}</div>
        </div>
      </div>

      {list.length === 0 && <Empty icon={<Sprout size={34} />} title="Your plants" text="Add your plants and when you watered them, and TikTik tells you when to water again." />}

      {groups.map((g) => (
        <section key={g.id}>
          <h3 className={`section-title plants-${g.id}`}>
            {__t(g.title)} <span className="count">{g.list.length}</span>
          </h3>
          {g.id === 'ok' ? (
            <ul className="list plant-compact">
              {g.list.map(({ p, st }) => (
                <li key={p.id} className="row" onClick={() => setOpen(p.id)}>
                  <span className="plant-icon small">{p.icon || '🪴'}</span>
                  <div className="row-main">
                    <div className="row-title">{p.name}</div>
                    <div className="row-meta">{whenText(st, today)}</div>
                  </div>
                  <button
                    className="icon-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      water(p);
                    }}
                    aria-label={__t('Watered')}
                    title={__t('Watered')}
                  >
                    <Droplets size={18} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
          <ul className="plant-list">
            {g.list.map(({ p, st }) => (
              <li key={p.id} className={`plant-card card state-${st.state}`}>
                <button className="plant-main" onClick={() => setOpen(p.id)}>
                  <span className="plant-icon">{p.icon || '🪴'}</span>
                  <span className="grow">
                    <strong>{p.name}</strong>
                    <span className="plant-when">{whenText(st, today)}</span>
                    <span className="plant-meta">
                      {st.s && (
                        <>
                          💧 {glassesText(st.s.gMin, st.s.gMax)} · {p.dry}
                        </>
                      )}
                    </span>
                    {st.s?.note && <span className="plant-meta">⚠️ {st.s.note}</span>}
                    {p.lastWatered && <span className="plant-meta">{sinceText(st, p, memberMap)}</span>}
                  </span>
                </button>
                <div className="plant-actions">
                  {st.state === 'unknown' ? (
                    <>
                      <button className="btn small primary" onClick={() => water(p)}>
                        {__t('Today')}
                      </button>
                      <button className="btn small" onClick={() => water(p, addDaysStr(today, -1))}>
                        {__t('Yesterday')}
                      </button>
                      <button className="btn small ghost" onClick={() => setOpen(p.id)}>
                        {__t('Other day')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button className={`btn small ${st.state === 'ok' ? '' : 'primary'}`} onClick={() => water(p)}>
                        <Droplets size={15} /> {__t('Watered')}
                      </button>
                      {(st.state === 'check' || st.state === 'late') && (
                        <button className="btn small ghost" onClick={() => snooze(p)}>
                          {__t('Still moist')}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          )}
        </section>
      ))}

      <section className="card tips-card">
        <button className="tips-head" onClick={() => setTips(!tips)} aria-expanded={tips}>
          <Lightbulb size={18} />
          <strong className="grow">{__t('General tips')}</strong>
          <ChevronDown size={18} className={tips ? 'rot' : ''} />
        </button>
        {tips && (
          <ul className="tips-list">
            {GENERAL_TIPS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
      </section>

      <button className="fab" onClick={() => setOpen('new')} aria-label="New plant">
        <Plus size={26} />
      </button>

      {open && <PlantSheet id={open} onClose={() => setOpen(null)} onWater={water} />}
    </div>
  );
}

const emptySeason = () => ({ min: 7, max: 10, gMin: 0.5, gMax: 1 });
const ICONS = ['🪴', '🌿', '🌱', '🍃', '🌵', '🌴', '🦜', '🐉', '😎', '🌸', '🌺', '🌷', '🌻', '🍀', '🌾', '🍋', '🍅', '🌶️', '🌳', '🎋'];

function PlantSheet({ id, onClose, onWater }) {
  const { plants, ctx, memberMap } = useApp();
  const confirm = useConfirm();
  const today = todayStr();
  const plant = plants.find((p) => p.id === id);
  const isNew = id === 'new';
  const [edit, setEdit] = useState(isNew);
  const [v, setV] = useState(() =>
    plant
      ? { name: plant.name, icon: plant.icon || '🪴', dry: plant.dry || '', notes: plant.notes || '', seasons: JSON.parse(JSON.stringify(plant.seasons || {})) }
      : { name: '', icon: '🪴', dry: 'στεγνό πάνω 3–5 εκ.', notes: '', seasons: Object.fromEntries(SEASON_IDS.map((s) => [s, emptySeason()])) }
  );
  const [date, setDate] = useState(today);
  if (!isNew && !plant) return null;
  const st = plant ? plantStatus(plant, today) : null;
  const setSeason = (s, k) => (e) => {
    const n = e.target.value === '' ? '' : Number(String(e.target.value).replace(',', '.'));
    setV((p) => ({ ...p, seasons: { ...p.seasons, [s]: { ...p.seasons[s], [k]: n } } }));
  };
  const setNote = (s) => (e) => setV((p) => ({ ...p, seasons: { ...p.seasons, [s]: { ...p.seasons[s], note: e.target.value } } }));
  const clean = () => ({
    name: v.name.trim(),
    icon: v.icon,
    dry: v.dry.trim(),
    notes: v.notes.trim() || null,
    seasons: Object.fromEntries(
      SEASON_IDS.map((s) => {
        const x = v.seasons[s] || emptySeason();
        const min = Number(x.min) || 1;
        const max = Math.max(min, Number(x.max) || min);
        const gMin = Number(x.gMin) || 0.25;
        const gMax = Math.max(gMin, Number(x.gMax) || gMin);
        return [s, { min, max, gMin, gMax, ...(x.note?.trim() ? { note: x.note.trim() } : {}) }];
      })
    ),
  });
  const save = () => {
    if (!v.name.trim()) return;
    if (isNew) addPlant(ctx, clean(), plants.length);
    else updatePlant(ctx, plant, clean());
    if (isNew) onClose();
    else setEdit(false);
  };
  const remove = async () => {
    if (await confirm({ title: __tt('Delete {0}?', [plant.name]), danger: true, confirmLabel: __t('Delete') })) {
      deletePlant(ctx, plant);
      onClose();
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'New plant' : `${plant.icon || '🪴'} ${plant.name}`}
      footer={
        edit ? (
          <>
            <button className="btn ghost" onClick={() => (isNew ? onClose() : setEdit(false))}>
              Cancel
            </button>
            <button className="btn primary grow" onClick={save} disabled={!v.name.trim()}>
              Save
            </button>
          </>
        ) : null
      }
    >
      {!edit && plant && (
        <>
          <div className={`plant-status state-${st.state}`}>
            <strong>{whenText(st, today)}</strong>
            {st.s && (
              <span>
                {intervalText(st.s)} · 💧 {glassesText(st.s.gMin, st.s.gMax)}
              </span>
            )}
            <span>🖐 {plant.dry}</span>
            {st.s?.note && <span>⚠️ {st.s.note}</span>}
          </div>
          {plant.notes && <p className="sheet-text">{plant.notes}</p>}
          <div className="water-row">
            <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} aria-label="Watering date" />
            <button className="btn primary grow" onClick={() => date && onWater(plant, date)}>
              <Droplets size={16} /> {date === today ? __t('Watered today') : __tt('Watered on {0}', [fmt(date)])}
            </button>
          </div>
          <h3 className="section-title">Schedule</h3>
          <table className="season-table">
            <tbody>
              {SEASON_IDS.map((s) => {
                const x = plant.seasons?.[s];
                return (
                  <tr key={s} className={s === st.season ? 'current' : ''}>
                    <td>
                      {SEASON_INFO[s].icon} {__t(SEASON_INFO[s].el)}
                    </td>
                    <td>
                      {x ? intervalText(x) : '—'}
                      {x?.note && <div className="muted small">{x.note}</div>}
                    </td>
                    <td>{x ? glassesText(x.gMin, x.gMax).split(' · ')[0] : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {(plant.history || []).length > 0 && (
            <>
              <h3 className="section-title">Watering history</h3>
              <ul className="list history-list">
                {plant.history.slice(0, 12).map((h) => (
                  <li key={h.date} className="row">
                    <span className="grow">
                      💧 {fmt(h.date)}
                      {memberMap[h.by] && <span className="muted small"> · {memberMap[h.by].name}</span>}
                    </span>
                    <button className="icon-btn small" onClick={() => unwaterPlant(ctx, plant, h.date)} aria-label="Remove this watering">
                      <Undo2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="sheet-actions-row">
            <button className="btn" onClick={() => setEdit(true)}>
              <Pencil size={15} /> Edit
            </button>
            <button className="btn ghost danger-text" onClick={remove}>
              <Trash2 size={15} /> Delete
            </button>
          </div>
        </>
      )}

      {edit && (
        <div className="plant-form">
          <Field label="Name">
            <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Μονστέρα" autoFocus={isNew} />
          </Field>
          <div className="icon-grid inline">
            {ICONS.map((ic) => (
              <button type="button" key={ic} className={`icon-choice ${v.icon === ic ? 'active' : ''}`} onClick={() => setV({ ...v, icon: ic })}>
                {ic}
              </button>
            ))}
          </div>
          <Field label="Water when">
            <input value={v.dry} onChange={(e) => setV({ ...v, dry: e.target.value })} placeholder="e.g. στεγνό πάνω 3–5 εκ." />
          </Field>
          <Field label="Notes">
            <input value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
          </Field>
          <p className="muted small">Every how many days (from–to) and how many glasses (from–to). Half = 0.5, quarter = 0.25.</p>
          {SEASON_IDS.map((s) => {
            const x = v.seasons[s] || {};
            return (
              <div key={s} className="season-edit">
                <strong>
                  {SEASON_INFO[s].icon} {__t(SEASON_INFO[s].el)}
                </strong>
                <div className="season-inputs">
                  <label>
                    <span>days</span>
                    <input inputMode="numeric" value={x.min ?? ''} onChange={setSeason(s, 'min')} aria-label="From days" />
                    <span>–</span>
                    <input inputMode="numeric" value={x.max ?? ''} onChange={setSeason(s, 'max')} aria-label="To days" />
                  </label>
                  <label>
                    <span>glasses</span>
                    <input inputMode="decimal" value={x.gMin ?? ''} onChange={setSeason(s, 'gMin')} aria-label="From glasses" />
                    <span>–</span>
                    <input inputMode="decimal" value={x.gMax ?? ''} onChange={setSeason(s, 'gMax')} aria-label="To glasses" />
                  </label>
                </div>
                <input className="season-note" value={x.note || ''} onChange={setNote(s)} placeholder="Note (optional)" aria-label="Season note" />
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
