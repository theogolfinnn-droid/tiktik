import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { Sheet, useConfirm, useToast } from '../components/ui';
import { addStore, deleteStore, reorderStores, updateStore } from '../actions';
import { normalize, STORE_ICON_GROUPS, suggestStoreIcon } from '../lib/format';

export default function Stores() {
  const { stores, items, ctx } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(null);
  const [editName, setEditName] = useState('');
  const [iconFor, setIconFor] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const exists = (n, exceptId) => stores.some((s) => s.id !== exceptId && normalize(s.name) === normalize(n.trim()));

  const add = (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    if (exists(n)) return toast(`${n} already exists`, { tone: 'warn' });
    addStore(ctx, n, suggestStoreIcon(n), stores.length);
    toast(`${n} added`);
    setName('');
  };

  const saveRename = (s) => {
    const n = editName.trim();
    if (n && n !== s.name) {
      if (exists(n, s.id)) return toast(`${n} already exists`, { tone: 'warn' });
      updateStore(ctx, s, { name: n });
      toast('Renamed');
    }
    setEditing(null);
  };

  const move = (idx, dir) => {
    const arr = [...stores];
    const [x] = arr.splice(idx, 1);
    arr.splice(idx + dir, 0, x);
    reorderStores(ctx, arr);
  };

  const askDelete = async (s) => {
    if (stores.length <= 1) return toast('You need at least one store', { tone: 'warn' });
    const used = items.filter((i) => i.storeId === s.id);
    if (used.length) return setDeleting(s);
    if (await confirm({ title: `Delete ${s.name}?`, confirmLabel: 'Delete', danger: true })) {
      deleteStore(ctx, s, [], null);
      toast('Store deleted');
    }
  };

  return (
    <div className="screen">
      <form className="quick-add" onSubmit={add}>
        <span className="quick-store static">{name.trim() ? suggestStoreIcon(name) : '🏪'}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New store, e.g. Bakery" aria-label="New store name" enterKeyHint="done" />
        <button className="quick-btn primary" type="submit" disabled={!name.trim()} aria-label="Add store">
          <Plus size={20} />
        </button>
      </form>

      <ul className="list stores-list">
        {stores.map((s, idx) => {
          const pending = items.filter((i) => i.storeId === s.id && !i.purchased).length;
          return (
            <li key={s.id} className="row">
              <button className="store-icon-btn" onClick={() => setIconFor(s)} aria-label={`Change icon for ${s.name}`}>
                {s.icon}
              </button>
              <div className="row-main">
                {editing === s.id ? (
                  <form onSubmit={(e) => (e.preventDefault(), saveRename(s))} className="inline-edit">
                    <input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus onBlur={() => saveRename(s)} aria-label="Store name" />
                  </form>
                ) : (
                  <>
                    <div className="row-title">{s.name}</div>
                    <div className="row-meta">{pending ? `${pending} to buy` : 'Nothing to buy'}</div>
                  </>
                )}
              </div>
              {editing === s.id ? (
                <button className="icon-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => saveRename(s)} aria-label="Save name">
                  <Check size={18} />
                </button>
              ) : (
                <button
                  className="icon-btn"
                  onClick={() => {
                    setEditing(s.id);
                    setEditName(s.name);
                  }}
                  aria-label={`Rename ${s.name}`}
                >
                  <Pencil size={17} />
                </button>
              )}
              <button className="icon-btn" disabled={idx === 0} onClick={() => move(idx, -1)} aria-label="Move up">
                <ArrowUp size={17} />
              </button>
              <button className="icon-btn" disabled={idx === stores.length - 1} onClick={() => move(idx, 1)} aria-label="Move down">
                <ArrowDown size={17} />
              </button>
              <button className="icon-btn danger-text" onClick={() => askDelete(s)} aria-label={`Delete ${s.name}`}>
                <Trash2 size={17} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="hint-text">The order here is the order of groups in your shopping list.</p>

      <Sheet open={!!iconFor} onClose={() => setIconFor(null)} title={`Icon for ${iconFor?.name || ''}`}>
        {STORE_ICON_GROUPS.map((g) => (
          <div key={g.label} className="icon-group">
            <span className="field-label">{__t(g.label)}</span>
            <div className="icon-grid">
              {g.icons.map((ic) => (
                <button
                  key={ic}
                  className={`icon-choice ${iconFor?.icon === ic ? 'active' : ''}`}
                  onClick={() => {
                    updateStore(ctx, iconFor, { icon: ic });
                    setIconFor(null);
                  }}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>
        ))}
      </Sheet>

      {deleting && <DeleteStoreSheet store={deleting} onClose={() => setDeleting(null)} />}
    </div>
  );
}

function DeleteStoreSheet({ store, onClose }) {
  const { stores, items, ctx } = useApp();
  const toast = useToast();
  const others = stores.filter((s) => s.id !== store.id);
  const fallback = others.find((s) => s.id === 'other') || others[0];
  const [target, setTarget] = useState(fallback?.id);
  const used = items.filter((i) => i.storeId === store.id);
  const pending = used.filter((i) => !i.purchased).length;

  const go = () => {
    const moveTo = others.find((s) => s.id === target);
    deleteStore(ctx, store, used, moveTo);
    toast(`${store.name} deleted · ${used.length} moved to ${moveTo.name}`);
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Delete ${store.name}?`}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn danger grow" onClick={go}>
            Move & delete
          </button>
        </>
      }
    >
      <p className="sheet-text">
        {used.length === 1 ? `1 product uses this store (${pending} still to buy, ${used.length - pending} in history). Choose where to move it so nothing gets lost.` : `${used.length} products use this store (${pending} still to buy, ${used.length - pending} in history). Choose where to move them so nothing gets lost.`}
      </p>
      <div className="store-picker">
        {others.map((s) => (
          <button key={s.id} className={`chip ${target === s.id ? 'active' : ''}`} onClick={() => setTarget(s.id)}>
            <span className="chip-icon">{s.icon}</span>
            {s.name}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
