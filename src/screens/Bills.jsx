import { useMemo, useState } from 'react';
import { Plus, Trash2, Undo2 } from 'lucide-react';
import { useApp } from '../store';
import { addBill, billShares, deleteBill, payBill, unpayBill, updateBill } from '../actions';
import { Avatar, Empty, Field, Segmented, Sheet, useConfirm, useToast } from '../components/ui';
import { todayStr } from '../lib/dates';
import { daysBetween } from '../lib/calendar';
import { billVisible, SHOW_OPTIONS, showsOn } from '../lib/bills';

export const BILL_CATS = [
  { id: 'power', icon: '💡', el: 'Ρεύμα' },
  { id: 'water', icon: '💧', el: 'Νερό' },
  { id: 'gas', icon: '🔥', el: 'Θέρμανση / αέριο' },
  { id: 'internet', icon: '🌐', el: 'Ίντερνετ' },
  { id: 'phone', icon: '📱', el: 'Κινητό' },
  { id: 'rent', icon: '🏠', el: 'Ενοίκιο' },
  { id: 'common', icon: '🏢', el: 'Κοινόχρηστα' },
  { id: 'subs', icon: '📺', el: 'Συνδρομές' },
  { id: 'insurance', icon: '🛡️', el: 'Ασφάλεια' },
  { id: 'tax', icon: '🧾', el: 'Φόροι' },
  { id: 'other', icon: '📦', el: 'Άλλο' },
];
export const billCat = (id) => BILL_CATS.find((c) => c.id === id) || BILL_CATS[BILL_CATS.length - 1];
const REPEAT_OPTS = [
  { id: 'none', el: 'Μία φορά' },
  { id: 'monthly', el: 'Κάθε μήνα' },
  { id: '2m', el: 'Κάθε 2 μήνες' },
  { id: '3m', el: 'Κάθε 3 μήνες' },
  { id: '6m', el: 'Κάθε 6 μήνες' },
  { id: 'yearly', el: 'Κάθε χρόνο' },
];
const MONTHS = ['Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος', 'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος'];
const MSHORT = ['Ιαν', 'Φεβ', 'Μαρ', 'Απρ', 'Μαΐ', 'Ιουν', 'Ιουλ', 'Αυγ', 'Σεπ', 'Οκτ', 'Νοε', 'Δεκ'];
const euro = (n) => `€${(Number(n) || 0).toFixed(2)}`;
const dfmt = new Intl.DateTimeFormat('el-GR', { day: 'numeric', month: 'numeric' });
const dShort = (s) => dfmt.format(new Date(`${s}T12:00:00`));

export function dueText(due, today) {
  if (!due) return { text: __t('No due date'), tone: '' };
  const n = daysBetween(today, due);
  if (n < 0) return { text: n === -1 ? __t('Overdue since yesterday') : __tt('Overdue {0} days', [-n]), tone: 'danger' };
  if (n === 0) return { text: __t('Due today'), tone: 'danger' };
  if (n === 1) return { text: __t('Due tomorrow'), tone: 'warn' };
  return { text: n <= 7 ? __tt('Due in {0} days', [n]) : __tt('Due {0}', [dShort(due)]), tone: n <= 7 ? 'warn' : '' };
}

const billLabel = (b, date) => {
  const d = date || b.due || todayStr();
  return `${billCat(b.category).icon} ${b.name} ${MSHORT[Number(d.slice(5, 7)) - 1]}`;
};

export default function Bills() {
  const { bills, members, memberMap, uid } = useApp();
  const today = todayStr();
  const [sheet, setSheet] = useState(null);
  const [pay, setPay] = useState(null);
  const [view, setView] = useState('open');
  const unpaid = bills.filter((b) => billVisible(b, today)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  const later = bills.filter((b) => !b.paid && !billVisible(b, today)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  const paid = bills.filter((b) => b.paid).sort((a, b) => (b.paidDate || '').localeCompare(a.paidDate || ''));
  const totalOpen = unpaid.reduce((s, b) => s + (b.amount || 0), 0);
  const thisMonth = today.slice(0, 7);
  const months = useMemo(() => {
    const map = {};
    paid.forEach((b) => {
      const k = (b.paidDate || '').slice(0, 7);
      if (!k) return;
      map[k] = map[k] || { total: 0, cats: {}, by: {}, list: [] };
      map[k].total += b.amount || 0;
      map[k].cats[b.category] = (map[k].cats[b.category] || 0) + (b.amount || 0);
      const sh = billShares(b, members);
      members.forEach((m) => {
        const part = sh ? ((b.amount || 0) * (sh[m.uid] || 0)) / 100 : m.uid === b.paidBy ? b.amount || 0 : 0;
        map[k].by[m.uid] = (map[k].by[m.uid] || 0) + part;
      });
      map[k].list.push(b);
    });
    return Object.entries(map).sort((a, b) => b[0].localeCompare(a[0]));
  }, [paid, members]);

  return (
    <div className="screen bills-screen">
      <div className="card bills-summary">
        <div>
          <span className="muted small">{__t('To pay')}</span>
          <strong>{euro(totalOpen)}</strong>
          <span className="muted small">{__tt('{0} bills', [unpaid.length])}</span>
        </div>
        <div>
          <span className="muted small">{__t('Paid this month')}</span>
          <strong>{euro(months.find(([k]) => k === thisMonth)?.[1].total || 0)}</strong>
        </div>
      </div>
      <Segmented
        options={[
          { id: 'open', label: `${__t('To pay')} ${unpaid.length || ''}`.trim() },
          { id: 'paid', label: 'Paid' },
          { id: 'stats', label: 'Per month' },
        ]}
        value={view}
        onChange={setView}
      />

      {view === 'open' && (
        <>
          {unpaid.length === 0 && later.length === 0 && <Empty icon={<span style={{ fontSize: 32 }}>💶</span>} title="No bills to pay" text="Add electricity, water, internet, rent… When one gets paid, the other's share goes straight to Owed." />}
          <ul className="bill-list">
            {unpaid.map((b) => {
              const d = dueText(b.due, today);
              const sh = billShares(b, members);
              return (
                <li key={b.id} className={`card bill-row ${d.tone}`}>
                  <button className="bill-main" onClick={() => setSheet(b)}>
                    <span className="bill-icon">{billCat(b.category).icon}</span>
                    <span className="grow">
                      <strong>{b.name}</strong>
                      <span className={`bill-due ${d.tone}`}>{d.text}</span>
                      <span className="muted small">
                        {sh ? (b.split === 'custom' ? members.map((m) => `${m.name} ${Math.round(sh[m.uid] || 0)}%`).join(' · ') : '50/50') : __t('Paid by whoever pays')}
                        {b.repeat && b.repeat !== 'none' ? ` · ${REPEAT_OPTS.find((r) => r.id === b.repeat)?.el}` : ''}
                      </span>
                    </span>
                    <strong className="bill-amount">{b.amount ? euro(b.amount) : '—'}</strong>
                  </button>
                  <button className="btn small primary" onClick={() => setPay(b)}>
                    {__t('Paid it')}
                  </button>
                </li>
              );
            })}
          </ul>
          {unpaid.length === 0 && later.length > 0 && <p className="muted center-text">{__t('Nothing to pay right now ✨')}</p>}
          {later.length > 0 && (
            <section className="bills-later">
              <h3 className="section-title">{__t('Coming later')}</h3>
              <ul className="list">
                {later.map((b) => (
                  <li key={b.id} className="row" onClick={() => setSheet(b)}>
                    <span className="bill-icon small">{billCat(b.category).icon}</span>
                    <span className="grow">
                      <strong>{b.name}</strong>
                      <span className="muted small"> · {__tt('appears {0}', [dShort(showsOn(b))])}</span>
                    </span>
                    <span className="muted">{b.amount ? euro(b.amount) : ''}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {view === 'paid' && (
        <>
          {paid.length === 0 && <p className="muted center-text">{__t('Nothing paid yet.')}</p>}
          <ul className="list">
            {paid.slice(0, 60).map((b) => (
              <PaidRow key={b.id} b={b} memberMap={memberMap} uid={uid} />
            ))}
          </ul>
        </>
      )}

      {view === 'stats' &&
        (months.length === 0 ? (
          <p className="muted center-text">{__t('Statistics appear once you mark bills as paid.')}</p>
        ) : (
          months.slice(0, 12).map(([k, mo]) => (
            <section key={k} className="card month-card">
              <div className="month-head">
                <strong>
                  {MONTHS[Number(k.slice(5)) - 1]} {k.slice(0, 4)}
                </strong>
                <strong>{euro(mo.total)}</strong>
              </div>
              <div className="month-cats">
                {Object.entries(mo.cats)
                  .sort((a, b) => b[1] - a[1])
                  .map(([c, amt]) => (
                    <span key={c} className="month-cat">
                      <span className="month-bar" style={{ width: `${Math.max(6, (amt / mo.total) * 100)}%` }} />
                      <span className="month-cat-label">
                        {billCat(c).icon} {billCat(c).el}
                      </span>
                      <span>{euro(amt)}</span>
                    </span>
                  ))}
              </div>
              <div className="muted small month-by">
                {members.map((m) => (
                  <span key={m.uid}>
                    <Avatar member={m} size={16} /> {__tt('share {0}', [euro(mo.by[m.uid] || 0)])}
                  </span>
                ))}
              </div>
            </section>
          ))
        ))}

      <button className="fab" onClick={() => setSheet('new')} aria-label="New bill">
        <Plus size={26} />
      </button>
      {sheet && <BillSheet bill={sheet === 'new' ? null : sheet} onClose={() => setSheet(null)} />}
      {pay && <PaySheet bill={pay} onClose={() => setPay(null)} />}
    </div>
  );
}

function PaidRow({ b, memberMap, uid }) {
  const { ctx, bills } = useApp();
  const confirm = useConfirm();
  const undo = async () => {
    if (await confirm({ title: __tt('Mark {0} as unpaid?', [b.name]), message: __t('The amount added to Owed will also be removed.'), confirmLabel: __t('Undo payment') })) {
      const next = bills.find((x) => x.prevId === b.id && !x.paid);
      unpayBill(ctx, b, next);
    }
  };
  return (
    <li className="row">
      <span className="bill-icon small">{billCat(b.category).icon}</span>
      <span className="grow">
        <strong>{b.name}</strong>
        <span className="muted small">
          {' '}
          · {b.paidDate ? dShort(b.paidDate) : ''} · {b.paidBy === uid ? __t('you paid') : __tt('{0} paid', [memberMap[b.paidBy]?.name || '?'])}
        </span>
      </span>
      <strong>{euro(b.amount)}</strong>
      <button className="icon-btn small" onClick={undo} aria-label="Undo payment">
        <Undo2 size={15} />
      </button>
    </li>
  );
}

function PaySheet({ bill, onClose }) {
  const { ctx, uid, members, memberMap } = useApp();
  const toast = useToast();
  const [paidBy, setPaidBy] = useState(uid);
  const [amount, setAmount] = useState(bill.amount ? String(bill.amount) : '');
  const [date, setDate] = useState(todayStr());
  const amt = Number(String(amount).replace(',', '.')) || 0;
  const sh = billShares(bill, members);
  const others = members.filter((m) => m.uid !== paidBy).map((m) => ({ m, part: sh ? Math.round(((amt * (sh[m.uid] || 0)) / 100) * 100) / 100 : 0 }));
  const confirmPay = () => {
    if (!amt) return;
    payBill(ctx, bill, { paidBy, date, amount: amt, members, label: billLabel(bill, bill.due) });
    toast(__tt('{0} paid ✓', [bill.name]));
    onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={`${billCat(bill.category).icon} ${bill.name}`}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={confirmPay} disabled={!amt}>
            {__t('Paid it')}
          </button>
        </>
      }
    >
      <div className="event-form">
        <div className="field">
          <span className="field-label">{__t('Who paid?')}</span>
          <Segmented options={members.map((m) => ({ id: m.uid, label: m.uid === uid ? __t('Me') : m.name }))} value={paidBy} onChange={setPaidBy} />
        </div>
        <div className="event-row">
          <Field label="Amount €">
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" autoFocus={!bill.amount} />
          </Field>
          <Field label="Date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {others.map(({ m, part }) =>
          part > 0 ? (
            <p key={m.uid} className="pay-note">
              💸 {__tt('{0} owes {1} {2} — it goes to Owed.', [m.uid === uid ? __t('You') : m.name, paidBy === uid ? __t('you') : memberMap[paidBy]?.name, euro(part)])}
            </p>
          ) : null
        )}
        {bill.repeat && bill.repeat !== 'none' && <p className="muted small">🔁 {__t('The next bill will be created automatically.')}</p>}
      </div>
    </Sheet>
  );
}

function BillSheet({ bill, onClose }) {
  const { ctx, members, uid } = useApp();
  const confirm = useConfirm();
  const [v, setV] = useState(() =>
    bill
      ? { ...bill, amount: bill.amount ? String(bill.amount) : '', myPct: bill.shares?.[uid] ?? 50 }
      : { name: '', category: 'power', amount: '', due: todayStr(), repeat: 'monthly', split: 'half', notes: '', myPct: 50, showBefore: 0 }
  );
  const set = (k) => (e) => setV({ ...v, [k]: e?.target ? e.target.value : e });
  const partner = members.find((m) => m.uid !== uid);
  const save = () => {
    const name = v.name.trim() || billCat(v.category).el;
    const shares = v.split === 'custom' && partner ? { [uid]: Number(v.myPct), [partner.uid]: 100 - Number(v.myPct) } : null;
    const data = { ...v, name, shares };
    if (bill) updateBill(ctx, bill, data);
    else addBill(ctx, data);
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: __tt('Delete {0}?', [bill.name]), danger: true, confirmLabel: __t('Delete') })) {
      deleteBill(ctx, bill);
      onClose();
    }
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={bill ? 'Edit bill' : 'New bill'}
      footer={
        <>
          {bill && (
            <button className="btn ghost danger-text" onClick={remove} aria-label="Delete bill">
              <Trash2 size={16} />
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary grow" onClick={save}>
            Save
          </button>
        </>
      }
    >
      <div className="event-form">
        <div className="chips wrap">
          {BILL_CATS.map((c) => (
            <button type="button" key={c.id} className={`chip small ${v.category === c.id ? 'active' : ''}`} onClick={() => setV({ ...v, category: c.id })}>
              {c.icon} {c.el}
            </button>
          ))}
        </div>
        <Field label="Name">
          <input value={v.name} onChange={set('name')} placeholder={billCat(v.category).el} />
        </Field>
        <div className="event-row">
          <Field label="Amount €">
            <input value={v.amount} onChange={set('amount')} inputMode="decimal" placeholder={__t('can be filled later')} />
          </Field>
          <Field label="Pay by">
            <input type="date" value={v.due || ''} onChange={set('due')} />
          </Field>
        </div>
        <Field label="Repeats">
          <select value={v.repeat} onChange={set('repeat')}>
            {REPEAT_OPTS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.el}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Show it in the list" hint={v.due && Number(v.showBefore ?? -1) >= 0 ? __tt('It will appear on {0}', [dShort(showsOn({ due: v.due, showBefore: Number(v.showBefore) }))]) : null}>
          <select value={v.showBefore ?? -1} onChange={(e) => setV({ ...v, showBefore: Number(e.target.value) })}>
            {SHOW_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.el}
              </option>
            ))}
          </select>
        </Field>
        <div className="field">
          <span className="field-label">{__t('Split')}</span>
          <Segmented
            options={[
              { id: 'half', label: '50/50' },
              { id: 'custom', label: 'Custom %', disabled: !partner },
              { id: 'payer', label: 'Not split' },
            ]}
            value={v.split}
            onChange={set('split')}
          />
          {v.split === 'custom' && partner && (
            <div className="split-slider">
              <span>
                {__t('Me')} {v.myPct}%
              </span>
              <input type="range" min="0" max="100" step="5" value={v.myPct} onChange={set('myPct')} aria-label="My share" />
              <span>
                {partner.name} {100 - v.myPct}%
              </span>
            </div>
          )}
        </div>
        <Field label="Notes">
          <input value={v.notes || ''} onChange={set('notes')} placeholder={__t('e.g. payment code (RF)')} />
        </Field>
      </div>
    </Sheet>
  );
}
