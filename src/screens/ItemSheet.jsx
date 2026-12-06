import { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { Field, Sheet, Toggle, useConfirm, useToast } from '../components/ui';
import { addItem, deleteItem, updateItem } from '../actions';
import { UNIT_SUGGESTIONS } from '../lib/format';
import { formatDateTime, toJsDate } from '../lib/dates';

export default function ItemSheet({ open, onClose, item, draft }) {
  const { stores, ctx, items, nameOf } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [v, setV] = useState({});

  useEffect(() => {
    if (!open) return;
    if (item) {
      setV({
        product: item.product,
        quantity: item.quantity ?? '',
        unit: item.unit || '',
        storeId: item.storeId || stores[0]?.id,
        purchased: !!item.purchased,
        notes: item.notes || '',
      });
    } else {
      setV({ product: '', quantity: '', unit: '', storeId: stores[0]?.id, purchased: false, notes: '', ...draft });
    }
  }, [open, item]);

  const productNames = useMemo(() => [...new Set(items.map((i) => i.product))].slice(0, 300), [items]);
  const set = (k) => (e) => setV((p) => ({ ...p, [k]: e?.target ? e.target.value : e }));
  const valid = v.product?.trim();

  const save = (e) => {
    e?.preventDefault();
    if (!valid) return;
    if (item) {
      updateItem(ctx, item, v);
      toast('Saved');
    } else {
      addItem(ctx, v);
      toast(v.purchased ? `${v.product.trim()} added to Purchased` : `${v.product.trim()} added`);
    }
    onClose();
  };

  const remove = async () => {
    if (await confirm({ title: `Delete “${item.product}”?`, message: 'It will be removed for both of you.', confirmLabel: 'Delete', danger: true })) {
      deleteItem(ctx, item);
      toast('Deleted');
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={item ? 'Edit product' : 'Add product'}
      footer={
        <>
          {item && (
            <button className="btn ghost danger-text" onClick={remove}>
              <Trash2 size={18} /> Delete
            </button>
          )}
          <button className="btn primary grow" onClick={save} disabled={!valid}>
            {item ? 'Save' : 'Add'}
          </button>
        </>
      }
    >
      <form onSubmit={save} className="form">
        <Field label="Product">
          <input value={v.product || ''} onChange={set('product')} placeholder="e.g. Milk" autoFocus={!item} list="product-names" required enterKeyHint="done" />
          <datalist id="product-names">
            {productNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </Field>
        <div className="field-row">
          <Field label="Quantity">
            <input value={v.quantity ?? ''} onChange={set('quantity')} inputMode="decimal" placeholder="—" />
          </Field>
          <Field label="Unit">
            <input value={v.unit || ''} onChange={set('unit')} list="unit-list" placeholder="—" />
            <datalist id="unit-list">
              {UNIT_SUGGESTIONS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </Field>
        </div>
        <div className="field">
          <span className="field-label">Store</span>
          <div className="store-picker">
            {stores.map((s) => (
              <button type="button" key={s.id} className={`chip ${v.storeId === s.id ? 'active' : ''}`} onClick={() => set('storeId')(s.id)}>
                <span className="chip-icon">{s.icon}</span>
                {s.name}
              </button>
            ))}
          </div>
        </div>
        <Toggle label="Purchased" hint={v.purchased ? 'Goes straight to purchase history' : 'Stays in the shopping list'} checked={v.purchased} onChange={set('purchased')} />
        <Field label="Notes">
          <textarea value={v.notes || ''} onChange={set('notes')} rows={2} placeholder="Optional" />
        </Field>
        {item && (
          <p className="meta-line">
            Added by {nameOf(item.addedBy)} · {formatDateTime(toJsDate(item.addedAt))}
            {item.purchased && item.purchasedAt && (
              <>
                <br />
                Purchased by {nameOf(item.purchasedBy)} · {formatDateTime(toJsDate(item.purchasedAt))}
              </>
            )}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
