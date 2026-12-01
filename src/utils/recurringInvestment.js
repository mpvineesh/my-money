// Which date a recurring occurrence is recorded against (all YYYY-MM-DD).
// Investments: recorded early -> the scheduled date (it belongs to that month);
// recorded late -> the day it was actually recorded.
// Expenses: always the earlier of the two (paid early counts today, a missed one
// keeps its scheduled date).
// Units are always bought at the NAV of the day the money actually goes in: today.
// Auto-recorded occurrences (bank auto-debits) went in on the scheduled date, so
// they always use it, even when the app is opened a few days later.
export function resolveRecurringRecordDates(kind, scheduledDate, today, { auto = false } = {}) {
  const isEarly = scheduledDate > today;
  if (auto && !isEarly) return { recordDate: scheduledDate, paidEarlyDate: '', navLookupDate: scheduledDate };
  let recordDate;
  if (kind === 'investment') recordDate = isEarly ? scheduledDate : today;
  else recordDate = isEarly ? today : scheduledDate;
  return {
    recordDate,
    paidEarlyDate: isEarly ? today : '',
    navLookupDate: kind === 'investment' ? today : (isEarly ? today : scheduledDate),
  };
}

// Prepare the contribution independently of persistence. Never silently record a
// unit-tracked SIP without a usable NAV: that would leave cost and units inconsistent.
export function recurringInvestmentChanges(previous, amount, date, navInfo) {
  const contribution = Number(amount);
  if (!(contribution > 0) || !Number.isFinite(contribution)) throw new Error('Enter a positive contribution amount.');
  const changes = {
    id: previous.id,
    investedAmount: (Number(previous.investedAmount) || 0) + contribution,
    snapshotDate: date,
  };
  if (previous.schemeCode) {
    if (!(navInfo?.nav > 0) || !Number.isFinite(Number(navInfo.nav))) throw new Error('NAV is unavailable. Please retry this SIP later.');
    changes.units = (Number(previous.units) || 0) + contribution / Number(navInfo.nav);
    // Value all units at the newest known NAV, even when recording an older SIP.
    // Older records stored the provider's dd-mm-yyyy date; compare as YYYY-MM-DD.
    const previousNavDate = /^\d{2}-\d{2}-\d{4}$/.test(String(previous.navDate || ''))
      ? String(previous.navDate).split('-').reverse().join('-')
      : String(previous.navDate || '');
    const useLatest = previousNavDate && previousNavDate > navInfo.date && Number(previous.navValue) > 0;
    changes.navValue = useLatest ? Number(previous.navValue) : Number(navInfo.nav);
    changes.navDate = useLatest ? previousNavDate : navInfo.date;
    changes.currentValue = Math.round(changes.units * changes.navValue);
  } else {
    changes.currentValue = (Number(previous.currentValue) || 0) + contribution;
  }
  return changes;
}
