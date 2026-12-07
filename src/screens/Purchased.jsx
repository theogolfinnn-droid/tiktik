import { useMemo, useState } from 'react';
import { CalendarRange, History, RotateCcw, Store, Trash2, User } from 'lucide-react';
import { useApp } from '../store';
import { Avatar, Empty, SearchBar, SelectFilter, useConfirm, useToast } from '../components/ui';
import { deleteItem, setPurchased } from '../actions';
import { formatQty, matches } from '../lib/format';
import { dayHeading, formatTime, inRange, PERIODS, periodRange, toJsDate } from '../lib/dates';
import ItemSheet from './ItemSheet';

export function PeriodFilter({ period, setPeriod, custom, setCustom }) {
  return (
    <>
      <SelectFilter value={period} onChange={setPeriod} options={PERIODS} icon={<CalendarRange size={15} />} />
      {period === 'custom' && (
        <div className="custom-range">
          <input type="date" value={custom.from || ''} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="From" />
          <span>→</span>
          <input type="date" value={custom.to || ''} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="To" />
        </div>
      )}
    </>
  );
}

export function groupByDay(list, getDate) {
  const groups = [];
  let current = null;
  for (const x of list) {
    const d = getDate(x);
    const h = d ? dayHeading(d) : 'Unknown';
    if (!current || current.heading !== h) {
      current = { heading: h, list: [] };
      groups.push(current);
    }
    current.list.push(x);
  }
  return groups;
}

export default function Purchased() {
  const { items, stores, storeMap, members, memberMap, ctx } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState('');
  const [store, setStore] = useState('all');
  const [buyer, setBuyer] = useState('all');
  const [period, setPeriod] = useState('all');
  const [custom, setCustom] = useState({});
  const [edit, setEdit] = useState(null);

  const purchased = useMemo(
    () => items.filter((i) => i.purchased).sort((a, b) => (toJsDate(b.purchasedAt)?.getTime() || 0) - (toJsDate(a.purchasedAt)?.getTime() || 0)),
    [items]
  );
  const range = periodRange(period, custom);
  const filtered = purchased
    .filter((i) => store === 'all' || i.storeId === store)
    .filter((i) => buyer === 'all' || i.purchasedBy === buyer)
    .filter((i) => period === 'all' || inRange(toJsDate(i.purchasedAt), range))
    .filter((i) => matches(q, i.product, i.notes));

  const restore = (item) => {
    setPurchased(ctx, item, false);
    toast(`${item.product} is back on the shopping list`, { action: { label: 'Undo', onClick: () => setPurchased(ctx, item, true) } });
  };
  const remove = async (item) => {
    if (await confirm({ title: `Delete “${item.product}” from history?`, confirmLabel: 'Delete', danger: true })) {
      deleteItem(ctx, item);
      toast('Deleted');
    }
  };

  const groups = groupByDay(filtered, (i) => toJsDate(i.purchasedAt));

  return (
    <div className="screen">
      <div className="toolbar">
        <SearchBar value={q} onChange={setQ} placeholder="Search purchases" />
      </div>
      <div className="filters">
        <SelectFilter value={store} onChange={setStore} icon={<Store size={15} />} options={[{ id: 'all', label: 'All stores' }, ...stores.map((s) => ({ id: s.id, label: `${s.icon} ${s.name}` }))]} />
        <SelectFilter value={buyer} onChange={setBuyer} icon={<User size={15} />} options={[{ id: 'all', label: 'Anyone' }, ...members.map((m) => ({ id: m.uid, label: m.name }))]} />
        <PeriodFilter period={period} setPeriod={setPeriod} custom={custom} setCustom={setCustom} />
      </div>
      <p className="result-count">
        {filtered.length === 1 ? '1 purchase' : `${filtered.length} purchases`}
      </p>

      {filtered.length === 0 ? (
        <Empty icon={<History size={34} />} title={purchased.length ? 'No matches' : 'No purchases yet'} text={purchased.length ? 'Try different filters.' : 'Products you tick off appear here.'} />
      ) : (
        groups.map((g) => (
          <section key={g.heading} className="group">
            <h3 className="group-head plain">{g.heading}</h3>
            <ul className="list">
              {g.list.map((item) => {
                const s = storeMap[item.storeId];
                const buyerM = memberMap[item.purchasedBy];
                const d = toJsDate(item.purchasedAt);
                return (
                  <li key={item.id} className="row done" onClick={() => setEdit(item)}>
                    <span className="row-emoji">{s?.icon || '❔'}</span>
                    <div className="row-main">
                      <div className="row-title">{item.product}</div>
                      <div className="row-meta">
                        {[formatQty(item), s?.name, buyerM ? `by ${buyerM.uid === ctx.uid ? __t('you') : buyerM.name}` : null, d ? formatTime(d) : null].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <Avatar member={buyerM} size={22} />
                    <button className="icon-btn" onClick={(e) => (e.stopPropagation(), restore(item))} aria-label={`Return ${item.product} to shopping list`} title="Back to Shopping">
                      <RotateCcw size={18} />
                    </button>
                    <button className="icon-btn danger-text" onClick={(e) => (e.stopPropagation(), remove(item))} aria-label={`Delete ${item.product}`} title="Delete">
                      <Trash2 size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      <ItemSheet open={!!edit} item={edit} onClose={() => setEdit(null)} />
    </div>
  );
}
