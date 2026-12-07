import { useMemo, useState } from 'react';
import { ChevronDown, HandCoins, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { Avatar, CheckButton, Empty, Field, Segmented, Sheet, useConfirm, useToast } from '../components/ui';
import { addDebt, deleteDebt, setDebtsSettled, updateDebt } from '../actions';
import { formatDate, toJsDate } from '../lib/dates';
import { confetti } from '../lib/confetti';

export const money = (n) => `€${(Number(n) || 0).toFixed(2).replace(/\.00$/, '')}`;

export default function Owed() {
  const { debts, me, partner, memberMap, ctx, uid } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [dir, setDir] = useState('theyOwe');
  const [showSettled, setShowSettled] = useState(false);
  const [edit, setEdit] = useState(null);

  const open = useMemo(() => debts.filter((d) => !d.settled).sort((a, b) => (toJsDate(b.addedAt)?.getTime() || 0) - (toJsDate(a.addedAt)?.getTime() || 0)), [debts]);
  const settled = useMemo(() => debts.filter((d) => d.settled).sort((a, b) => (toJsDate(b.settledAt)?.getTime() || 0) - (toJsDate(a.settledAt)?.getTime() || 0)), [debts]);
  const net = open.reduce((sum, d) => sum + (d.to === uid ? d.amount : d.from === uid ? -d.amount : 0), 0);

  if (!partner) {
    return (
      <div className="screen">
        <Empty icon={<HandCoins size={34} />} title="Invite your partner first" text="Owed tracks money between the two of you. Send the invite from Settings → Household." />
      </div>
    );
  }

  const valid = Number(String(amount).replace(',', '.')) > 0;
  const submit = (e) => {
    e.preventDefault();
    if (!valid) return;
    const [from, to] = dir === 'theyOwe' ? [partner.uid, uid] : [uid, partner.uid];
    addDebt(ctx, { amount, reason, from, to });
    toast(`${money(String(amount).replace(',', '.'))} added`);
    setAmount('');
    setReason('');
  };

  const settle = (d) => {
    setDebtsSettled(ctx, [d], true);
    toast('Marked as paid', { action: { label: 'Undo', onClick: () => setDebtsSettled(ctx, [d], false) } });
  };

  const settleAll = async () => {
    if (await confirm({ title: 'Settle up everything?', message: `All ${open.length} open entries will be marked as paid.`, confirmLabel: 'Settle up' })) {
      setDebtsSettled(ctx, open, true);
      confetti();
      toast('All settled 🎉');
    }
  };

  return (
    <div className="screen">
      <div className={`balance-card ${net > 0 ? 'plus' : net < 0 ? 'minus' : ''}`}>
        <div className="balance-people">
          <Avatar member={net >= 0 ? partner : me} size={36} />
          <span className="balance-arrow">→</span>
          <Avatar member={net >= 0 ? me : partner} size={36} />
        </div>
        <div className="grow">
          <span className="balance-label">{net === 0 ? 'All square' : net > 0 ? `${partner.name} owes you` : `You owe ${partner.name}`}</span>
          <strong className="balance-amount">{money(Math.abs(net))}</strong>
        </div>
        {open.length > 0 && (
          <button className="btn small" onClick={settleAll}>
            Settle up
          </button>
        )}
      </div>

      <form className="debt-add" onSubmit={submit}>
        <Segmented
          options={[
            { id: 'theyOwe', label: `${partner.name} owes me` },
            { id: 'iOwe', label: `I owe ${partner.name}` },
          ]}
          value={dir}
          onChange={setDir}
        />
        <div className="quick-add">
          <span className="quick-store static">€</span>
          <input className="amount-input" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0.00" aria-label="Amount" />
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What for? (e.g. Σούπερ μάρκετ)" aria-label="Reason" enterKeyHint="done" />
          <button className="quick-btn primary" disabled={!valid} aria-label="Add">
            +
          </button>
        </div>
      </form>

      {open.length === 0 ? (
        <Empty icon={<HandCoins size={34} />} title="Nothing owed" text="Add an amount above whenever one of you pays for the other." />
      ) : (
        <ul className="list">
          {open.map((d) => (
            <DebtRow key={d.id} d={d} uid={uid} memberMap={memberMap} onOpen={() => setEdit(d)} onSettle={() => settle(d)} />
          ))}
        </ul>
      )}

      {settled.length > 0 && (
        <section className="group">
          <button className="group-head plain" onClick={() => setShowSettled((s) => !s)} aria-expanded={showSettled}>
            <ChevronDown size={16} className={showSettled ? '' : 'rot'} /> Paid
            <span className="group-count">{settled.length}</span>
          </button>
          {showSettled && (
            <ul className="list">
              {settled.map((d) => (
                <DebtRow key={d.id} d={d} uid={uid} memberMap={memberMap} onOpen={() => setEdit(d)} onSettle={() => setDebtsSettled(ctx, [d], false)} done />
              ))}
            </ul>
          )}
        </section>
      )}
      {edit && <DebtSheet debt={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function DebtRow({ d, uid, memberMap, onOpen, onSettle, done }) {
  const toMe = d.to === uid;
  const who = toMe ? `${memberMap[d.from]?.name || 'Partner'} owes you` : d.from === uid ? `You owe ${memberMap[d.to]?.name || 'partner'}` : '';
  const date = toJsDate(done ? d.settledAt : d.addedAt);
  return (
    <li className={`row ${done ? 'done' : ''}`} onClick={onOpen}>
      <CheckButton checked={!!done} onClick={onSettle} label={done ? `Mark ${d.reason} unpaid` : `Mark ${d.reason} as paid`} />
      <div className="row-main">
        <div className="row-title">{d.reason}</div>
        <div className="row-meta">
          {who}
          {date ? ` · ${done ? 'paid ' : ''}${formatDate(date)}` : ''}
        </div>
      </div>
      <span className={`debt-amount ${done ? '' : toMe ? 'plus' : 'minus'}`}>
        {toMe ? '+' : '−'}
        {money(d.amount)}
      </span>
    </li>
  );
}

function DebtSheet({ debt, onClose }) {
  const { ctx, uid, partner } = useApp();
  const confirm = useConfirm();
  const [v, setV] = useState({ amount: String(debt.amount), reason: debt.reason, dir: debt.to === uid ? 'theyOwe' : 'iOwe' });
  const save = () => {
    if (!(Number(String(v.amount).replace(',', '.')) > 0)) return;
    const [from, to] = v.dir === 'theyOwe' ? [partner.uid, uid] : [uid, partner.uid];
    updateDebt(ctx, debt, { amount: v.amount, reason: v.reason, from, to });
    onClose();
  };
  const remove = async () => {
    if (await confirm({ title: `Delete “${debt.reason}”?`, confirmLabel: 'Delete', danger: true })) {
      deleteDebt(ctx, debt);
      onClose();
    }
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Edit"
      footer={
        <>
          <button className="btn ghost danger-text" onClick={remove}>
            <Trash2 size={18} /> Delete
          </button>
          <button className="btn primary grow" onClick={save}>
            Save
          </button>
        </>
      }
    >
      <div className="form">
        <Segmented
          options={[
            { id: 'theyOwe', label: `${partner?.name} owes me` },
            { id: 'iOwe', label: `I owe ${partner?.name}` },
          ]}
          value={v.dir}
          onChange={(dir) => setV((p) => ({ ...p, dir }))}
        />
        <Field label="Amount (€)">
          <input value={v.amount} onChange={(e) => setV((p) => ({ ...p, amount: e.target.value }))} inputMode="decimal" />
        </Field>
        <Field label="What for">
          <input value={v.reason} onChange={(e) => setV((p) => ({ ...p, reason: e.target.value }))} />
        </Field>
      </div>
    </Sheet>
  );
}
