import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInvestmentTransactions,
  buildMonthlyInvestmentAdditions,
} from '../src/utils/investmentTransactions.js';

test('monthly additions include SIP principal recorded in the selected month', () => {
  const additions = buildMonthlyInvestmentAdditions([
    {
      id: 'fund-1',
      name: 'Index Fund',
      type: 'mutual_funds',
      history: [
        { date: '2026-11-02', investedAmount: 10000 },
        { date: '2026-12-01', investedAmount: 10000 },
        { date: '2026-12-01', investedAmount: 15000 },
        { date: '2026-12-04', investedAmount: 20000 },
        { date: '2027-01-01', investedAmount: 25000 },
      ],
    },
  ], '2026-12');

  assert.equal(additions.length, 1);
  assert.equal(additions[0].added, 10000);
  assert.equal(additions[0].date, '2026-12-04');
});

test('investment transactions report principal changes, not NAV changes', () => {
  const transactions = buildInvestmentTransactions({
    history: [
      { date: '2026-11-01', investedAmount: 10000, currentValue: 11000 },
      { date: '2026-12-01', investedAmount: 15000, currentValue: 17000 },
      { date: '2026-12-02', investedAmount: 15000, currentValue: 18000 },
    ],
  });

  assert.deepEqual(transactions, [
    { date: '2026-11-01', added: 10000, totalInvested: 10000 },
    { date: '2026-12-01', added: 5000, totalInvested: 15000 },
  ]);
});
