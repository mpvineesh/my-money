// A single timeline of money movements, and the history edits behind
// changing or removing an investment entry.
//
// Investment history is a list of cumulative snapshots ({ date, investedAmount,
// currentValue }). A "transaction" is a change in investedAmount between two
// consecutive snapshots; value-only snapshots (NAV refreshes) are not shown.
import { DEFAULT_FAMILY_MEMBER } from './constants.js';

const amount = (value) => Number(value) || 0;
const round2 = (value) => Math.round(value * 100) / 100;
const clamp = (value) => Math.max(0, value);

export const SOURCE_LABELS = {
  auto: 'Auto',
  recurring: 'Recurring',
  manual: 'Manual',
  lumpsum: 'Lumpsum',
  edit: 'Edited',
  redeem: 'Redeemed',
  switch_out: 'Switched out',
  switch_in: 'Switched in',
  expense: 'Manual',
};

function sortedHistory(history) {
  return [...(Array.isArray(history) ? history : [])]
    .filter((entry) => entry?.date)
    .sort((left, right) => left.date.localeCompare(right.date));
}

// Older entries carry no source. A positive addition matching a linked SIP's
// amount was almost certainly that SIP.
function inferSource(entry, added, sipAmounts) {
  if (entry.source) return entry.source;
  if (added > 0 && sipAmounts.some((sip) => Math.abs(sip - added) < 0.01)) return 'recurring';
  return 'manual';
}

export function buildInvestmentActivity(investments, recurringEntries = []) {
  const rows = [];
  (investments || []).forEach((investment) => {
    const sipAmounts = (recurringEntries || [])
      .filter((entry) => entry.kind === 'investment' && entry.linkedInvestmentId === investment.id)
      .map((entry) => amount(entry.amount));
    let previous = 0;
    sortedHistory(investment.history).forEach((entry, index) => {
      const invested = amount(entry.investedAmount);
      const added = round2(index === 0 ? invested : invested - previous);
      previous = invested;
      if (Math.abs(added) < 0.01) return;
      rows.push({
        key: `inv:${investment.id}:${entry.date}`,
        kind: 'investment',
        investmentId: investment.id,
        date: entry.date,
        amount: added,
        name: investment.name,
        type: investment.type,
        memberName: investment.memberName || DEFAULT_FAMILY_MEMBER.name,
        source: index === 0 && !entry.source ? 'manual' : inferSource(entry, added, sipAmounts),
        opening: index === 0,
        unitsTracked: Boolean(investment.schemeCode && amount(investment.units) > 0),
      });
    });
  });
  return rows;
}

export function buildExpenseActivity(expenses) {
  return (expenses || []).map((expense) => ({
    key: `exp:${expense.id}`,
    kind: 'expense',
    expenseId: expense.id,
    date: String(expense.dateTime || expense.date || '').slice(0, 10),
    amount: -amount(expense.amount),
    name: expense.name || 'Expense',
    type: expense.categoryLabel || expense.category || 'Expense',
    memberName: expense.paidByName || '',
    source: String(expense.id || '').startsWith('recurring_') ? 'recurring' : 'expense',
  })).filter((row) => row.date);
}

export function sortActivity(rows) {
  return [...rows].sort((left, right) => right.date.localeCompare(left.date)
    || Math.abs(right.amount) - Math.abs(left.amount));
}

/**
 * Change (or remove, with newAmount 0) the contribution recorded on `date`.
 * Later snapshots are cumulative, so they shift with it; value snapshots keep
 * their market moves. Returns the new history and the change in invested total.
 */
export function editContributionInHistory(history, { date, amount: oldAmount }, { date: newDate, amount: newAmount }) {
  const from = amount(oldAmount);
  const to = amount(newAmount);
  const targetDate = newDate || date;
  let entries = sortedHistory(history).map((entry) => ({ ...entry }));
  if (!entries.some((entry) => entry.date === date)) throw new Error('That entry no longer exists.');

  // Take the old contribution out from its date onwards.
  entries = entries.map((entry) => (entry.date >= date
    ? { ...entry, investedAmount: round2(clamp(amount(entry.investedAmount) - from)), currentValue: Math.round(clamp(amount(entry.currentValue) - from)) }
    : entry));

  if (to > 0) {
    if (!entries.some((entry) => entry.date === targetDate)) {
      const before = entries.filter((entry) => entry.date < targetDate).pop();
      entries.push({
        date: targetDate,
        investedAmount: amount(before?.investedAmount),
        currentValue: amount(before?.currentValue),
      });
      entries.sort((left, right) => left.date.localeCompare(right.date));
    }
    entries = entries.map((entry) => (entry.date >= targetDate
      ? { ...entry, investedAmount: round2(amount(entry.investedAmount) + to), currentValue: Math.round(amount(entry.currentValue) + to) }
      : entry));
    const target = entries.find((entry) => entry.date === targetDate);
    target.source = 'edit';
  }

  // Drop snapshots left identical to the one before them (an emptied contribution day).
  entries = entries.filter((entry, index) => {
    if (index === 0) return amount(entry.investedAmount) > 0 || amount(entry.currentValue) > 0 || entries.length === 1;
    const prev = entries[index - 1];
    return !(amount(prev.investedAmount) === amount(entry.investedAmount) && amount(prev.currentValue) === amount(entry.currentValue));
  });

  return { history: entries, investedDelta: round2(to - from) };
}
