import test from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import { addMonthsToDateValue } from '../src/utils/dateMath.js';

test('monthly due dates keep their day of month in any timezone', () => {
  const previousTz = process.env.TZ;
  process.env.TZ = 'Asia/Kolkata';
  try {
    assert.equal(addMonthsToDateValue('2026-11-03', 1), '2026-12-03');
    assert.equal(addMonthsToDateValue('2026-12-03', 1), '2027-01-03');
    assert.equal(addMonthsToDateValue('2026-10-01', 1), '2026-11-01');
  } finally {
    process.env.TZ = previousTz;
  }
});

test('month-end dates clamp instead of overflowing', () => {
  assert.equal(addMonthsToDateValue('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonthsToDateValue('2028-01-31', 1), '2028-02-29');
  assert.equal(addMonthsToDateValue('2026-11-30', 3), '2027-02-28');
  assert.equal(addMonthsToDateValue('2026-06-15', 12), '2027-06-15');
});

test('invalid dates return empty', () => {
  assert.equal(addMonthsToDateValue('', 1), '');
});

test('recurring investments: early counts on schedule, late counts on recorded day', async () => {
  const { resolveRecurringRecordDates } = await import('../src/utils/recurringInvestment.js');
  assert.deepEqual(resolveRecurringRecordDates('investment', '2026-12-01', '2026-11-28'), {
    recordDate: '2026-12-01', paidEarlyDate: '2026-11-28', navLookupDate: '2026-11-28',
  });
  assert.deepEqual(resolveRecurringRecordDates('investment', '2026-12-01', '2026-12-04'), {
    recordDate: '2026-12-04', paidEarlyDate: '', navLookupDate: '2026-12-04',
  });
  assert.equal(resolveRecurringRecordDates('investment', '2026-12-01', '2026-12-01').recordDate, '2026-12-01');
  assert.equal(resolveRecurringRecordDates('expense', '2026-12-05', '2026-12-01').recordDate, '2026-12-01');
  assert.equal(resolveRecurringRecordDates('expense', '2026-11-05', '2026-12-01').recordDate, '2026-11-05');
});

test('auto-recorded SIPs count on their scheduled date even when opened later', async () => {
  const { resolveRecurringRecordDates } = await import('../src/utils/recurringInvestment.js');
  assert.deepEqual(resolveRecurringRecordDates('investment', '2027-01-01', '2027-01-04', { auto: true }), {
    recordDate: '2027-01-01', paidEarlyDate: '', navLookupDate: '2027-01-01',
  });
});

test('spending comparison follows the selected month', async () => {
  const { monthlyComparison } = await import('../src/utils/insights.js');
  const expenses = [
    { amount: 100, date: '2026-10-05', category: 'food' },
    { amount: 300, date: '2026-11-05', category: 'food' },
    { amount: 50, date: '2026-12-02', category: 'food' },
  ];
  const nov = monthlyComparison(expenses, [], '2026-11');
  assert.equal(nov.current, '2026-11');
  assert.equal(nov.previous, '2026-10');
  assert.equal(nov.currentTotal, 300);
  assert.equal(nov.deltaPct, 200);
  assert.equal(monthlyComparison(expenses).current, '2026-12');
});
