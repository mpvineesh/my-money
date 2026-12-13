// Find an existing holding that a new entry would duplicate: same family member
// and the same mutual fund scheme, or (without a scheme) the same type and name.
const normalizeName = (value) => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');

export function findDuplicateHolding(investments, candidate, defaultMemberId = 'me') {
  const memberId = candidate?.memberId || defaultMemberId;
  const schemeCode = String(candidate?.schemeCode || '').trim();
  const name = normalizeName(candidate?.name);
  return (investments || []).find((investment) => {
    if (investment.id && investment.id === candidate?.id) return false;
    // A redeemed holding is closed; buying the scheme again starts a fresh one.
    if (investment.status === 'redeemed') return false;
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

// A fully redeemed (or fully switched-out) holding is kept so its history still
// feeds past net-worth charts and the transaction log, but it is no longer held.
export const isRedeemed = (investment) => investment?.status === 'redeemed';
export const isActiveHolding = (investment) => !isRedeemed(investment);

/**
 * Work out a holding after a redemption (or the "out" leg of a switch).
 * @param {object} holding current investment
 * @param {{amount:number, full:boolean, nav?:number, date:string, kind?:'redeem'|'switch', switchedToName?:string}} redemption
 *   amount: money received (or moved, for a switch); nav: NAV on the redemption date, when the fund is unit-tracked.
 * @returns {{changes:object, costBasis:number, units:number}|{error:string}}
 */
export function applyRedemption(holding, { amount, full, nav, date, kind = 'redeem', switchedToName = '' }) {
  const received = Math.round((Number(amount) || 0) * 100) / 100;
  if (received <= 0) return { error: 'Enter the amount you received.' };
  const heldUnits = Number(holding.units) || 0;
  const invested = Number(holding.investedAmount) || 0;
  const current = Number(holding.currentValue) || 0;
  const unitTracked = heldUnits > 0 && Number(nav) > 0;

  let redeemedUnits = 0;
  let fraction = 1;
  if (!full) {
    if (unitTracked) {
      redeemedUnits = received / Number(nav);
      if (redeemedUnits > heldUnits * 1.0001) return { error: `That is more than the ${heldUnits.toFixed(3)} units you hold. Choose "Entire holding" instead.` };
      fraction = Math.min(1, redeemedUnits / heldUnits);
    } else {
      if (current <= 0) return { error: 'This holding has no current value to redeem from.' };
      if (received > current * 1.0001) return { error: 'That is more than the current value. Choose "Entire holding" instead.' };
      fraction = Math.min(1, received / current);
    }
  } else {
    redeemedUnits = heldUnits;
  }
  // Average-cost basis: the share of the invested amount that leaves with the units.
  const costBasis = Math.round(invested * fraction * 100) / 100;
  const closing = full || fraction >= 0.9999;
  const remainingUnits = closing ? 0 : Math.max(0, heldUnits - redeemedUnits);
  const latestNav = Number(holding.navValue) || Number(nav) || 0;
  const remainingValue = closing
    ? 0
    : (unitTracked && latestNav ? Math.round(remainingUnits * latestNav) : Math.max(0, Math.round(current - received)));

  const record = {
    date,
    kind,
    amount: received,
    costBasis,
    ...(redeemedUnits ? { units: Math.round(redeemedUnits * 1000) / 1000 } : {}),
    ...(nav ? { nav: Number(nav) } : {}),
    ...(switchedToName ? { switchedTo: switchedToName } : {}),
  };

  return {
    costBasis,
    units: redeemedUnits,
    changes: {
      ...(heldUnits > 0 ? { units: remainingUnits } : {}),
      investedAmount: closing ? 0 : Math.max(0, Math.round((invested - costBasis) * 100) / 100),
      currentValue: remainingValue,
      redemptions: [...(Array.isArray(holding.redemptions) ? holding.redemptions : []), record],
      ...(closing ? { status: 'redeemed', redeemedOn: date, sipAmount: 0 } : {}),
      snapshotDate: date,
      historySource: kind === 'switch' ? 'switch_out' : 'redeem',
    },
  };
}
