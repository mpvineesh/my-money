import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInvestmentActivity, buildExpenseActivity, editContributionInHistory } from '../src/utils/activity.js';
import { mergeHistorySnapshot } from '../src/utils/investmentHistory.js';

const history = [
  { date: '2026-10-01', investedAmount: 10000, currentValue: 11000 },
  { date: '2026-11-01', investedAmount: 11000, currentValue: 12100 },
  { date: '2026-11-20', investedAmount: 11000, currentValue: 12500 },
  { date: '2026-12-01', investedAmount: 12000, currentValue: 13600 },
];

test('activity lists principal changes only, with inferred SIP source', () => {
  const rows = buildInvestmentActivity(
    [{ id: 'f', name: 'Fund', type: 'mutual_funds', history }],
    [{ kind: 'investment', linkedInvestmentId: 'f', amount: 1000 }],
  );
  assert.deepEqual(rows.map((row) => [row.date, row.amount, row.source]), [
    ['2026-10-01', 10000, 'manual'],
    ['2026-11-01', 1000, 'recurring'],
    ['2026-12-01', 1000, 'recurring'],
  ]);
});

test('expenses created by a recurring entry are marked as such', () => {
  const rows = buildExpenseActivity([
    { id: 'recurring_x_2026-11-05', name: 'Internet', amount: 500, date: '2026-11-05' },
    { id: 'abc', name: 'Lunch', amount: 200, dateTime: '2026-11-06T13:00' },
  ]);
  assert.deepEqual(rows.map((row) => [row.name, row.amount, row.source, row.date]), [
    ['Internet', -500, 'recurring', '2026-11-05'],
    ['Lunch', -200, 'expense', '2026-11-06'],
  ]);
});

test('changing an amount shifts every later snapshot', () => {
  const { history: next, investedDelta } = editContributionInHistory(history, { date: '2026-11-01', amount: 1000 }, { date: '2026-11-01', amount: 1500 });
  assert.equal(investedDelta, 500);
  assert.deepEqual(next.map((e) => [e.date, e.investedAmount, e.currentValue]), [
    ['2026-10-01', 10000, 11000],
    ['2026-11-01', 11500, 12600],
    ['2026-11-20', 11500, 13000],
    ['2026-12-01', 12500, 14100],
  ]);
});

test('moving a contribution to another date moves it between months', () => {
  const { history: next, investedDelta } = editContributionInHistory(history, { date: '2026-12-01', amount: 1000 }, { date: '2026-11-28', amount: 1000 });
  assert.equal(investedDelta, 0);
  const asOf = (d) => next.filter((e) => e.date <= d).pop().investedAmount;
  assert.equal(asOf('2026-11-30'), 12000);
  assert.equal(asOf('2026-12-31'), 12000);
  assert.equal(next.find((e) => e.date === '2026-11-28').source, 'edit');
});

test('deleting a contribution removes it and the emptied snapshot', () => {
  const { history: next, investedDelta } = editContributionInHistory(history, { date: '2026-12-01', amount: 1000 }, { date: '2026-12-01', amount: 0 });
  assert.equal(investedDelta, -1000);
  assert.equal(next[next.length - 1].investedAmount, 11000);
  assert.equal(next.some((e) => e.date === '2026-12-01' && e.investedAmount === 12000), false);
});

test('a NAV refresh keeps the source of the day it lands on', () => {
  const tagged = mergeHistorySnapshot(
    [{ date: '2026-12-01', investedAmount: 12000, currentValue: 13600, source: 'auto' }],
    '2026-12-01',
    { investedAmount: 12000, currentValue: 13700 },
    { investedAmount: 12000, currentValue: 13600 },
  );
  assert.equal(tagged[0].source, 'auto');
  assert.equal(tagged[0].currentValue, 13700);
});

test('a stale dd-mm-yyyy NAV date does not beat a newer SIP NAV', async () => {
  const { recurringInvestmentChanges } = await import('../src/utils/recurringInvestment.js');
  const changes = recurringInvestmentChanges(
    { id: 'f', schemeCode: '1', units: 100, investedAmount: 1000, navValue: 10, navDate: '30-11-2026' },
    100, '2026-12-03', { nav: 11, date: '2026-12-03' },
  );
  assert.equal(changes.navValue, 11);
  assert.equal(changes.navDate, '2026-12-03');
});
