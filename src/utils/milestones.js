// Wealth milestones: rewards that unlock when net worth (or spendable wealth)
// crosses a line, e.g. "buy a car at ₹2 Cr". Nothing is set aside; the trigger
// is the household's total, measured live.

export const LOCKED_TYPES = ['epf', 'ppf', 'nps'];
export const MILESTONE_ANNUAL_RETURN = 0.10;
export const MILESTONE_ICONS = ['🚗', '✈️', '🏠', '🏖️', '💍', '🎓', '⌚', '🏍️', '🎁', '🎉'];

const num = (value) => Number(value) || 0;
const text = (value, max) => String(value || '').trim().slice(0, max);
const dateOrEmpty = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? value : '');

export function normalizeMilestone(milestone) {
  return {
    id: text(milestone?.id, 64),
    name: text(milestone?.name, 60),
    icon: text(milestone?.icon, 8) || '🎯',
    triggerAmount: Math.max(0, num(milestone?.triggerAmount)),
    basis: milestone?.basis === 'spendable' ? 'spendable' : 'networth',
    cost: Math.max(0, num(milestone?.cost)),
    stayAbove: Boolean(milestone?.stayAbove),
    memberId: text(milestone?.memberId, 64) || 'all',
    memberName: text(milestone?.memberName, 40) || 'Whole family',
    notes: text(milestone?.notes, 300),
    unlockedAt: dateOrEmpty(milestone?.unlockedAt),
    celebratedAt: dateOrEmpty(milestone?.celebratedAt),
    doneAt: dateOrEmpty(milestone?.doneAt),
    actualCost: Math.max(0, num(milestone?.actualCost)),
  };
}

export function normalizeMilestones(list) {
  return (Array.isArray(list) ? list : [])
    .map(normalizeMilestone)
    .filter((milestone) => milestone.id && milestone.name && milestone.triggerAmount > 0);
}

/** The line that has to be crossed: with stayAbove, the cost sits on top. */
export const triggerLine = (milestone) => milestone.triggerAmount + (milestone.stayAbove ? milestone.cost : 0);

const inScope = (investment, memberId) => memberId === 'all' || (investment.memberId || 'me') === memberId;
const countsFor = (investment, basis) => basis !== 'spendable' || !LOCKED_TYPES.includes(investment.type);

/**
 * Wealth measured for one milestone. The whole family counts cash and loans;
 * a single member counts only their own holdings.
 */
export function measureWealth({ investments = [], cash = 0, loans = [] }, { memberId = 'all', basis = 'networth' } = {}) {
  const holdings = investments
    .filter((investment) => inScope(investment, memberId) && countsFor(investment, basis))
    .reduce((sum, investment) => sum + num(investment.currentValue), 0);
  if (memberId !== 'all') return holdings;
  const debt = loans.reduce((sum, loan) => sum + num(loan.outstandingBalance ?? loan.loanAmount ?? loan.principalAmount ?? loan.principal), 0);
  return holdings + num(cash) - debt;
}

const PER_MONTH = { monthly: 1, quarterly: 3, yearly: 12 };

/** Money going in each month through recurring investments in this scope. */
export function monthlyContribution({ investments = [], recurringEntries = [] }, { memberId = 'all', basis = 'networth' } = {}) {
  const byId = new Map(investments.map((investment) => [investment.id, investment]));
  return recurringEntries
    .filter((entry) => entry.kind === 'investment')
    .reduce((sum, entry) => {
      const linked = byId.get(entry.linkedInvestmentId);
      const holding = linked || { type: entry.investmentType, memberId: 'me' };
      if (!inScope(holding, memberId) || !countsFor(holding, basis)) return sum;
      return sum + num(entry.amount) / (PER_MONTH[entry.frequency] || 1);
    }, 0);
}

/**
 * Months until `current` reaches `target` if `monthly` keeps going in and the
 * pot grows at `annualReturn`. null when it never gets there within 50 years.
 */
export function monthsToReach(current, target, monthly, annualReturn = MILESTONE_ANNUAL_RETURN) {
  if (current >= target) return 0;
  const rate = annualReturn / 12;
  let value = current;
  for (let month = 1; month <= 600; month += 1) {
    value = value * (1 + (value > 0 ? rate : 0)) + monthly;
    if (value >= target) return month;
  }
  return null;
}

function addMonths(today, months) {
  const [year, month] = today.split('-').map(Number);
  const date = new Date(year, month - 1 + months, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
}

/**
 * Attach live progress to each milestone: wealth, line, status
 * ('upcoming' | 'unlocked' | 'done'), how far to go and an expected month.
 */
export function evaluateMilestones(milestones, data, today) {
  return milestones.map((milestone) => {
    const scope = { memberId: milestone.memberId, basis: milestone.basis };
    const wealth = measureWealth(data, scope);
    const line = triggerLine(milestone);
    const reached = wealth >= line;
    const status = milestone.doneAt ? 'done' : (milestone.unlockedAt || reached ? 'unlocked' : 'upcoming');
    const months = status === 'upcoming' ? monthsToReach(wealth, line, monthlyContribution(data, scope)) : 0;
    return {
      ...milestone,
      wealth,
      line,
      status,
      reached,
      dipped: status === 'unlocked' && !reached,
      remaining: Math.max(0, line - wealth),
      progress: line > 0 ? Math.max(0, Math.min(1, wealth / line)) : 0,
      etaMonths: months,
      etaDate: months ? addMonths(today, months) : '',
    };
  }).sort((left, right) => left.line - right.line || left.name.localeCompare(right.name));
}

/** Milestones that crossed their line and have no unlock date yet. */
export const newlyUnlocked = (evaluated) => evaluated.filter((milestone) => milestone.reached && !milestone.unlockedAt && !milestone.doneAt);

/** "~Aug 2027" for an upcoming milestone. */
export function etaLabel(milestone) {
  if (milestone.status !== 'upcoming') return '';
  if (!milestone.etaDate) return 'Not reachable at the current pace';
  const [year, month] = milestone.etaDate.split('-').map(Number);
  return `~${new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}`;
}
