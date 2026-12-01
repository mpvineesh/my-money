// Calendar arithmetic on YYYY-MM-DD strings, done on date parts only so the
// result never depends on the browser's timezone (formatting a local-midnight
// Date with toISOString() returns the previous day east of UTC, e.g. in IST).
export function addMonthsToDateValue(dateValue, monthsToAdd) {
  const [year, month, day] = String(dateValue || '').split('-').map(Number);
  if (!year || !month || !day) return '';

  const targetMonthIndex = year * 12 + (month - 1) + monthsToAdd;
  const targetYear = Math.floor(targetMonthIndex / 12);
  const targetMonth = (targetMonthIndex % 12) + 1;
  // Clamp to the target month's last day (31 Jan + 1 month = 28/29 Feb, not 3 Mar).
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const targetDay = Math.min(day, lastDay);

  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

// Today's date (YYYY-MM-DD) in the user's own timezone. `new Date().toISOString()`
// is UTC, which in IST reads as yesterday until 05:30.
export function getLocalDateValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
