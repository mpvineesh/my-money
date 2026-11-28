import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeHistorySnapshot } from '../src/utils/investmentHistory.js';

const snap = (date, investedAmount, currentValue = investedAmount) => ({ date, investedAmount, currentValue });
// Money added per month, derived the way the monthly review does: change in cumulative invested.
function addedByMonth(history) {
  const out = {};
  let last = 0;
  for (const entry of history) {
    const month = entry.date.slice(0, 7);
    out[month] = (out[month] || 0) + (entry.investedAmount - last);
    last = entry.investedAmount;
  }
  return out;
}

test('a plain save appends or replaces the snapshot for its date', () => {
  const history = [snap('2026-10-03', 100)];
  assert.deepEqual(mergeHistorySnapshot(history, '2026-11-03', snap('', 200), snap('', 100)), [snap('2026-10-03', 100), snap('2026-11-03', 200)]);
  assert.deepEqual(mergeHistorySnapshot(history, '2026-10-03', snap('', 150, 160), snap('', 100)), [snap('2026-10-03', 150, 160)]);
  assert.deepEqual(mergeHistorySnapshot([], '2026-10-03', snap('', 50), null), [snap('2026-10-03', 50)]);
});

test('a SIP paid on 30 Nov for 3 Dec stays in December through later saves', () => {
  // Before: 100 invested as of 3 Nov. The 3 Dec SIP of 10 is recorded early on 30 Nov.
  let history = mergeHistorySnapshot([snap('2026-11-03', 100, 120)], '2026-12-03', snap('', 110, 130), snap('', 100, 120));
  assert.deepEqual(addedByMonth(history), { '2026-11': 100, '2026-12': 10 });

  // A NAV refresh the same evening saves a 30 Nov snapshot with the new totals.
  history = mergeHistorySnapshot(history, '2026-11-30', snap('', 110, 133), snap('', 110, 130));
  assert.deepEqual(history, [snap('2026-11-03', 100, 120), snap('2026-11-30', 100, 123), snap('2026-12-03', 110, 133)]);
  assert.deepEqual(addedByMonth(history), { '2026-11': 100, '2026-12': 10 });

  // A second refresh the same day, and one on 1 Dec, change nothing about the months.
  history = mergeHistorySnapshot(history, '2026-11-30', snap('', 110, 135), snap('', 110, 133));
  history = mergeHistorySnapshot(history, '2026-12-01', snap('', 110, 136), snap('', 110, 135));
  assert.deepEqual(addedByMonth(history), { '2026-11': 100, '2026-12': 10 });
  assert.deepEqual(history.at(-1), snap('2026-12-03', 110, 136));

  // After the scheduled day, saves behave normally.
  history = mergeHistorySnapshot(history, '2026-12-05', snap('', 110, 140), snap('', 110, 136));
  assert.deepEqual(history.at(-1), snap('2026-12-05', 110, 140));
  assert.deepEqual(addedByMonth(history), { '2026-11': 100, '2026-12': 10 });
});

test('money added today while an early SIP is pending counts today and carries forward', () => {
  let history = [snap('2026-11-03', 100), snap('2026-12-03', 110)];
  history = mergeHistorySnapshot(history, '2026-11-30', snap('', 135, 135), snap('', 110, 110));
  assert.deepEqual(history, [snap('2026-11-03', 100), snap('2026-11-30', 125), snap('2026-12-03', 135)]);
  assert.deepEqual(addedByMonth(history), { '2026-11': 125, '2026-12': 10 });
});

test('a contribution recorded for an earlier date flows into later snapshots', () => {
  // 90 in October, a 10 lumpsum on 5 Nov, a refresh on 8 Nov; then the 3 Nov SIP of 10 is recorded late.
  const history = mergeHistorySnapshot(
    [snap('2026-10-30', 90), snap('2026-11-05', 100), snap('2026-11-08', 100, 104)],
    '2026-11-03', snap('', 110, 114), snap('', 100, 104),
  );
  assert.deepEqual(history, [snap('2026-10-30', 90), snap('2026-11-03', 100, 104), snap('2026-11-05', 110, 110), snap('2026-11-08', 110, 114)]);
  assert.deepEqual(addedByMonth(history), { '2026-10': 90, '2026-11': 20 });
});

test('an investment first recorded for a future date shows nothing before it', () => {
  const history = mergeHistorySnapshot([snap('2026-12-03', 50)], '2026-11-30', snap('', 50, 50), snap('', 50, 50));
  assert.deepEqual(history, [snap('2026-11-30', 0, 0), snap('2026-12-03', 50)]);
});
