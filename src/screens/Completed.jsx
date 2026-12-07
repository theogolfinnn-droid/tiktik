import { useMemo, useState } from 'react';
import { CheckCheck, RotateCcw, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { Avatar, Chips, Empty, SearchBar, useConfirm, useToast } from '../components/ui';
import { deleteChore, restoreChore } from '../actions';
import { formatTime, inRange, periodRange, toJsDate } from '../lib/dates';
import { matches } from '../lib/format';
import { groupByDay, PeriodFilter } from './Purchased';
import { personFilterOptions } from './Chores';
import ChoreSheet, { FREQUENCIES } from './ChoreSheet';

export default function Completed() {
  const { chores, me, partner, memberMap, ctx } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState('');
  const [person, setPerson] = useState('all');
  const [period, setPeriod] = useState('all');
  const [custom, setCustom] = useState({});
  const [edit, setEdit] = useState(null);

  const completed = useMemo(
    () => chores.filter((c) => c.completed).sort((a, b) => (toJsDate(b.completedAt)?.getTime() || 0) - (toJsDate(a.completedAt)?.getTime() || 0)),
    [chores]
  );
  const range = periodRange(period, custom);
  const byPeriod = completed.filter((c) => period === 'all' || inRange(toJsDate(c.completedAt), range)).filter((c) => matches(q, c.task, c.notes));
  const filtered = byPeriod.filter((c) => person === 'all' || (person === 'both' ? (c.assignees || []).length > 1 : c.completedBy === person));

  const restore = (c) => {
    restoreChore(ctx, c, chores);
    toast(`${c.task} moved back to pending`);
  };
  const remove = async (c) => {
    if (await confirm({ title: `Delete “${c.task}” from history?`, confirmLabel: 'Delete', danger: true })) {
      deleteChore(ctx, c);
      toast('Deleted');
    }
  };

  const options = personFilterOptions(me, partner, byPeriod, (c) => (c.completedBy ? [c.completedBy] : [])).map((o) =>
    o.id === 'both' ? { ...o, count: byPeriod.filter((c) => (c.assignees || []).length > 1).length } : o
  );

  return (
    <div className="screen">
      <div className="toolbar">
        <SearchBar value={q} onChange={setQ} placeholder="Search completed chores" />
      </div>
      <div className="filters">
        <PeriodFilter period={period} setPeriod={setPeriod} custom={custom} setCustom={setCustom} />
      </div>
      {completed.length > 0 && <Chips options={options} value={person} onChange={setPerson} />}

      {filtered.length === 0 ? (
        <Empty icon={<CheckCheck size={34} />} title={completed.length ? 'No matches' : 'Nothing completed yet'} text={completed.length ? 'Try different filters.' : 'Completed chores are kept here.'} />
      ) : (
        groupByDay(filtered, (c) => toJsDate(c.completedAt)).map((g) => (
          <section key={g.heading} className="group">
            <h3 className="group-head plain">{g.heading}</h3>
            <ul className="list">
              {g.list.map((c) => {
                const by = memberMap[c.completedBy];
                const d = toJsDate(c.completedAt);
                const freq = FREQUENCIES.find((f) => f.id === c.frequency);
                return (
                  <li key={c.id} className="row done" onClick={() => setEdit(c)}>
                    <span className="check checked static" aria-hidden>
                      ✓
                    </span>
                    <div className="row-main">
                      <div className="row-title">{c.task}</div>
                      <div className="row-meta">
                        {[by ? `by ${by.uid === ctx.uid ? __t('you') : by.name}` : null, d ? formatTime(d) : null, freq && freq.id !== 'once' ? freq.label : null].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <Avatar member={by} size={22} />
                    <button className="icon-btn" onClick={(e) => (e.stopPropagation(), restore(c))} aria-label={`Restore ${c.task}`} title="Restore">
                      <RotateCcw size={18} />
                    </button>
                    <button className="icon-btn danger-text" onClick={(e) => (e.stopPropagation(), remove(c))} aria-label={`Delete ${c.task}`} title="Delete">
                      <Trash2 size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      <ChoreSheet open={!!edit} chore={edit} onClose={() => setEdit(null)} />
    </div>
  );
}
