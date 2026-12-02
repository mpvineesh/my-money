import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMilestones, measureWealth, monthlyContribution, monthsToReach, newlyUnlocked, normalizeMilestones,
} from '../src/utils/milestones.js';

const data = {
  investments: [
    { id: 'mf', type: 'mutual_funds', memberId: 'me', currentValue: 15000000 },
    { id: 'epf', type: 'epf', memberId: 'me', currentValue: 4000000 },
    { id: 'wife', type: 'mutual_funds', memberId: 'sruthi', currentValue: 1000000 },
  ],
  cash: 500000,
  loans: [{ outstandingBalance: 300000 }],
  recurringEntries: [
    { kind: 'investment', linkedInvestmentId: 'mf', amount: 100000, frequency: 'monthly' },
    { kind: 'investment', linkedInvestmentId: 'epf', amount: 30000, frequency: 'monthly' },
    { kind: 'investment', linkedInvestmentId: 'wife', amount: 120000, frequency: 'yearly' },
    { kind: 'expense', amount: 999999 },
  ],
};

test('net worth counts everything; spendable leaves out EPF/PPF/NPS', () => {
  assert.equal(measureWealth(data), 15000000 + 4000000 + 1000000 + 500000 - 300000);
  assert.equal(measureWealth(data, { basis: 'spendable' }), 15000000 + 1000000 + 500000 - 300000);
  assert.equal(measureWealth(data, { memberId: 'sruthi' }), 1000000);
});

test('monthly contribution spreads yearly entries and respects the basis', () => {
  assert.equal(monthlyContribution(data), 100000 + 30000 + 10000);
  assert.equal(monthlyContribution(data, { basis: 'spendable' }), 110000);
  assert.equal(monthlyContribution(data, { memberId: 'sruthi' }), 10000);
});

test('months to reach compounds growth on top of contributions', () => {
  assert.equal(monthsToReach(100, 50, 0), 0);
  assert.equal(monthsToReach(0, 300, 100, 0), 3);
  assert.equal(monthsToReach(1000, 2000, 0, 0), null);
  const withGrowth = monthsToReach(18000000, 20000000, 200000);
  assert.ok(withGrowth > 0 && withGrowth < 10, `got ${withGrowth}`);
});

test('statuses, stay-above line and unlock detection', () => {
  const milestones = normalizeMilestones([
    { id: 'car', name: 'Car', triggerAmount: 20000000, cost: 1500000, stayAbove: true },
    { id: 'bike', name: 'Bike', triggerAmount: 20000000 },
    { id: 'trip', name: 'Trip', triggerAmount: 22000000, basis: 'spendable' },
    { id: 'tv', name: 'TV', triggerAmount: 25000000, unlockedAt: '2026-11-01' },
    { id: 'old', name: 'Phone', triggerAmount: 1000, doneAt: '2026-01-01' },
    { id: '', name: 'bad', triggerAmount: 5 },
  ]);
  assert.equal(milestones.length, 5);
  const evaluated = evaluateMilestones(milestones, data, '2026-12-02');
  const byId = Object.fromEntries(evaluated.map((m) => [m.id, m]));
  assert.equal(byId.bike.status, 'unlocked');
  assert.equal(byId.car.status, 'upcoming');
  assert.equal(byId.car.line, 21500000);
  assert.equal(byId.car.remaining, 1300000);
  assert.match(byId.car.etaDate, /^2027-0\d-01$/);
  assert.equal(byId.trip.wealth, 16200000);
  assert.equal(byId.tv.dipped, true);
  assert.equal(byId.old.status, 'done');
  assert.deepEqual(newlyUnlocked(evaluated).map((m) => m.id), ['bike']);
  assert.deepEqual(evaluated.map((m) => m.id), ['old', 'bike', 'car', 'trip', 'tv']);
});
