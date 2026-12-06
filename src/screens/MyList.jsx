import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Lock, Plus, Trash2, ListTodo } from 'lucide-react';
import { useApp } from '../store';
import { CheckButton, Empty, Field, Sheet, useConfirm, useToast } from '../components/ui';
import { addTodo, deleteTodos, updateTodo } from '../actions';
import { addDays, dueLabel, nextWeekday, todayStr, toJsDate } from '../lib/dates';

const parseQuickDate = (text, today) => {
  const rules = [
    [/\s+(σήμερα|σημερα|today)$/i, today],
    [/\s+(αύριο|αυριο|tomorrow)$/i, addDays(today, 1)],
  ];
  for (const [re, date] of rules) if (re.test(text)) return { title: text.replace(re, ''), dueDate: date };
  return { title: text, dueDate: null };
};

export default function MyList() {
  const { todos, uid } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [text, setText] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [edit, setEdit] = useState(null);
  const inputRef = useRef(null);
  const today = todayStr();

  const pending = useMemo(
    () =>
      todos
        .filter((t) => !t.done)
        .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || (toJsDate(a.createdAt)?.getTime() || 0) - (toJsDate(b.createdAt)?.getTime() || 0)),
    [todos]
  );
  const done = useMemo(() => todos.filter((t) => t.done).sort((a, b) => (toJsDate(b.doneAt)?.getTime() || 0) - (toJsDate(a.doneAt)?.getTime() || 0)), [todos]);

  const submit = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    addTodo(uid, parseQuickDate(t, today));
    setText('');
    inputRef.current?.focus();
  };

  const complete = (t) => {
    updateTodo(uid, t, { done: true });
    toast(`${t.title} done`, { action: { label: 'Undo', onClick: () => updateTodo(uid, t, { done: false }) } });
  };

  const clearDone = async () => {
    if (await confirm({ title: `Clear ${done.length} finished ${done.length === 1 ? 'item' : 'items'}?`, confirmLabel: 'Clear', danger: true })) deleteTodos(uid, done);
  };

  return (
    <div className="screen">
      <p className="private-note">
        <Lock size={14} /> Only you can see this list.
      </p>
      <form className="quick-add" onSubmit={submit}>
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add to my list… (try “… tomorrow”)" aria-label="Add to my list" enterKeyHint="done" />
        <button className={`quick-btn ${text.trim() ? 'primary' : ''}`} type="submit" aria-label="Add" disabled={!text.trim()}>
          <Plus size={20} />
        </button>
      </form>

      {pending.length === 0 ? (
        <Empty icon={<ListTodo size={34} />} title="Your list is clear" text="Personal things go here: errands, calls, ideas. Your partner doesn't see them." />
      ) : (
        <ul className="list">
          {pending.map((t) => {
            const due = t.dueDate ? dueLabel(t.dueDate, today) : null;
            return (
              <li key={t.id} className={`row ${due?.tone === 'danger' ? 'overdue' : ''}`} onClick={() => setEdit(t)}>
                <CheckButton checked={false} onClick={() => complete(t)} label={`Complete ${t.title}`} />
                <div className="row-main">
                  <div className="row-title wrap">{t.title}</div>
                  {(due || t.notes) && (
                    <div className="row-meta">
                      {due && <span className={`tag ${due.tone}`}>{due.text}</span>}
                      {t.notes && <span className="row-note">{t.notes}</span>}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {done.length > 0 && (
        <section className="group">
          <div className="group-toggle">
            <button className="group-head plain" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone}>
              <ChevronDown size={16} className={showDone ? '' : 'rot'} /> Done
              <span className="group-count">{done.length}</span>
            </button>
            {showDone && (
              <button className="link small" onClick={clearDone}>
                Clear
              </button>
            )}
          </div>
          {showDone && (
            <ul className="list">
              {done.map((t) => (
                <li key={t.id} className="row done" onClick={() => setEdit(t)}>
                  <CheckButton checked onClick={() => updateTodo(uid, t, { done: false })} label={`Restore ${t.title}`} />
                  <div className="row-main">
                    <div className="row-title strike">{t.title}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <TodoSheet todo={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function TodoSheet({ todo, onClose }) {
  const { uid } = useApp();
  const [v, setV] = useState({});
  const today = todayStr();
  useEffect(() => {
    if (todo) setV({ title: todo.title, notes: todo.notes || '', dueDate: todo.dueDate || '' });
  }, [todo]);
  if (!todo) return null;
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e?.target ? e.target.value : e }));
  const save = (e) => {
    e?.preventDefault();
    if (!v.title?.trim()) return;
    updateTodo(uid, todo, v);
    onClose();
  };
  const quick = [
    { id: today, label: 'Today' },
    { id: addDays(today, 1), label: 'Tomorrow' },
    { id: nextWeekday(6, addDays(today, 1)), label: 'Saturday' },
    { id: '', label: 'No date' },
  ];
  return (
    <Sheet
      open
      onClose={onClose}
      title="Edit"
      footer={
        <>
          <button
            className="btn ghost danger-text"
            onClick={() => {
              deleteTodos(uid, [todo]);
              onClose();
            }}
          >
            <Trash2 size={18} /> Delete
          </button>
          <button className="btn primary grow" onClick={save} disabled={!v.title?.trim()}>
            Save
          </button>
        </>
      }
    >
      <form className="form" onSubmit={save}>
        <Field label="To do">
          <input value={v.title || ''} onChange={set('title')} />
        </Field>
        <div className="field">
          <span className="field-label">When</span>
          <div className="store-picker">
            {quick.map((d) => (
              <button type="button" key={d.label} className={`chip ${(v.dueDate || '') === d.id ? 'active' : ''}`} onClick={() => set('dueDate')(d.id)}>
                {d.label}
              </button>
            ))}
          </div>
          <input type="date" value={v.dueDate || ''} onChange={set('dueDate')} aria-label="Date" />
        </div>
        <Field label="Notes">
          <textarea rows={3} value={v.notes || ''} onChange={set('notes')} placeholder="Optional" />
        </Field>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
