import { useMemo } from 'react';
import { CalendarClock, CalendarDays, ChevronRight, ClipboardList, HandCoins, Moon, ShoppingCart, Soup, Sparkles, Trophy, UtensilsCrossed } from 'lucide-react';
import { useApp } from '../store';
import { Avatar, CheckButton, useToast } from '../components/ui';
import { completeChore, restoreChore } from '../actions';
import { addDays, daysBetween, dueLabel, LOCALE, parseDateStr, todayStr, toDateStr, toJsDate } from '../lib/dates';
import { money } from './Owed';
import { activitiesFor, activityLine, todayIndex, workLine } from './Schedule';
import { confetti } from '../lib/confetti';
import { nextFreeMuseumDays } from '../lib/museums';
import { glassesText, plantStatus } from '../lib/plants';
import { billVisible } from '../lib/bills';
import { eventsOn, kindOf, timeRange, upcomingEvents, yearsSince, daysBetween as dBetween, addDays as addDaysToday } from '../lib/calendar';
import { waterPlant } from '../actions';
import { Droplets, Sprout } from 'lucide-react';

function athensToday(today) {
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem('tiktik-athens-4') || 'null');
  } catch {}
  if (!d) return [];
  const now = Date.now();
  const live = (e) => e.start && e.end && Date.parse(e.start) <= now && Date.parse(e.end) > now && Date.parse(e.end) - Date.parse(e.start) <= 48 * 3600e3;
  const city = (d.city || [])
    .filter((e) => e.from === today || (e.time && e.from <= today && e.to >= today && e.to === e.from))
    .sort((a, b) => Number(!!b.free) - Number(!!a.free) || (a.time || '99').localeCompare(b.time || '99'))
    .map((e) => ({ id: `c${e.id}`, icon: e.free ? '🆓' : '📍', title: e.title, meta: [e.time, e.place].filter(Boolean).join(' · '), link: e.link }));
  const music = (d.music || [])
    .filter((e) => e.date === today || live(e))
    .map((e) => ({ id: `m${e.id}`, icon: live(e) ? '🔴' : '🎧', title: e.title, meta: [live(e) ? __t('On now') : e.time, e.venue].filter(Boolean).join(' · '), link: e.link }));
  const out = [];
  while (out.length < 4 && (city.length || music.length)) {
    if (city.length) out.push(city.shift());
    if (music.length && out.length < 4) out.push(music.shift());
  }
  return out;
}

const go = (r) => {
  window.location.hash = `/${r}`;
};

function greeting(h) {
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function emojiFor(h) {
  if (h < 5 || h >= 21) return '🌙';
  if (h < 12) return '☀️';
  if (h < 18) return '🌤️';
  return '🌆';
}

export default function Today() {
  const { me, partner, members, chores, items, stores, mealPlan, debts, ideas, togetherCats, uid, ctx, memberMap, schedules, plants, allEvents, trips, bills, household, todos } = useApp();
  const toast = useToast();
  const now = new Date();
  const today = todayStr();
  const thirsty = plants.map((p) => ({ p, st: plantStatus(p, today) })).filter((x) => x.st.state === 'late' || x.st.state === 'check');
  const hour = now.getHours();
  const longDate = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }).format(now);

  const dueChores = chores
    .filter((c) => !c.completed && c.dueDate && c.dueDate <= today)
    .sort((a, b) => {
      const mine = (c) => ((c.assignees || []).includes(uid) ? 0 : 1);
      return mine(a) - mine(b) || a.dueDate.localeCompare(b.dueDate);
    });
  const mineCount = dueChores.filter((c) => (c.assignees || []).includes(uid) || !(c.assignees || []).length).length;

  const pending = items.filter((i) => !i.purchased);
  const byStore = stores.map((s) => ({ ...s, count: pending.filter((i) => i.storeId === s.id).length })).filter((s) => s.count);

  const plan = mealPlan.find((p) => p.id === today);
  const meals = [
    { id: 'lunch', label: 'Lunch', Icon: Soup, meal: plan?.lunch },
    { id: 'dinner', label: 'Dinner', Icon: Moon, meal: plan?.dinner },
  ];

  const net = debts.filter((d) => !d.settled).reduce((sum, d) => sum + (d.to === uid ? d.amount : d.from === uid ? -d.amount : 0), 0);

  const catMap = Object.fromEntries(togetherCats.map((c) => [c.id, c]));
  const nextPlans = ideas
    .filter((i) => !i.done && i.date && i.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 2);

  const race = useMemo(() => {
    const d = parseDateStr(today);
    const monday = addDays(today, -((d.getDay() + 6) % 7));
    const start = parseDateStr(monday);
    const counts = members.map((m) => ({
      ...m,
      count: chores.filter((c) => c.completed && c.completedBy === m.uid && toJsDate(c.completedAt) >= start).length,
    }));
    const max = Math.max(0, ...counts.map((c) => c.count));
    const leaders = counts.filter((c) => c.count === max && max > 0);
    return { counts, max, leader: leaders.length === 1 ? leaders[0] : null };
  }, [chores, members, today]);

  const done = (c) => {
    const nextId = completeChore(ctx, c);
    confetti({ count: 90 });
    toast(`${c.task} done`, { action: { label: 'Undo', onClick: () => restoreChore(ctx, { ...c, nextId }, chores) } });
  };

  const todayList = [
    ...eventsOn(allEvents, today).map((e) => ({ id: e.id, title: e.title, icon: e.icon || kindOf(e.kind, household?.eventKinds || []).icon, time: e.allDay ? null : e.time })),
    ...(todos || []).filter((t) => !t.done && !t.shared && t.dueDate === today).map((t) => ({ id: `t${t.id}`, title: t.title, icon: '☑️', time: null })),
  ];
  const summary = [];
  if (mineCount) summary.push(mineCount === 1 ? '1 chore for you today' : `${mineCount} chores for you today`);
  if (pending.length) summary.push(pending.length === 1 ? '1 thing to buy' : `${pending.length} things to buy`);

  return (
    <div className="screen today">
      <section className="hero compact">
        <div className="hero-top">
          <span className="hero-emoji">{emojiFor(hour)}</span>
          <div className="grow">
            <h2>
              {greeting(hour)}, {me?.name}
            </h2>
            <p className="hero-date">{longDate}</p>
          </div>
        </div>
        {todayList.length > 0 && (
          <ul className="hero-today" onClick={() => go('calendar')}>
            {todayList.slice(0, 4).map((x) => (
              <li key={x.id}>
                <span className="hero-time">{x.time || '·'}</span>
                <span>{x.icon}</span>
                <span className="grow hero-title">{x.title}</span>
              </li>
            ))}
            {todayList.length > 4 && <li className="hero-more">{__tt('+{0} more', [todayList.length - 4])}</li>}
          </ul>
        )}
        <p className="hero-summary">{summary.length ? summary.join(' · ') : todayList.length ? '' : 'Nothing pressing today. Enjoy it! ✨'}</p>
      </section>

      {(() => {
        const n = todayIndex(now);
        const people = [me, partner].filter(Boolean).map((m) => {
          const sc = schedules?.[m.uid];
          const parts = [workLine(sc?.days?.[n]), ...activitiesFor(sc, n).map(activityLine)].filter(Boolean);
          return { m, sc, parts };
        }).filter((p) => p.sc && (p.m.uid === uid || p.sc.shared) && p.parts.length);
        if (!people.length) return null;
        return (
          <section className="card tcard" onClick={() => go('schedule')}>
            <div className="tcard-head">
              <CalendarClock size={18} />
              <h3>Today's schedule</h3>
              <ChevronRight size={18} className="tcard-go" />
            </div>
            <ul className="mini-list">
              {people.map(({ m, parts }) => (
                <li key={m.uid} className="sched-today-row">
                  <Avatar member={m} size={22} />
                  <span>{parts.join(' · ')}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })()}

      <section className="card tcard" onClick={() => go('meals')}>
        <div className="tcard-head">
          <UtensilsCrossed size={18} />
          <h3>On the menu today</h3>
          <ChevronRight size={18} className="tcard-go" />
        </div>
        <div className="today-meals">
          {meals.map(({ id, label, Icon, meal }) => (
            <div key={id} className={`today-meal ${meal ? 'filled' : ''}`}>
              <Icon size={15} />
              <span className="muted small">{label}</span>
              <strong className="meal-title">{meal ? meal.title : '—'}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="card tcard">
        <div className="tcard-head" onClick={() => go('chores')}>
          <ClipboardList size={18} />
          <h3>Chores for today</h3>
          <ChevronRight size={18} className="tcard-go" />
        </div>
        {dueChores.length === 0 ? (
          <p className="tcard-empty">All clear for today 🎉</p>
        ) : (
          <ul className="mini-list">
            {dueChores.slice(0, 6).map((c) => {
              const due = dueLabel(c.dueDate, today);
              return (
                <li key={c.id}>
                  <CheckButton checked={false} onClick={() => done(c)} label={`Complete ${c.task}`} tone={due.tone === 'danger' ? 'danger' : ''} />
                  <span className="grow mini-title">{c.task}</span>
                  {due.tone === 'danger' && <span className="tag danger">{due.text}</span>}
                  <span className="avatars">
                    {(c.assignees || []).map((id) => (
                      <Avatar key={id} member={memberMap[id]} size={20} />
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {(() => {
        const ups = upcomingEvents(allEvents, today, 7).filter((x) => x.inDays > 0).slice(0, 5);
        const nextTrip = trips.filter((t) => t.from && (t.to || t.from) >= today).sort((a, b) => a.from.localeCompare(b.from))[0];
        const tripIn = nextTrip ? dBetween(today, nextTrip.from) : null;
        const dueBills = bills.filter((b) => billVisible(b, today) && b.due && dBetween(today, b.due) <= 3).sort((a, b) => a.due.localeCompare(b.due));
        if (!ups.length && !(nextTrip && tripIn <= 60) && !dueBills.length) return null;
        const when = (n) => (n === 0 ? __t('Today') : n === 1 ? __t('Tomorrow') : new Intl.DateTimeFormat('el-GR', { weekday: 'short', day: 'numeric', month: 'numeric' }).format(new Date(`${addDaysToday(today, n)}T12:00:00`)));
        return (
          <section className="card tcard upcoming-card">
            <div className="tcard-head" onClick={() => go('calendar')}>
              <CalendarDays size={18} />
              <h3>Coming up</h3>
              <ChevronRight size={18} className="tcard-go" />
            </div>
            <ul className="mini-list">
              {nextTrip && tripIn <= 60 && (
                <li onClick={() => go('trips')}>
                  <span className="mini-emoji">{nextTrip.emoji || '✈️'}</span>
                  <span className="grow mini-title">
                    {nextTrip.name}
                    <span className="pick-meta">{tripIn <= 0 ? __t('Happening now!') : tripIn === 1 ? __t('Tomorrow!') : __tt('in {0} days', [tripIn])}</span>
                  </span>
                </li>
              )}
              {ups.map(({ e, d, inDays }) => (
                <li key={`${e.id}${d}`} onClick={() => go('calendar')}>
                  <span className="mini-emoji">{e.icon || kindOf(e.kind, household?.eventKinds || []).icon}</span>
                  <span className="grow mini-title">
                    {e.title}
                    {yearsSince(e, d) ? ` · ${yearsSince(e, d)}` : ''}
                    <span className="pick-meta">{[when(inDays), timeRange(e)].filter(Boolean).join(' · ')}</span>
                  </span>
                </li>
              ))}
              {dueBills.map((b) => (
                <li key={b.id} onClick={() => go('bills')}>
                  <span className="mini-emoji">💶</span>
                  <span className="grow mini-title">
                    {b.name}
                    {b.amount ? ` · €${b.amount.toFixed(2)}` : ''}
                    <span className="pick-meta">{b.due < today ? __t('Overdue') : __tt('due {0}', [when(dBetween(today, b.due))])}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })()}

      {thirsty.length > 0 && (
        <section className="card tcard plants-today">
          <div className="tcard-head" onClick={() => go('plants')}>
            <Sprout size={18} />
            <h3>Plants to check</h3>
            <ChevronRight size={18} className="tcard-go" />
          </div>
          <ul className="mini-list">
            {thirsty.slice(0, 6).map(({ p, st }) => (
              <li key={p.id}>
                <span className="mini-emoji">{p.icon || '🪴'}</span>
                <span className="grow mini-title">
                  {p.name}
                  <span className="pick-meta">
                    {st.state === 'late' ? __t('Water it — check the soil first') : __t('Check the soil')} · {glassesText(st.s.gMin, st.s.gMax).split(' · ')[0]}
                  </span>
                </span>
                <button className="btn small" onClick={() => waterPlant(ctx, p, today)} aria-label={__tt('Watered {0}', [p.name])}>
                  <Droplets size={14} /> {__t('Watered')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="tgrid">
        <section className="card tcard compact" onClick={() => go('shopping')}>
          <div className="tcard-head">
            <ShoppingCart size={18} />
            <h3>Shopping</h3>
          </div>
          <strong className="big-number">{pending.length}</strong>
          <div className="store-dots">
            {byStore.slice(0, 4).map((s) => (
              <span key={s.id} title={s.name}>
                {s.icon} {s.count}
              </span>
            ))}
            {!byStore.length && <span className="muted small">Nothing to buy</span>}
          </div>
        </section>

        <section className="card tcard compact" onClick={() => go('owed')}>
          <div className="tcard-head">
            <HandCoins size={18} />
            <h3>Owed</h3>
          </div>
          <strong className={`big-number ${net > 0 ? 'plus' : net < 0 ? 'minus' : ''}`}>{money(Math.abs(net))}</strong>
          <span className="muted small">{!partner ? '—' : net === 0 ? 'All square' : net > 0 ? `${partner.name} owes you` : `You owe ${partner.name}`}</span>
        </section>
      </div>

      {(() => {
        const picks = athensToday(today);
        const museum = nextFreeMuseumDays(today, 1)[0];
        const museumSoon = museum && daysBetween(today, museum) <= 7;
        if (!picks.length && !museumSoon) return null;
        return (
          <section className="card tcard athens-card">
            <div className="tcard-head" onClick={() => go('athens')}>
              <span className="mini-emoji">🎟</span>
              <h3>Today in Athens</h3>
              <ChevronRight size={18} className="tcard-go" />
            </div>
            {picks.length > 0 && (
              <ul className="mini-list athens-picks">
                {picks.map((p) => (
                  <li key={p.id} onClick={() => p.link && window.open(p.link, '_blank', 'noopener')}>
                    <span className="mini-emoji">{p.icon}</span>
                    <span className="grow mini-title">
                      {p.title}
                      {p.meta && <span className="pick-meta">{p.meta}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {museumSoon && (
              <p className="museum-line">
                🏛 {museum === today ? __t('Free entry to public museums today!') : __tt('Free entry to public museums in {0} days', [daysBetween(today, museum)])}
              </p>
            )}
          </section>
        );
      })()}

      {nextPlans.length > 0 && (
        <section className="card tcard" onClick={() => go('together')}>
          <div className="tcard-head">
            <Sparkles size={18} />
            <h3>Coming up together</h3>
            <ChevronRight size={18} className="tcard-go" />
          </div>
          <ul className="mini-list">
            {nextPlans.map((i) => {
              const days = daysBetween(today, i.date);
              return (
                <li key={i.id}>
                  <span className="mini-emoji">{catMap[i.categoryId]?.icon || '⭐'}</span>
                  <span className="grow mini-title">{i.title}</span>
                  <span className="tag info">
                    <CalendarDays size={11} /> {days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `in ${days} days`}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {members.length > 1 && (
        <section className="card tcard race">
          <div className="tcard-head">
            <Trophy size={18} />
            <h3>This week's chore champion</h3>
          </div>
          {race.counts.map((m) => (
            <div key={m.uid} className="race-row">
              <span className="race-name">
                <Avatar member={m} size={24} /> {m.name} {race.leader?.uid === m.uid && <span className="crown">👑</span>}
              </span>
              <span className="race-track">
                <span className="race-fill" style={{ width: `${race.max ? (m.count / race.max) * 100 : 0}%`, background: m.color }} />
              </span>
              <strong className="race-count">{m.count}</strong>
            </div>
          ))}
          <p className="muted small race-note">{race.max === 0 ? 'No chores completed yet this week. Who starts?' : race.leader ? (race.leader.uid === uid ? 'You are in the lead!' : `${race.leader.name} is in the lead!`) : "It's a tie!"}</p>
        </section>
      )}
    </div>
  );
}
