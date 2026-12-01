// Investment history is a list of dated snapshots, each holding the cumulative
// invested amount and the current value as of that date. Charts and the monthly
// review derive "money added in a month" from the change between snapshots.
//
// A contribution can be dated later than "now": a SIP scheduled for 3 Dec that is
// paid on 30 Nov is recorded against 3 Dec. Any save in between (a NAV refresh,
// an edit) must not pull that contribution back into the earlier date, and a
// contribution recorded for an earlier date must flow into the later snapshots.

const amount = (value) => Number(value) || 0;
const clamp = (value) => Math.max(0, value);

/**
 * Write a snapshot for `snapshotDate` and keep the snapshots around it consistent.
 * @param {{date:string, investedAmount:number, currentValue:number}[]} history
 * @param {string} snapshotDate ISO date being saved
 * @param {{investedAmount:number, currentValue:number}} next totals after this save
 * @param {{investedAmount:number, currentValue:number}|null} previous totals before it
 * @returns history sorted by date
 */
export function mergeHistorySnapshot(history, snapshotDate, next, previous = null) {
  const entries = (Array.isArray(history) ? history : [])
    .filter((entry) => entry?.date && entry.date !== snapshotDate)
    .sort((left, right) => left.date.localeCompare(right.date));
  const existing = (Array.isArray(history) ? history : []).find((entry) => entry?.date === snapshotDate) || null;
  const earlier = entries.filter((entry) => entry.date < snapshotDate);
  const later = entries.filter((entry) => entry.date > snapshotDate);
  // Tag the snapshot with who added money when this save changed the invested total;
  // otherwise (a NAV refresh) keep any tag already on this date.
  const investedChanged = previous ? amount(next?.investedAmount) !== amount(previous.investedAmount) : !existing;
  const source = (investedChanged && next?.source) || existing?.source || '';
  const snapshot = {
    date: snapshotDate,
    investedAmount: amount(next?.investedAmount),
    currentValue: amount(next?.currentValue),
    ...(source ? { source } : {}),
  };
  if (later.length === 0) return [...earlier, snapshot];

  // Money already recorded against later dates: what the last later snapshot holds
  // beyond what was invested as of this date before this save.
  const before = existing || earlier[earlier.length - 1] || null;
  const laterContribution = clamp(amount(later[later.length - 1].investedAmount) - amount(before?.investedAmount));
  // What this save itself changed; later snapshots are cumulative, so they move with it.
  const investedChange = previous ? snapshot.investedAmount - amount(previous.investedAmount) : 0;
  const valueChange = previous ? snapshot.currentValue - amount(previous.currentValue) : 0;

  return [
    ...earlier,
    {
      date: snapshotDate,
      investedAmount: clamp(snapshot.investedAmount - laterContribution),
      // Later contributions are excluded at cost; their gains belong to their own date.
      currentValue: clamp(snapshot.currentValue - laterContribution),
      ...(source ? { source } : {}),
    },
    ...later.map((entry) => ({
      ...entry,
      investedAmount: clamp(amount(entry.investedAmount) + investedChange),
      currentValue: clamp(amount(entry.currentValue) + valueChange),
    })),
  ];
}
