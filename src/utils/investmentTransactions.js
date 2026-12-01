import { DEFAULT_FAMILY_MEMBER } from './constants.js';

function getPeriodKey(value) {
  const normalizedValue = String(value || '').trim();
  return /^\d{4}-\d{2}/.test(normalizedValue) ? normalizedValue.slice(0, 7) : '';
}

export function buildMonthlyInvestmentAdditions(investments, periodKey) {
  return investments
    .map((investment) => {
      const history = [...(investment.history || [])].sort((left, right) => left.date.localeCompare(right.date));
      const monthEntries = history.filter((entry) => getPeriodKey(entry.date) === periodKey);
      if (!monthEntries.length) return null;
      const lastMonthEntry = monthEntries[monthEntries.length - 1];
      const endOfMonthInvested = Number(lastMonthEntry.investedAmount) || 0;
      const priorEntry = [...history].reverse().find((entry) => getPeriodKey(entry.date) < periodKey);
      const baselineInvested = priorEntry ? (Number(priorEntry.investedAmount) || 0) : 0;
      return {
        id: investment.id,
        name: investment.name,
        type: investment.type,
        memberName: investment.memberName || DEFAULT_FAMILY_MEMBER.name,
        date: lastMonthEntry.date,
        added: endOfMonthInvested - baselineInvested,
      };
    })
    .filter((item) => item && item.added !== 0)
    .sort((left, right) => right.added - left.added);
}

export function buildInvestmentTransactions(investment) {
  const history = [...(investment.history || [])]
    .sort((left, right) => left.date.localeCompare(right.date));

  let previousInvested = 0;
  const rows = [];
  history.forEach((entry, index) => {
    const totalInvested = Number(entry.investedAmount) || 0;
    const added = index === 0 ? totalInvested : totalInvested - previousInvested;
    previousInvested = totalInvested;
    if (added !== 0 || index === 0) rows.push({ date: entry.date, added, totalInvested });
  });

  return rows;
}
