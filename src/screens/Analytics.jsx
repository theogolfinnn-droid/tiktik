import { useMemo, useState } from 'react';
import { useApp } from '../store';
import { Chips, Segmented } from '../components/ui';
import { ColumnChart, Compare, HBars, KpiCard, Ring } from '../components/Charts';
import { periodRange, todayStr } from '../lib/dates';
import { choreStats, memberComparison, shoppingStats, timeBuckets } from '../lib/analytics';

const RANGES = [
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: '90d', label: '90 days' },
  { id: '12m', label: '12 months' },
  { id: 'all', label: 'All' },
];

export default function Analytics() {
  const { items, chores, activity, stores, storeMap, members, uid } = useApp();
  const [period, setPeriod] = useState('30d');
  const [mode, setMode] = useState('week');
  const range = useMemo(() => periodRange(period), [period]);
  const shop = useMemo(() => shoppingStats(items, range), [items, range]);
  const ch = useMemo(() => choreStats(chores, range, todayStr()), [chores, range]);
  const cmp = useMemo(() => memberComparison(members, items, chores, activity, range), [members, items, chores, activity, range]);
  const label = (m) => (m.uid === uid ? `${m.name} (you)` : m.name);

  const storeRows = [
    ...stores.map((s) => ({ key: s.id, label: s.name, icon: s.icon, value: shop.byStore[s.id] || 0 })),
    ...(shop.byStore.none || Object.keys(shop.byStore).some((k) => k !== 'none' && !storeMap[k])
      ? [{ key: 'other-deleted', label: 'Other / deleted', icon: '❔', value: Object.entries(shop.byStore).filter(([k]) => !storeMap[k]).reduce((a, [, v]) => a + v, 0) }]
      : []),
  ]
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);

  const purchaseBuckets = timeBuckets(shop.purchasedDates, mode, range, new Date(), mode === 'week' ? 12 : 12);
  const choreBuckets = timeBuckets(ch.completedDates, mode, range, new Date(), 12);

  return (
    <div className="screen analytics">
      <Chips options={RANGES} value={period} onChange={setPeriod} />

      <h2 className="section-title">Shopping</h2>
      <div className="kpis">
        <KpiCard label="Products added" value={shop.total} />
        <KpiCard label="Pending now" value={shop.pending} tone="warn" />
        <KpiCard label="Purchased" value={shop.purchased} tone="good" />
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Purchases over time</h3>
          <Segmented options={[{ id: 'week', label: 'Weekly' }, { id: 'month', label: 'Monthly' }]} value={mode} onChange={setMode} />
        </div>
        <ColumnChart buckets={purchaseBuckets} />
      </div>

      <div className="card">
        <h3>Purchases by store</h3>
        <HBars rows={storeRows} />
      </div>

      <div className="card">
        <h3>Purchases by person</h3>
        <HBars rows={members.map((m) => ({ key: m.uid, label: label(m), value: shop.byUser[m.uid] || 0, color: m.color }))} />
      </div>

      <h2 className="section-title">Chores</h2>
      <div className="kpis">
        <KpiCard label="Total" value={ch.total} sub="in period" />
        <KpiCard label="Pending now" value={ch.pending} tone="warn" />
        <KpiCard label="Completed" value={ch.completed} tone="good" sub="in period" />
        <KpiCard label="Overdue now" value={ch.overdue} tone={ch.overdue ? 'danger' : ''} />
      </div>

      <div className="card row-card">
        <Ring value={ch.rate} label="Completion rate" />
        <div className="grow">
          <h3>Completed by person</h3>
          <HBars rows={members.map((m) => ({ key: m.uid, label: label(m), value: ch.completedBy[m.uid] || 0, color: m.color }))} empty="Nothing completed in this period" />
        </div>
      </div>

      <div className="card">
        <h3>Chores assigned per person</h3>
        <HBars rows={members.map((m) => ({ key: m.uid, label: label(m), value: ch.assigned[m.uid] || 0, color: m.color }))} empty="No chores due in this period" />
        <p className="chart-note">
          Pending now: {members.map((m) => `${m.name} ${ch.pendingBy[m.uid] || 0}`).join(' · ')}
        </p>
      </div>

      <div className="card">
        <h3>Chores completed over time</h3>
        <ColumnChart buckets={choreBuckets} color="var(--good)" />
      </div>

      {members.length > 1 && (
        <>
          <h2 className="section-title">Who does what</h2>
          <div className="card">
            <Compare
              members={members}
              rows={[
                { label: 'Products added', values: cmp.map((c) => c.added) },
                { label: 'Products purchased', values: cmp.map((c) => c.purchased) },
                { label: 'Chores completed', values: cmp.map((c) => c.choresDone) },
                { label: 'All actions', values: cmp.map((c) => c.actions) },
              ]}
            />
          </div>
        </>
      )}
    </div>
  );
}
