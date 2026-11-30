export const DEFAULT_INCOME_ASSETS = [
  { id: 'equity-funds', label: 'Equity mutual funds', allocationPct: 35, annualReturn: 10, incomeYield: 1.5, color: '#6366f1' },
  { id: 'bonds', label: 'Bonds', allocationPct: 20, annualReturn: 7, incomeYield: 7, color: '#0ea5e9' },
  { id: 'fixed-deposits', label: 'Fixed deposits', allocationPct: 30, annualReturn: 7, incomeYield: 7, color: '#14b8a6' },
  { id: 'debt-funds', label: 'Debt mutual funds', allocationPct: 10, annualReturn: 6.5, incomeYield: 6, color: '#f59e0b' },
  { id: 'reits', label: 'REITs', allocationPct: 5, annualReturn: 8, incomeYield: 6, color: '#ec4899' },
];

export const DEFAULT_INCOME_PLAN = {
  monthlyIncomeTarget: 50000,
  years: 10,
  inflationRate: 6,
  assets: DEFAULT_INCOME_ASSETS,
};

export function getIncomePlanAssetTotal(visibleInvestments, cash, investmentVisibilityMember) {
  const investmentTotal = (Array.isArray(visibleInvestments) ? visibleInvestments : [])
    .reduce((sum, investment) => sum + (Number(investment.currentValue) || 0), 0);
  return investmentTotal + (investmentVisibilityMember ? 0 : (Number(cash) || 0));
}

function finiteNonNegative(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : fallback;
}

export function rebalanceIncomeAllocation(assets, changedId, nextPct) {
  const changedPct = Math.min(100, finiteNonNegative(nextPct));
  const otherAssets = assets.filter((asset) => asset.id !== changedId);
  const otherTotal = otherAssets.reduce((sum, asset) => sum + finiteNonNegative(asset.allocationPct), 0);
  const remainingPct = 100 - changedPct;

  return assets.map((asset) => {
    if (asset.id === changedId) return { ...asset, allocationPct: changedPct };
    const allocationPct = otherTotal > 0
      ? remainingPct * finiteNonNegative(asset.allocationPct) / otherTotal
      : remainingPct / otherAssets.length;
    return { ...asset, allocationPct };
  });
}

export function calculateIncomePlan({ totalAssets, monthlyIncomeTarget, years, inflationRate, assets }) {
  const principal = finiteNonNegative(totalAssets);
  const targetToday = finiteNonNegative(monthlyIncomeTarget);
  const horizon = Math.min(100, finiteNonNegative(years));
  const inflation = Math.min(100, finiteNonNegative(inflationRate)) / 100;
  const assetRows = Array.isArray(assets) ? assets : [];

  const projections = assetRows.map((asset) => {
    const allocationPct = Math.min(100, finiteNonNegative(asset.allocationPct));
    const annualReturn = Number.isFinite(Number(asset.annualReturn)) ? Number(asset.annualReturn) : 0;
    const incomeYield = finiteNonNegative(asset.incomeYield) / 100;
    const amountNow = principal * allocationPct / 100;
    const projectedValue = amountNow * Math.pow(Math.max(0, 1 + annualReturn / 100), horizon);
    const monthlyIncome = projectedValue * incomeYield / 12;

    return { ...asset, allocationPct, amountNow, projectedValue, monthlyIncome };
  });

  const projectedAssets = projections.reduce((sum, asset) => sum + asset.projectedValue, 0);
  const projectedMonthlyIncome = projections.reduce((sum, asset) => sum + asset.monthlyIncome, 0);
  const targetAtHorizon = targetToday * Math.pow(1 + inflation, horizon);
  const incomeGap = projectedMonthlyIncome - targetAtHorizon;
  const requiredCorpus = projectedMonthlyIncome > 0
    ? projectedAssets * targetAtHorizon / projectedMonthlyIncome
    : null;

  return {
    projections,
    projectedAssets,
    projectedMonthlyIncome,
    targetToday,
    targetAtHorizon,
    incomeGap,
    requiredCorpus,
    allocationTotal: projections.reduce((sum, asset) => sum + asset.allocationPct, 0),
  };
}
