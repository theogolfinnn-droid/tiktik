import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextDueDate, addPeriod, dueLabel, periodRange, nextWeekday } from '../src/lib/dates.js';
import { parseQuickAdd, formatQty, suggestStoreIcon, matches } from '../src/lib/format.js';
import { shoppingStats, choreStats, timeBuckets, isOverdue } from '../src/lib/analytics.js';

test('weekly chore completed early goes to the following week', () => {
  assert.equal(nextDueDate('2026-12-06', 'weekly', '2026-12-04'), '2026-12-13');
});
test('weekly chore completed late skips to the next future slot', () => {
  assert.equal(nextDueDate('2026-11-22', 'weekly', '2026-12-02'), '2026-12-06');
});
test('daily and once', () => {
  assert.equal(nextDueDate('2026-12-06', 'daily', '2026-12-06'), '2026-12-07');
  assert.equal(nextDueDate('2026-12-06', 'once', '2026-12-06'), null);
});
test('monthly keeps the anchor day across short months', () => {
  const feb = addPeriod('2027-01-31', 'monthly', 31);
  assert.equal(feb, '2027-02-28');
  assert.equal(addPeriod(feb, 'monthly', 31), '2027-03-31');
});
test('next Sunday', () => {
  assert.equal(nextWeekday(0, '2026-12-07'), '2026-12-13');
  assert.equal(nextWeekday(0, '2026-12-06'), '2026-12-06');
});
test('due labels', () => {
  assert.equal(dueLabel('2026-12-05', '2026-12-06').tone, 'danger');
  assert.equal(dueLabel('2026-12-06', '2026-12-06').text, 'Today');
  assert.equal(dueLabel('2026-12-07', '2026-12-06').text, 'Tomorrow');
});
test('quick add parsing', () => {
  assert.deepEqual(parseQuickAdd('Milk'), { product: 'Milk', quantity: null, unit: null });
  assert.deepEqual(parseQuickAdd('Milk 2'), { product: 'Milk', quantity: 2, unit: null });
  assert.deepEqual(parseQuickAdd('Milk 2 Liters'), { product: 'Milk', quantity: 2, unit: 'Liters' });
  assert.deepEqual(parseQuickAdd('Coca Cola 1,5 L'), { product: 'Coca Cola', quantity: 1.5, unit: 'L' });
  assert.deepEqual(parseQuickAdd('Vitamin B12'), { product: 'Vitamin B12', quantity: null, unit: null });
  assert.deepEqual(parseQuickAdd('Αυγά 6 τεμ.'), { product: 'Αυγά', quantity: 6, unit: 'τεμ.' });
});
test('quantity and unit are independent', () => {
  assert.equal(formatQty({ quantity: null, unit: null }), '');
  assert.equal(formatQty({ quantity: 2, unit: null }), '2');
  assert.equal(formatQty({ quantity: null, unit: 'Liters' }), 'Liters');
  assert.equal(formatQty({ quantity: 2, unit: 'Liters' }), '2 Liters');
});
test('store icons and accent-insensitive search', () => {
  assert.equal(suggestStoreIcon('Bakery'), '🥖');
  assert.equal(suggestStoreIcon('Φούρνος'), '🥖');
  assert.ok(matches('γαλα', 'Γάλα'));
});
test('stats from real items', () => {
  const now = new Date();
  const items = [
    { purchased: true, purchasedBy: 'a', addedBy: 'b', storeId: 's1', addedAt: now, purchasedAt: now },
    { purchased: false, addedBy: 'a', storeId: 's1', addedAt: now },
    { purchased: true, purchasedBy: 'b', addedBy: 'b', storeId: 's2', addedAt: new Date(2020, 0, 1), purchasedAt: new Date(2020, 0, 2) },
  ];
  const s = shoppingStats(items, periodRange('30d'));
  assert.equal(s.total, 2);
  assert.equal(s.pending, 1);
  assert.equal(s.purchased, 1);
  assert.deepEqual(s.byUser, { a: 1 });
  const all = shoppingStats(items, periodRange('all'));
  assert.equal(all.purchased, 2);
  const weeks = timeBuckets(all.purchasedDates, 'month', periodRange('12m'));
  assert.equal(weeks.reduce((a, b) => a + b.count, 0), 1);
});
test('chore stats', () => {
  const today = '2026-12-06';
  const chores = [
    { completed: true, completedBy: 'a', dueDate: '2026-12-01', assignees: ['a'], completedAt: new Date() },
    { completed: false, dueDate: '2026-12-03', assignees: ['b'] },
    { completed: false, dueDate: '2099-12-10', assignees: ['a', 'b'] },
  ];
  const c = choreStats(chores, periodRange('all'), today);
  assert.equal(c.total, 2);
  assert.equal(c.overdue, 1);
  assert.equal(c.completed, 1);
  assert.equal(c.rate, 50);
  assert.equal(c.assigned.b, 1);
  assert.ok(isOverdue(chores[1], today));
});

import { scaleAmount, formatAmount, splitScaledText, scaleIngredients } from '../src/lib/format.js';
test('recipe scaling', () => {
  assert.equal(scaleAmount(200, 1.5), 300);
  assert.equal(scaleAmount(2, 1.5), 3);
  assert.equal(scaleAmount(1, 1.5), 1.5);
  assert.equal(formatAmount(1.5), '1½');
  assert.equal(formatAmount(0.75), '¾');
  assert.equal(formatAmount(3), '3');
  const parts = splitScaledText('Προσθέτουμε {200} ml νερό για 10 λεπτά', 2);
  assert.deepEqual(parts.map((p) => p.text ?? p.amount).join(''), 'Προσθέτουμε 400 ml νερό για 10 λεπτά');
  assert.deepEqual(scaleIngredients([{ product: 'Ρύζι', quantity: 250, unit: 'γρ.' }, { product: 'Αλάτι', quantity: null }], 2), [{ product: 'Ρύζι', quantity: 500, unit: 'γρ.' }, { product: 'Αλάτι', quantity: null }]);
});

test('overnight events show only on their first day', async () => {
  const { occursOn } = await import('../src/lib/calendar.js');
  const club = { date: '2027-01-02', endDate: '2027-01-03', allDay: false, time: '23:00', endTime: '07:00' };
  assert.equal(occursOn(club, '2027-01-02'), true);
  assert.equal(occursOn(club, '2027-01-03'), false);
  const trip = { date: '2027-01-02', endDate: '2027-01-03', allDay: false, time: '10:00', endTime: '18:00' };
  assert.equal(occursOn(trip, '2027-01-03'), true);
  const weekly = { date: '2027-01-01', endDate: '2027-01-02', allDay: false, time: '23:00', endTime: '05:00', repeat: 'weekly' };
  assert.equal(occursOn(weekly, '2027-01-08'), true);
  assert.equal(occursOn(weekly, '2027-01-09'), false);
});
