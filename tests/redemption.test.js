import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRedemption, findDuplicateHolding, isActiveHolding } from '../src/utils/holdings.js';
import { mergeHistorySnapshot } from '../src/utils/investmentHistory.js';

const fund = {
  id: 'f1', memberId: 'me', type: 'mutual_funds', name: 'Axis Bluechip', schemeCode: '120465',
  units: 1000, investedAmount: 40000, currentValue: 50000, navValue: 50, sipAmount: 2000,
};

test('full redemption closes the holding and zeroes it', () => {
  const result = applyRedemption(fund, { amount: 49800, full: true, nav: 49.8, date: '2026-12-10' });
  assert.equal(result.costBasis, 40000);
  assert.deepEqual(
    { units: result.changes.units, invested: result.changes.investedAmount, value: result.changes.currentValue, status: result.changes.status, sip: result.changes.sipAmount },
    { units: 0, invested: 0, value: 0, status: 'redeemed', sip: 0 },
  );
  assert.equal(result.changes.redeemedOn, '2026-12-10');
  assert.equal(result.changes.historySource, 'redeem');
  assert.equal(result.changes.redemptions[0].amount, 49800);
  assert.equal(isActiveHolding({ ...fund, ...result.changes }), false);
});

test('full redemption works without a NAV (unlinked fund)', () => {
  const result = applyRedemption({ ...fund, schemeCode: '', units: 0 }, { amount: 51000, full: true, date: '2026-12-10' });
  assert.equal(result.changes.status, 'redeemed');
  assert.equal(result.changes.currentValue, 0);
});

test('partial redemption of a unit-tracked fund removes average cost of the units sold', () => {
  // ₹10,000 at NAV 50 = 200 units = 20% of the holding → 20% of ₹40,000 cost.
  const result = applyRedemption(fund, { amount: 10000, full: false, nav: 50, date: '2026-12-10' });
  assert.equal(result.costBasis, 8000);
  assert.equal(result.changes.units, 800);
  assert.equal(result.changes.investedAmount, 32000);
  assert.equal(result.changes.currentValue, 40000);
  assert.equal(result.changes.status, undefined);
});

test('partial redemption of a value-only holding scales by value', () => {
  const holding = { ...fund, schemeCode: '', units: 0 };
  const result = applyRedemption(holding, { amount: 25000, full: false, date: '2026-12-10' });
  assert.equal(result.costBasis, 20000);
  assert.equal(result.changes.currentValue, 25000);
  assert.equal(result.changes.units, undefined);
});

test('redeeming more than held is refused; a switch is tagged as switch_out', () => {
  assert.ok(applyRedemption(fund, { amount: 60000, full: false, nav: 50, date: '2026-12-10' }).error);
  assert.ok(applyRedemption(fund, { amount: 0, full: true, date: '2026-12-10' }).error);
  const result = applyRedemption(fund, { amount: 50000, full: true, nav: 50, date: '2026-12-10', kind: 'switch', switchedToName: 'Parag Parikh Flexi Cap' });
  assert.equal(result.changes.historySource, 'switch_out');
  assert.equal(result.changes.redemptions[0].switchedTo, 'Parag Parikh Flexi Cap');
});

test('a redeemed holding is not treated as a duplicate when buying the scheme again', () => {
  const closed = { ...fund, status: 'redeemed', units: 0 };
  assert.equal(findDuplicateHolding([closed], { schemeCode: '120465', memberId: 'me' }), null);
});

test('history keeps past values after a full redemption', () => {
  const history = [
    { date: '2026-10-01', investedAmount: 38000, currentValue: 45000 },
    { date: '2026-11-01', investedAmount: 40000, currentValue: 50000 },
  ];
  const merged = mergeHistorySnapshot(history, '2026-12-10', { investedAmount: 0, currentValue: 0, source: 'redeem' }, fund);
  assert.equal(merged.length, 3);
  assert.equal(merged[1].currentValue, 50000);
  assert.deepEqual(merged[2], { date: '2026-12-10', investedAmount: 0, currentValue: 0, source: 'redeem' });
});
