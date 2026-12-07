import { useMemo, useState } from 'react';
import { ClipboardCheck, Plus, Repeat } from 'lucide-react';
import { useApp } from '../store';
import { Avatar, CheckButton, Chips, Empty, SearchBar, useToast } from '../components/ui';
import { completeChore, restoreChore } from '../actions';
import { dueLabel, todayStr } from '../lib/dates';
import { matches } from '../lib/format';
import ChoreSheet, { FREQUENCIES } from './ChoreSheet';
import { confetti } from '../lib/confetti';

export function personFilterOptions(me, partner, list, keyFn) {
  const count = (pred) => list.filter(pred).length;
  const opts = [{ id: 'all', label: 'Everyone', count: list.length }];
  if (me) opts.push({ id: me.uid, label: 'Me', count: count((c) => keyFn(c).includes(me.uid)) });
  if (partner) opts.push({ id: partner.uid, label: partner.name, count: count((c) => keyFn(c).includes(partner.uid)) });
  if (me && partner) opts.push({ id: 'both', label: 'Shared', count: count((c) => keyFn(c).length > 1) });
  return opts;
}

export default function Chores() {
  const { chores, me, partner, memberMap, ctx } = useApp();
  const toast = useToast();
  const [person, setPerson] = useState('all');
  const [q, setQ] = useState('');
  const [sheet, setSheet] = useState(null);
  const today = todayStr();

  const pending = useMemo(() => chores.filter((c) => !c.completed), [chores]);
  const filtered = pending
    .filter((c) => person === 'all' || (person === 'both' ? (c.assignees || []).length > 1 : (c.assignees || []).includes(person)))
    .filter((c) => matches(q, c.task, c.notes))
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.task.localeCompare(b.task));

  const sections = [
    { id: 'overdue', title: 'Overdue', list: filtered.filter((c) => c.dueDate && c.dueDate < today) },
    { id: 'today', title: 'Today', list: filtered.filter((c) => c.dueDate === today) },
    { id: 'upcoming', title: 'Upcoming', list: filtered.filter((c) => c.dueDate && c.dueDate > today) },
    { id: 'nodate', title: 'Anytime', list: filtered.filter((c) => !c.dueDate) },
  ].filter((s) => s.list.length);

  const done = (c) => {
    const nextId = completeChore(ctx, c);
    confetti({ count: 90 });
    toast(nextId ? `${c.task} done · next one scheduled` : `${c.task} done`, {
      action: { label: 'Undo', onClick: () => restoreChore(ctx, { ...c, nextId }, chores) },
    });
  };

  return (
    <div className="screen">
      <div className="toolbar">
        <SearchBar value={q} onChange={setQ} placeholder="Search chores" />
      </div>
      {pending.length > 0 && <Chips options={personFilterOptions(me, partner, pending, (c) => c.assignees || [])} value={person} onChange={setPerson} />}

      {pending.length === 0 ? (
        <Empty icon={<ClipboardCheck size={34} />} title="All done" text="No chores waiting. Add one with the + button." />
      ) : filtered.length === 0 ? (
        <Empty icon={<ClipboardCheck size={34} />} title="Nothing here" text="No chores match this filter." />
      ) : (
        sections.map((s) => (
          <section key={s.id} className="group">
            <h3 className={`group-head plain ${s.id === 'overdue' ? 'danger-text' : ''}`}>
              {s.title}
              <span className="group-count">{s.list.length}</span>
            </h3>
            <ul className="list">
              {s.list.map((c) => (
                <ChoreRow key={c.id} chore={c} today={today} memberMap={memberMap} onOpen={() => setSheet({ chore: c })} onDone={() => done(c)} />
              ))}
            </ul>
          </section>
        ))
      )}

      <button className="fab" onClick={() => setSheet({})} aria-label="Add chore">
        <Plus size={26} />
      </button>
      <ChoreSheet open={!!sheet} chore={sheet?.chore} onClose={() => setSheet(null)} />
    </div>
  );
}

export function ChoreRow({ chore: c, today, memberMap, onOpen, onDone }) {
  const due = dueLabel(c.dueDate, today);
  const freq = FREQUENCIES.find((f) => f.id === c.frequency);
  const overdue = due.tone === 'danger';
  return (
    <li className={`row ${overdue ? 'overdue' : ''}`} onClick={onOpen}>
      <CheckButton checked={false} onClick={onDone} label={`Complete ${c.task}`} tone={overdue ? 'danger' : ''} />
      <div className="row-main">
        <div className="row-title">{c.task}</div>
        <div className="row-meta">
          <span className={`tag ${due.tone}`}>{due.text}</span>
          {freq && freq.id !== 'once' && (
            <span className="tag muted">
              <Repeat size={11} /> {freq.label}
            </span>
          )}
          {c.notes && <span className="row-note">{c.notes}</span>}
        </div>
      </div>
      <span className="avatars">
        {(c.assignees || []).map((uid) => (
          <Avatar key={uid} member={memberMap[uid]} size={24} />
        ))}
      </span>
    </li>
  );
}
