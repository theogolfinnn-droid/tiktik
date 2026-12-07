import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { Field, Segmented, Sheet, Toggle, useConfirm, useToast } from '../components/ui';
import { addChore, deleteChore, updateChore } from '../actions';
import { addDays, formatDateTime, nextWeekday, toJsDate, todayStr } from '../lib/dates';

export const FREQUENCIES = [
  { id: 'once', label: 'Once' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
];

export function assignOption(assignees, me, partner) {
  const a = assignees || [];
  if (partner && a.includes(me?.uid) && a.includes(partner.uid)) return 'both';
  if (partner && a.includes(partner.uid)) return 'partner';
  if (a.includes(me?.uid)) return 'me';
  return 'none';
}

export default function ChoreSheet({ open, onClose, chore }) {
  const { ctx, me, partner, chores, nameOf } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [v, setV] = useState({});

  useEffect(() => {
    if (!open) return;
    if (chore) {
      setV({
        task: chore.task,
        assign: assignOption(chore.assignees, me, partner),
        dueDate: chore.dueDate || '',
        frequency: chore.frequency || 'once',
        completed: !!chore.completed,
        notes: chore.notes || '',
      });
    } else {
      setV({ task: '', assign: 'me', dueDate: '', frequency: 'once', completed: false, notes: '' });
    }
  }, [open, chore]);

  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e?.target ? e.target.value : e }));
  const valid = v.task?.trim();
  const today = todayStr();
  const quickDates = [
    { id: today, label: 'Today' },
    { id: addDays(today, 1), label: 'Tomorrow' },
    { id: nextWeekday(0, addDays(today, 1)), label: 'Sunday' },
    { id: addDays(today, 7), label: 'In a week' },
  ];

  const toAssignees = (opt) =>
    opt === 'both' ? [me.uid, partner.uid] : opt === 'partner' && partner ? [partner.uid] : opt === 'none' ? [] : [me.uid];

  const save = (e) => {
    e?.preventDefault();
    if (!valid) return;
    const recurring = v.frequency !== 'once';
    const data = { ...v, assignees: toAssignees(v.assign), dueDate: v.dueDate || (recurring ? today : null) };
    if (chore) {
      updateChore(ctx, chore, data, chores);
      toast('Saved');
    } else {
      addChore(ctx, data);
      toast(`${v.task.trim()} added`);
    }
    onClose();
  };

  const remove = async () => {
    const recurring = chore.frequency && chore.frequency !== 'once';
    if (
      await confirm({
        title: `Delete “${chore.task}”?`,
        message: recurring ? 'Only this occurrence is deleted. Completed occurrences stay in history.' : 'It will be removed for both of you.',
        confirmLabel: 'Delete',
        danger: true,
      })
    ) {
      deleteChore(ctx, chore);
      toast('Deleted');
      onClose();
    }
  };

  const assignOpts = [
    { id: 'me', label: 'Me' },
    { id: 'partner', label: partner ? partner.name : 'Partner', disabled: !partner, title: partner ? '' : 'Invite your partner first (Settings)' },
    { id: 'both', label: 'Both', disabled: !partner },
  ];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={chore ? 'Edit chore' : 'New chore'}
      footer={
        <>
          {chore && (
            <button className="btn ghost danger-text" onClick={remove}>
              <Trash2 size={18} /> Delete
            </button>
          )}
          <button className="btn primary grow" onClick={save} disabled={!valid}>
            {chore ? 'Save' : 'Add'}
          </button>
        </>
      }
    >
      <form onSubmit={save} className="form">
        <Field label="Task">
          <input value={v.task || ''} onChange={set('task')} placeholder="e.g. Clean bathroom" autoFocus={!chore} required enterKeyHint="done" />
        </Field>
        <div className="field">
          <span className="field-label">Assigned to</span>
          <Segmented options={assignOpts} value={v.assign} onChange={set('assign')} />
        </div>
        <div className="field">
          <span className="field-label">Due date</span>
          <div className="store-picker">
            {v.frequency === 'once' && (
              <button type="button" className={`chip ${!v.dueDate ? 'active' : ''}`} onClick={() => set('dueDate')('')}>
                No date
              </button>
            )}
            {quickDates.map((d) => (
              <button type="button" key={d.label} className={`chip ${v.dueDate === d.id ? 'active' : ''}`} onClick={() => set('dueDate')(d.id)}>
                {d.label}
              </button>
            ))}
          </div>
          <input type="date" value={v.dueDate || ''} onChange={set('dueDate')} aria-label="Due date" />
        </div>
        <div className="field">
          <span className="field-label">Frequency</span>
          <Segmented options={FREQUENCIES} value={v.frequency} onChange={set('frequency')} />
          {v.frequency !== 'once' && <span className="field-hint">When completed, the next one is created automatically.{!v.dueDate ? ' It starts today unless you pick a date.' : ''}</span>}
        </div>
        {chore && <Toggle label="Completed" checked={v.completed} onChange={set('completed')} />}
        <Field label="Notes">
          <textarea value={v.notes || ''} onChange={set('notes')} rows={2} placeholder="Optional" />
        </Field>
        {chore && (
          <p className="meta-line">
            Created by {nameOf(chore.createdBy)} · {formatDateTime(toJsDate(chore.createdAt))}
            {chore.completed && chore.completedAt && (
              <>
                <br />
                Completed by {nameOf(chore.completedBy)} · {formatDateTime(toJsDate(chore.completedAt))}
              </>
            )}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
