import test from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicateHolding, mergeIntoHolding } from '../src/utils/holdings.js';

const holdings = [
  { id: 'a', memberId: 'me', type: 'mutual_funds', name: 'DSP Large Cap', schemeCode: '119250', units: 400, investedAmount: 200000, currentValue: 215000, navValue: 539 },
  { id: 'b', memberId: 'spouse', type: 'mutual_funds', name: 'DSP Large Cap', schemeCode: '119250', units: 10 },
  { id: 'c', memberId: 'me', type: 'stocks', name: 'Kotak Stocks' },
];

test('same scheme for the same member is a duplicate; other members are not', () => {
  assert.equal(findDuplicateHolding(holdings, { schemeCode: '119250', memberId: 'me' })?.id, 'a');
  assert.equal(findDuplicateHolding(holdings, { schemeCode: '119250', memberId: 'spouse' })?.id, 'b');
  assert.equal(findDuplicateHolding(holdings, { schemeCode: '999', memberId: 'me' }), null);
});

test('without a scheme, matches on type and name ignoring case and spaces', () => {
  assert.equal(findDuplicateHolding(holdings, { type: 'stocks', name: '  kotak  stocks ' })?.id, 'c');
  assert.equal(findDuplicateHolding(holdings, { type: 'bonds', name: 'Kotak Stocks' }), null);
});

test('merging adds units and cost, and re-prices at the NAV', () => {
  assert.deepEqual(mergeIntoHolding(holdings[0], { units: 32, investedAmount: 15000, navValue: 540, navDate: '2026-12-01' }), {
    units: 432, investedAmount: 215000, currentValue: Math.round(432 * 540), navValue: 540, navDate: '2026-12-01',
  });
});
