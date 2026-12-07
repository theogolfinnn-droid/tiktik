import { useMemo, useRef, useState } from 'react';
import { Plus, ShoppingBasket, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../store';
import { Avatar, CheckButton, Chips, Empty, SearchBar, useToast } from '../components/ui';
import { addItem, setPurchased } from '../actions';
import { formatQty, matches, normalize, parseQuickAdd } from '../lib/format';
import { toJsDate } from '../lib/dates';
import ItemSheet from './ItemSheet';
import { confetti } from '../lib/confetti';

export default function Shopping() {
  const { items, stores, storeMap, ctx, memberMap } = useApp();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [storeFilter, setStoreFilter] = useState('all');
  const [sheet, setSheet] = useState(null);

  const pending = useMemo(() => items.filter((i) => !i.purchased), [items]);
  const counts = useMemo(() => {
    const c = {};
    for (const i of pending) c[i.storeId] = (c[i.storeId] || 0) + 1;
    return c;
  }, [pending]);

  const filtered = pending
    .filter((i) => storeFilter === 'all' || i.storeId === storeFilter)
    .filter((i) => matches(q, i.product, i.notes, i.unit))
    .sort((a, b) => (toJsDate(a.addedAt)?.getTime() || 0) - (toJsDate(b.addedAt)?.getTime() || 0));

  const groups = [];
  for (const s of stores) {
    const list = filtered.filter((i) => i.storeId === s.id);
    if (list.length) groups.push({ store: s, list });
  }
  const orphan = filtered.filter((i) => !storeMap[i.storeId]);
  if (orphan.length) groups.push({ store: { id: 'none', name: 'No store', icon: '❔' }, list: orphan });

  const buy = (item) => {
    setPurchased(ctx, item, true);
    if (pending.length === 1) confetti();
    toast(`${item.product} purchased`, { action: { label: 'Undo', onClick: () => setPurchased(ctx, item, false) } });
  };

  const chipOptions = [
    { id: 'all', label: 'All', count: pending.length },
    ...stores.filter((s) => counts[s.id] || storeFilter === s.id).map((s) => ({ id: s.id, label: s.name, icon: s.icon, count: counts[s.id] || 0 })),
  ];

  return (
    <div className="screen">
      <QuickAdd storeFilter={storeFilter} onDetails={(draft) => setSheet({ draft })} />
      <BuyAgain storeFilter={storeFilter} />

      <div className="toolbar">
        <SearchBar value={q} onChange={setQ} placeholder="Search products" />
      </div>
      {pending.length > 0 && <Chips options={chipOptions} value={storeFilter} onChange={setStoreFilter} />}

      {q.trim() && filtered.length === 0 ? (
        <p className="result-count">Nothing on the list matches “{q.trim()}”.</p>
      ) : pending.length === 0 ? (
        <Empty icon={<ShoppingBasket size={34} />} title="Nothing to buy" text="Add something above. It shows up on both phones straight away." />
      ) : filtered.length === 0 ? (
        <Empty icon={<ShoppingBasket size={34} />} title="No matches" text="Try a different store." />
      ) : (
        groups.map(({ store, list }) => (
          <section key={store.id} className="group">
            <h3 className="group-head">
              <span className="group-icon">{store.icon}</span>
              {store.name}
              <span className="group-count">{list.length}</span>
            </h3>
            <ul className="list">
              {list.map((item) => {
                const meta = [formatQty(item), item.notes].filter(Boolean).join(' · ');
                return (
                  <li key={item.id} className="row" onClick={() => setSheet({ item })}>
                    <CheckButton checked={false} onClick={() => buy(item)} label={`Mark ${item.product} as purchased`} />
                    <div className="row-main">
                      <div className="row-title">{item.product}</div>
                      {meta && <div className="row-meta">{meta}</div>}
                    </div>
                    <Avatar member={memberMap[item.addedBy]} size={22} title={`Added by ${memberMap[item.addedBy]?.name || ''}`} />
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {q.trim() && <SearchHistory q={q} storeFilter={storeFilter} onAdded={() => setQ('')} />}

      <button className="fab" onClick={() => setSheet({ draft: storeFilter !== 'all' ? { storeId: storeFilter } : {} })} aria-label="Add product">
        <Plus size={26} />
      </button>

      <ItemSheet open={!!sheet} item={sheet?.item} draft={sheet?.draft} onClose={() => setSheet(null)} />
    </div>
  );
}

function QuickAdd({ storeFilter, onDetails }) {
  const { items, stores, ctx } = useApp();
  const toast = useToast();
  const [text, setText] = useState('');
  const [storeChoice, setStoreChoice] = useState('auto');
  const inputRef = useRef(null);

  const lastStoreFor = useMemo(() => {
    const map = {};
    const sorted = [...items].sort((a, b) => (toJsDate(a.addedAt)?.getTime() || 0) - (toJsDate(b.addedAt)?.getTime() || 0));
    for (const i of sorted) if (i.storeId) map[normalize(i.product)] = i.storeId;
    return map;
  }, [items]);
  const names = useMemo(() => [...new Set(items.map((i) => i.product))].slice(0, 300), [items]);

  const parsed = parseQuickAdd(text);
  const autoStore = (storeFilter !== 'all' && storeFilter) || lastStoreFor[normalize(parsed.product)] || stores[0]?.id;
  const storeId = storeChoice === 'auto' ? autoStore : storeChoice;
  const store = stores.find((s) => s.id === storeId);

  const submit = (e) => {
    e.preventDefault();
    if (!parsed.product) return;
    addItem(ctx, { ...parsed, storeId, purchased: false });
    toast(`${parsed.product} added to ${store?.name || 'list'}`);
    setText('');
    setStoreChoice('auto');
    inputRef.current?.focus();
  };

  return (
    <form className="quick-add" onSubmit={submit}>
      <label className="quick-store" title="Store">
        <span>{store?.icon || '🏪'}</span>
        <select value={storeChoice === 'auto' ? autoStore || '' : storeChoice} onChange={(e) => setStoreChoice(e.target.value)} aria-label="Store">
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.icon} {s.name}
            </option>
          ))}
        </select>
      </label>
      <input
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Add product… (e.g. Milk 2 L)"
        list="quick-names"
        enterKeyHint="done"
        aria-label="Quick add product"
      />
      <datalist id="quick-names">
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {text.trim() ? (
        <button className="quick-btn primary" type="submit" aria-label="Add">
          <Plus size={20} />
        </button>
      ) : (
        <button className="quick-btn" type="button" onClick={() => onDetails({ storeId })} aria-label="Add with details">
          <SlidersHorizontal size={18} />
        </button>
      )}
    </form>
  );
}

function BuyAgain({ storeFilter }) {
  const { items, ctx, storeMap, stores } = useApp();
  const toast = useToast();
  const suggestions = useMemo(() => {
    const pendingNames = new Set(items.filter((i) => !i.purchased).map((i) => normalize(i.product)));
    const stats = {};
    for (const i of items) {
      if (!i.purchased) continue;
      const k = normalize(i.product);
      if (pendingNames.has(k)) continue;
      const t = toJsDate(i.purchasedAt)?.getTime() || 0;
      const cur = stats[k] || { count: 0, last: 0, item: i };
      cur.count += 1;
      if (t >= cur.last) {
        cur.last = t;
        cur.item = i;
      }
      stats[k] = cur;
    }
    return Object.values(stats)
      .filter((x) => storeFilter === 'all' || x.item.storeId === storeFilter)
      .sort((a, b) => b.count - a.count || b.last - a.last)
      .slice(0, 10)
      .map((x) => x.item);
  }, [items, storeFilter]);
  if (!suggestions.length) return null;
  const add = (i) => {
    addItem(ctx, { product: i.product, quantity: i.quantity, unit: i.unit, storeId: storeMap[i.storeId] ? i.storeId : stores[0]?.id, notes: null, purchased: false });
    toast(`${i.product} added`);
  };
  return (
    <div className="buy-again">
      <span className="buy-again-label">Buy again</span>
      <div className="chips">
        {suggestions.map((i) => (
          <button key={i.id} className="chip soft" onClick={() => add(i)}>
            <Plus size={14} /> {i.product}
          </button>
        ))}
      </div>
    </div>
  );
}

function SearchHistory({ q, storeFilter, onAdded }) {
  const { items, ctx, storeMap, stores } = useApp();
  const toast = useToast();
  const pendingNames = new Set(items.filter((i) => !i.purchased).map((i) => normalize(i.product)));
  const latest = {};
  for (const i of items) {
    if (!i.purchased || pendingNames.has(normalize(i.product)) || !matches(q, i.product, i.notes)) continue;
    const k = normalize(i.product);
    const t = toJsDate(i.purchasedAt)?.getTime() || 0;
    if (!latest[k] || t > latest[k].t) latest[k] = { item: i, t };
  }
  const list = Object.values(latest)
    .sort((a, b) => b.t - a.t)
    .slice(0, 8)
    .map((x) => x.item);
  const exact = items.some((i) => normalize(i.product) === normalize(q.trim()));
  const add = (v) => {
    addItem(ctx, { ...v, storeId: storeMap[v.storeId] ? v.storeId : storeFilter !== 'all' ? storeFilter : stores[0]?.id, purchased: false });
    toast(`${v.product} added`);
    onAdded();
  };
  if (!list.length && exact) return null;
  return (
    <section className="group">
      <h3 className="group-head plain">Bought before</h3>
      <ul className="list">
        {list.map((i) => (
          <li key={i.id} className="row" onClick={() => add({ product: i.product, quantity: i.quantity, unit: i.unit, storeId: i.storeId })}>
            <span className="row-emoji">{storeMap[i.storeId]?.icon || '🛒'}</span>
            <div className="row-main">
              <div className="row-title">{i.product}</div>
              <div className="row-meta">{[formatQty(i), storeMap[i.storeId]?.name].filter(Boolean).join(' · ')}</div>
            </div>
            <span className="add-pill">
              <Plus size={15} /> Add
            </span>
          </li>
        ))}
        {!exact && (
          <li className="row" onClick={() => add({ ...parseQuickAdd(q), storeId: null })}>
            <span className="row-emoji">➕</span>
            <div className="row-main">
              <div className="row-title">Add “{q.trim()}”</div>
              <div className="row-meta">New product</div>
            </div>
          </li>
        )}
      </ul>
    </section>
  );
}
