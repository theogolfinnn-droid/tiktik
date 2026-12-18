import { appView } from '../components/Layout';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Lock, Plus, Trash2, ListTodo, StickyNote } from 'lucide-react';
import { useApp } from '../store';
import { CheckButton, Empty, Field, SearchBar, Segmented, Sheet, useConfirm, useToast } from '../components/ui';
import { addNote, addTodo, deleteNote, deleteTodos, updateNote, updateTodo } from '../actions';
import { addDays, dayHeading, dueLabel, formatTime, nextWeekday, todayStr, toJsDate } from '../lib/dates';
import { matches } from '../lib/format';

const parseQuickDate = (text, today) => {
  const rules = [
    [/\s+(σήμερα|σημερα|today)$/i, today],
    [/\s+(αύριο|αυριο|tomorrow)$/i, addDays(today, 1)],
  ];
  for (const [re, date] of rules) if (re.test(text)) return { title: text.replace(re, ''), dueDate: date };
  return { title: text, dueDate: null };
};

const VIEW_KEY = 'tiktik-mylist-view';

export default function MyList() {
  const fixed = appView();
  const [stored, setViewState] = useState(() => {
    try {
      return localStorage.getItem(VIEW_KEY) || 'todo';
    } catch {
      return 'todo';
    }
  });
  const setView = (v) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  };
  const view = fixed || stored;
  return (
    <div className="screen">
      {!fixed && (
        <Segmented
          options={[
            { id: 'todo', label: 'To-do' },
            { id: 'notes', label: 'Notes' },
          ]}
          value={view}
          onChange={setView}
        />
      )}
      <p className="private-note">
        <Lock size={14} /> Only you can see this.
      </p>
      {view === 'todo' ? <Todos /> : <Notes />}
    </div>
  );
}

function Todos() {
  const { todos, uid, ctx } = useApp();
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
    updateTodo(uid, t, { done: true }, ctx);
    toast(`${t.title} done`, { action: { label: 'Undo', onClick: () => updateTodo(uid, t, { done: false }, ctx) } });
  };

  const clearDone = async () => {
    if (await confirm({ title: done.length === 1 ? 'Clear 1 finished item?' : `Clear ${done.length} finished items?`, confirmLabel: 'Clear', danger: true })) deleteTodos(uid, done, ctx);
  };

  return (
    <>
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
                      {t.shared && t.dueDate && <span className="tag">👫</span>}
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
                  <CheckButton checked onClick={() => updateTodo(uid, t, { done: false }, ctx)} label={`Restore ${t.title}`} />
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
    </>
  );
}

function Notes() {
  const { notes, uid } = useApp();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const list = useMemo(
    () =>
      notes
        .filter((n) => matches(q, n.title, n.body))
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (toJsDate(b.updatedAt)?.getTime() || 0) - (toJsDate(a.updatedAt)?.getTime() || 0)),
    [notes, q]
  );
  return (
    <>
      {notes.length > 4 && <SearchBar value={q} onChange={setQ} placeholder="Search notes" />}
      {notes.length === 0 ? (
        <Empty icon={<StickyNote size={34} />} title="No notes yet" text="Ideas, lists, passwords to the gym locker… anything you want to keep. Tap + to write one." />
      ) : (
        <div className="notes-grid">
          {list.map((n) => {
            const d = toJsDate(n.updatedAt);
            return (
              <button key={n.id} className={`note-card ${n.pinned ? 'pinned' : ''}`} onClick={() => setOpen({ note: n })}>
                {n.pinned && <span className="note-pin">📌</span>}
                {n.title && <strong>{n.title}</strong>}
                <span className="note-body">{n.body || (n.title ? '' : 'Empty note')}</span>
                {d && <span className="note-date">{dayHeading(d)} · {formatTime(d)}</span>}
              </button>
            );
          })}
        </div>
      )}
      <button className="fab" onClick={() => setOpen({})} aria-label="New note">
        <Plus size={26} />
      </button>
      {open && <NoteSheet note={open.note} uid={uid} onClose={() => setOpen(null)} />}
    </>
  );
}

function NoteSheet({ note, uid, onClose }) {
  const confirm = useConfirm();
  const [title, setTitle] = useState(note?.title || '');
  const [body, setBody] = useState(note?.body || '');
  const [pinned, setPinned] = useState(!!note?.pinned);
  const close = () => {
    const changed = !note ? title.trim() || body.trim() : title !== (note.title || '') || body !== (note.body || '') || pinned !== !!note.pinned;
    if (changed) {
      if (note) updateNote(uid, note, { title: title.trim(), body, pinned });
      else {
        const id = addNote(uid, { title, body });
        if (pinned) updateNote(uid, { id }, { pinned: true });
      }
    }
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: 'Delete this note?', confirmLabel: 'Delete', danger: true })) {
      deleteNote(uid, note);
      onClose();
    }
  };
  return (
    <Sheet
      open
      onClose={close}
      title={note ? 'Note' : 'New note'}
      footer={
        <>
          {note && (
            <button className="btn ghost danger-text" onClick={remove} aria-label="Delete note">
              <Trash2 size={18} />
            </button>
          )}
          <button className={`btn ghost ${pinned ? 'active-pin' : ''}`} onClick={() => setPinned((p) => !p)} aria-pressed={pinned}>
            📌 {pinned ? 'Pinned' : 'Pin'}
          </button>
          <button className="btn primary grow" onClick={close}>
            Done
          </button>
        </>
      }
    >
      <div className="form">
        <input className="note-title-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" aria-label="Note title" />
        <textarea className="note-body-input" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write anything…" rows={12} autoFocus={!note} aria-label="Note text" />
      </div>
    </Sheet>
  );
}

function TodoSheet({ todo, onClose }) {
  const { uid, ctx, partner } = useApp();
  const [v, setV] = useState({});
  const today = todayStr();
  useEffect(() => {
    if (todo) setV({ title: todo.title, notes: todo.notes || '', dueDate: todo.dueDate || '', shared: !!todo.shared });
  }, [todo]);
  if (!todo) return null;
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e?.target ? e.target.value : e }));
  const save = (e) => {
    e?.preventDefault();
    if (!v.title?.trim()) return;
    updateTodo(uid, todo, v, ctx);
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
              deleteTodos(uid, [todo], ctx);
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
        <Field label="What">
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
        {v.dueDate && ctx && partner && (
          <div className="field">
            <span className="field-label">Who sees it in the calendar</span>
            <div className="store-picker">
              <button type="button" className={`chip ${!v.shared ? 'active' : ''}`} onClick={() => set('shared')(false)}>
                🙋 Only me
              </button>
              <button type="button" className={`chip ${v.shared ? 'active' : ''}`} onClick={() => set('shared')(true)}>
                👫 Both of us
              </button>
            </div>
          </div>
        )}
        <Field label="Notes">
          <textarea rows={3} value={v.notes || ''} onChange={set('notes')} placeholder="Optional" />
        </Field>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
