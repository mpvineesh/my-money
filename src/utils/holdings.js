// Find an existing holding that a new entry would duplicate: same family member
// and the same mutual fund scheme, or (without a scheme) the same type and name.
const normalizeName = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');

export function findDuplicateHolding(investments, candidate, defaultMemberId = 'me') {
  const memberId = candidate?.memberId || defaultMemberId;
  const schemeCode = String(candidate?.schemeCode || '').trim();
  const name = normalizeName(candidate?.name);
  return (investments || []).find((investment) => {
    if (investment.id && investment.id === candidate?.id) return false;
    if ((investment.memberId || defaultMemberId) !== memberId) return false;
    if (schemeCode) return String(investment.schemeCode || '').trim() === schemeCode;
    return Boolean(name) && investment.type === candidate?.type && normalizeName(investment.name) === name;
  }) || null;
}

// Fold a new purchase into an existing holding: units and cost basis add up, and the
// value is re-priced at the latest NAV when one is known.
export function mergeIntoHolding(existing, addition) {
  const units = (Number(existing.units) || 0) + (Number(addition.units) || 0);
  const investedAmount = (Number(existing.investedAmount) || 0) + (Number(addition.investedAmount) || 0);
  const nav = Number(addition.navValue) || Number(existing.navValue) || 0;
  const currentValue = nav && units
    ? Math.round(units * nav)
    : (Number(existing.currentValue) || 0) + (Number(addition.currentValue) || 0);
  return {
    units: units || existing.units,
    investedAmount,
    currentValue,
    ...(nav ? { navValue: nav, navDate: addition.navDate || existing.navDate } : {}),
  };
}
