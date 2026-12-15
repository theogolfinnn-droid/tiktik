import { useMemo, useRef, useState } from 'react';
import { ClipboardPlus, MapPin, RotateCw } from 'lucide-react';
import { useApp } from '../store';
import { Chips, Empty, Field, useToast } from '../components/ui';
import { addChore, favKinds } from '../actions';
import { isFoodKind } from '../lib/format';
import { mapsUrl } from '../lib/format';
import { todayStr } from '../lib/dates';

const COLORS = ['#10b981', '#6366f1', '#f97316', '#ec4899', '#0ea5e9', '#eab308', '#8b5cf6', '#ef4444', '#14b8a6', '#f43f5e', '#84cc16', '#a855f7'];
const MAX = 12;
const CUSTOM_KEY = 'tiktik-wheel-custom';

const MODES = [
  { id: 'who', label: 'Who does it?', icon: '🙋' },
  { id: 'eat', label: 'Where to eat?', icon: '🍽️' },
  { id: 'do', label: 'What to do?', icon: '✨' },
  { id: 'watch', label: 'What to watch?', icon: '📺' },
  { id: 'custom', label: 'Custom', icon: '🎲' },
];

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export default function Wheel() {
  const { members, favorites, favoriteKinds, ideas, togetherCats, watch, ctx, uid } = useApp();
  const toast = useToast();
  const [mode, setMode] = useState('who');
  const [task, setTask] = useState('');
  const [custom, setCustom] = useState(() => {
    try {
      return localStorage.getItem(CUSTOM_KEY) || 'Pizza\nSushi\nSouvlaki\nBurger';
    } catch {
      return '';
    }
  });
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [seed, setSeed] = useState(0);
  const wheelRef = useRef(null);

  const options = useMemo(() => {
    let list = [];
    if (mode === 'who') list = members.map((m) => ({ id: m.uid, label: m.uid === uid ? `${m.name} (you)` : m.name, member: m }));
    if (mode === 'eat') {
      const customFood = new Set(favoriteKinds.filter((k) => isFoodKind(k)).map((k) => k.id));
      const food = favorites.filter((f) => favKinds(f).some((k) => k === 'restaurant' || customFood.has(k)));
      list = food.map((f) => ({ id: f.id, label: f.name, fav: f }));
    }
    if (mode === 'do') {
      const cat = Object.fromEntries(togetherCats.map((c) => [c.id, c]));
      list = ideas.filter((i) => !i.done).map((i) => ({ id: i.id, label: i.title, sub: cat[i.categoryId] ? `${cat[i.categoryId].icon} ${cat[i.categoryId].name}` : null }));
    }
    if (mode === 'watch') list = watch.filter((w) => (w.status || 'want') !== 'done').map((w) => ({ id: w.id, label: w.title, sub: w.type === 'movie' ? '🎬' : '📺' }));
    if (mode === 'custom')
      list = custom
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s, i) => ({ id: `c${i}`, label: s }));
    if (mode === 'who' && list.length === 1) list = [...list, { id: 'nobody', label: 'Nobody 😅' }];
    return list.length > MAX ? shuffle(list).slice(0, MAX) : list;
  }, [mode, members, favorites, favoriteKinds, ideas, togetherCats, watch, custom, uid, seed]);

  const n = options.length;
  const seg = 360 / Math.max(n, 1);

  const spin = () => {
    if (n < 2 || spinning) return;
    setResult(null);
    const winner = Math.floor(Math.random() * n);
    const target = 360 - (winner * seg + seg / 2);
    const base = Math.ceil(rotation / 360) * 360;
    const next = base + 360 * (5 + Math.floor(Math.random() * 3)) + target + (Math.random() - 0.5) * seg * 0.6;
    setSpinning(true);
    setRotation(next);
    if (navigator.vibrate) navigator.vibrate(15);
    setTimeout(() => {
      setSpinning(false);
      setResult(options[winner]);
      if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    }, 4200);
  };

  const changeMode = (m) => {
    setMode(m);
    setResult(null);
  };

  const makeChore = () => {
    if (!result?.member || !task.trim()) return;
    addChore(ctx, { task: task.trim(), assignees: [result.member.uid], dueDate: todayStr(), frequency: 'once' });
    toast(`${task.trim()} → ${result.member.name}`);
    setTask('');
  };

  const r = 140;
  const cx = 150;
  const arc = (i) => {
    const a0 = ((i * seg - 90) * Math.PI) / 180;
    const a1 = (((i + 1) * seg - 90) * Math.PI) / 180;
    const large = seg > 180 ? 1 : 0;
    return `M${cx},${cx} L${cx + r * Math.cos(a0)},${cx + r * Math.sin(a0)} A${r},${r} 0 ${large} 1 ${cx + r * Math.cos(a1)},${cx + r * Math.sin(a1)} Z`;
  };
  const short = (s) => (s.length > 14 ? `${s.slice(0, 13)}…` : s);

  const emptyText = {
    eat: 'Save some places in Together → Favorites first, then spin to pick one.',
    do: 'Add ideas in Together → Things to do first.',
    custom: 'Write at least two options below.',
    who: 'Invite your partner to spin between you.',
  }[mode];

  return (
    <div className="screen wheel-screen">
      <Chips options={MODES.map((m) => ({ id: m.id, label: m.label, icon: m.icon }))} value={mode} onChange={changeMode} />

      {mode === 'who' && (
        <Field label="For what? (optional)">
          <input value={task} onChange={(e) => setTask(e.target.value)} placeholder="e.g. Πιάτα, σκουπίδια, βόλτα τον σκύλο" />
        </Field>
      )}

      {n < 2 ? (
        <Empty icon={<RotateCw size={34} />} title="Not enough options" text={emptyText} />
      ) : (
        <div className="wheel-wrap">
          <div className="wheel-pointer" aria-hidden>
            ▼
          </div>
          <svg
            ref={wheelRef}
            className="wheel"
            viewBox="0 0 300 300"
            style={{ transform: `rotate(${rotation}deg)`, transition: spinning ? 'transform 4.1s cubic-bezier(0.12, 0.8, 0.12, 1)' : 'none' }}
            role="img"
            aria-label={`Wheel with ${options.map((o) => o.label).join(', ')}`}
          >
            {options.map((o, i) => {
              const mid = i * seg + seg / 2 - 90;
              const rad = (mid * Math.PI) / 180;
              const tx = cx + r * 0.6 * Math.cos(rad);
              const ty = cx + r * 0.6 * Math.sin(rad);
              const ang = mid > 90 ? mid + 180 : mid;
              return (
                <g key={o.id}>
                  <path d={n === 1 ? '' : arc(i)} fill={o.member?.color || COLORS[i % COLORS.length]} stroke="var(--surface)" strokeWidth="2" />
                  <text x={tx} y={ty} transform={`rotate(${ang} ${tx} ${ty})`} textAnchor="middle" dominantBaseline="middle" className="wheel-label" style={{ fontSize: n > 8 ? 10 : n > 4 ? 12 : 15 }}>
                    {short(o.label)}
                  </text>
                </g>
              );
            })}
            <circle cx={cx} cy={cx} r="22" fill="var(--surface)" stroke="var(--border)" strokeWidth="2" />
          </svg>
          <button className="wheel-spin" onClick={spin} disabled={spinning} aria-label="Spin">
            {spinning ? '…' : 'SPIN'}
          </button>
        </div>
      )}

      {result && (
        <div className="pick-card result-card">
          <span className="pick-emoji">🎉</span>
          <div className="grow">
            <span className="pick-label">{mode === 'who' ? (task.trim() ? `${task.trim()}:` : 'The wheel says') : 'The wheel says'}</span>
            <strong>{result.label}</strong>
            {result.sub && <span className="muted small">{result.sub}</span>}
            {result.fav && <span className="muted small">{[result.fav.area, result.fav.cuisine].filter(Boolean).join(' · ')}</span>}
          </div>
          {result.fav && (
            <a className="icon-btn" href={result.fav.link || mapsUrl(result.fav.name, result.fav.area)} target="_blank" rel="noreferrer" aria-label="Open in maps">
              <MapPin size={19} />
            </a>
          )}
          {mode === 'who' && result.member && task.trim() && (
            <button className="btn small" onClick={makeChore}>
              <ClipboardPlus size={16} /> Make it a chore
            </button>
          )}
        </div>
      )}

      {n > MAX - 1 && mode !== 'custom' && (
        <button className="btn ghost small" onClick={() => setSeed((s) => s + 1)}>
          Shuffle the {MAX} on the wheel
        </button>
      )}

      {mode === 'custom' && (
        <Field label="Options (one per line)" hint="Saved on this phone.">
          <textarea
            rows={5}
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value);
              setResult(null);
              try {
                localStorage.setItem(CUSTOM_KEY, e.target.value);
              } catch {}
            }}
          />
        </Field>
      )}
    </div>
  );
}
