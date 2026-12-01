import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, Eye, Layers, Pencil, Plus, Repeat, Save, SkipForward, Trash2, User, Users } from 'lucide-react';
import { useApp } from '../context/useApp';
import {
  formatCurrency,
  formatDate,
  getExpenseCategoryInfo,
  getExpenseSubcategoryInfo,
  getTypeInfo,
  formatCompactCurrency,
} from '../utils/constants';
import './Recurring.css';

function getTodayDateValue() {
  const now = new Date();
  const timezoneAdjusted = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return timezoneAdjusted.toISOString().slice(0, 10);
}

// How far ahead "record upcoming investments" reaches, for month-end early payments.
const EARLY_WINDOW_DAYS = 7;

function addDays(dateValue, days) {
  const date = new Date(`${dateValue}T00:00:00`);
  date.setDate(date.getDate() + days);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// An occurrence recorded before its scheduled day. Investments still count on the
// scheduled day; expenses count on the day they were paid.
function isEarly(entry) {
  return entry.nextDueDate > getTodayDateValue();
}

function getMonthlyEquivalent(entry) {
  if (entry.frequency === 'quarterly') return entry.amount / 3;
  if (entry.frequency === 'yearly') return entry.amount / 12;
  return entry.amount;
}

function formatFrequencyLabel(frequency) {
  if (frequency === 'quarterly') return 'Quarterly';
  if (frequency === 'yearly') return 'Yearly';
  return 'Monthly';
}

function getFrequencyMonths(frequency) {
  if (frequency === 'quarterly') return 3;
  if (frequency === 'yearly') return 12;
  return 1;
}

// True when the most recent "Record" covered the cycle that leads up to nextDueDate.
// Recording sets nextDueDate = lastRecordedDate + one cycle, so the two sit one cycle
// apart; a Skip pushes nextDueDate a further cycle out, which no longer counts.
function isRecordedForCurrentCycle(entry) {
  if (!entry.lastRecordedDate || !entry.nextDueDate) return false;
  const [lastYear, lastMonth] = entry.lastRecordedDate.split('-').map(Number);
  const [nextYear, nextMonth] = entry.nextDueDate.split('-').map(Number);
  const monthsApart = (nextYear - lastYear) * 12 + (nextMonth - lastMonth);
  // An expense paid early is recorded on the earlier day, which can sit one month further back.
  const slack = entry.paidEarlyDate && entry.paidEarlyDate === entry.lastRecordedDate ? 1 : 0;
  return monthsApart >= 0 && monthsApart <= getFrequencyMonths(entry.frequency) + slack;
}

function getDueStatus(entry) {
  const today = new Date(`${getTodayDateValue()}T00:00:00`);
  const dueDate = new Date(`${entry.nextDueDate}T00:00:00`);
  const diffDays = Math.round((dueDate.getTime() - today.getTime()) / 86400000);

  if (diffDays < 0) return { label: 'Overdue', tone: 'danger' };
  if (diffDays <= 7) return { label: 'Due Soon', tone: 'warning' };
  if (isRecordedForCurrentCycle(entry)) return { label: 'Recorded', tone: 'success' };
  return { label: 'Upcoming', tone: 'neutral' };
}

export default function Recurring() {
  const navigate = useNavigate();
  const [recording, setRecording] = useState(false);
  const [expandedFunds, setExpandedFunds] = useState(() => new Set());
  const [recordMessage, setRecordMessage] = useState('');
  const {
    recurringEntries,
    expenseCategories,
    expenseSubcategories,
    investments,
    deleteRecurringEntry,
    recordRecurringEntryNow,
    skipRecurringEntryNow,
    updateRecurringEntry,
  } = useApp();
  const sipEntries = useMemo(() => recurringEntries.filter((entry) => entry.kind === 'investment'), [recurringEntries]);
  const manualSipCount = sipEntries.filter((entry) => !entry.autoCreate).length;

  function setAutoRecordForAllSips(enabled) {
    const message = enabled
      ? `Auto-record all ${sipEntries.length} SIPs? Each one is recorded on its due date (when your bank debits it) as soon as you open the app.`
      : 'Turn off auto-record for all SIPs? You will need to record each one yourself.';
    if (!window.confirm(message)) return;
    sipEntries.forEach((entry) => {
      if (Boolean(entry.autoCreate) !== enabled) updateRecurringEntry(entry.id, { autoCreate: enabled });
    });
    setRecordMessage(enabled ? 'Auto-record is on for all SIPs.' : 'Auto-record is off for all SIPs.');
  }

  const summary = useMemo(() => {
    const overdueCount = recurringEntries.filter((entry) => getDueStatus(entry).tone === 'danger').length;
    const dueSoonCount = recurringEntries.filter((entry) => entry.nextDueDate <= getTodayDateValue()).length;
    const estimatedMonthly = recurringEntries.reduce((sum, entry) => sum + getMonthlyEquivalent(entry), 0);

    return {
      overdueCount,
      dueSoonCount,
      estimatedMonthly,
    };
  }, [recurringEntries]);
  const dueEntries = useMemo(
    () => recurringEntries.filter((entry) => entry.nextDueDate <= getTodayDateValue()),
    [recurringEntries],
  );
  // Investments scheduled in the next few days, for paying them ahead (e.g. at month end).
  const upcomingInvestments = useMemo(() => {
    const today = getTodayDateValue();
    const limit = addDays(today, EARLY_WINDOW_DAYS);
    return recurringEntries.filter((entry) => entry.kind === 'investment' && entry.nextDueDate > today && entry.nextDueDate <= limit);
  }, [recurringEntries]);

  // Group entries like the investments screen: investment SIPs are grouped by
  // family member (derived from their linked investment); everything else falls
  // into a "Household" group. Members first (by monthly impact), Household last.
  const groups = useMemo(() => {
    const map = new Map();
    recurringEntries.forEach((entry) => {
      const isSip = entry.kind === 'investment' && entry.memberName;
      const key = isSip ? entry.memberName : 'Household';
      if (!map.has(key)) map.set(key, { key, name: key, entries: [], monthly: 0, isHousehold: !isSip });
      const group = map.get(key);
      group.entries.push(entry);
      group.monthly += getMonthlyEquivalent(entry);
    });
    return [...map.values()].sort((left, right) => {
      if (left.isHousehold !== right.isHousehold) return left.isHousehold ? 1 : -1;
      return right.monthly - left.monthly;
    });
  }, [recurringEntries]);

  function isFundSip(entry) {
    if (entry.kind !== 'investment') return false;
    const linked = entry.linkedInvestmentId ? investments.find((inv) => inv.id === entry.linkedInvestmentId) : null;
    return (linked?.type || entry.investmentType) === 'mutual_funds';
  }

  function toggleFunds(groupKey) {
    setExpandedFunds((current) => {
      const next = new Set(current);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  }

  // Record every mutual fund SIP in a group in one go. Each one is dated by the usual
  // rule: early -> its scheduled date, late -> today.
  async function handleRecordFunds(group, funds) {
    if (recording || !funds.length) return;
    const total = funds.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
    const dates = [...new Set(funds.map((entry) => entry.nextDueDate))].sort();
    const when = dates.length === 1 ? formatDate(dates[0]) : `${formatDate(dates[0])} – ${formatDate(dates[dates.length - 1])}`;
    const anyEarly = funds.some(isEarly);
    if (!window.confirm(`Record ${funds.length} mutual fund SIP${funds.length === 1 ? '' : 's'} for ${group.name} totalling ${formatCurrency(total)} (due ${when})?${anyEarly ? ' SIPs recorded early count on their scheduled date.' : ''}`)) return;
    setRecording(true);
    setRecordMessage('');
    const results = await Promise.allSettled(funds.map((entry) => recordRecurringEntryNow(entry.id, entry.nextDueDate)));
    const failures = results.filter((result) => result.status === 'rejected').length;
    setRecordMessage(failures
      ? `${funds.length - failures} of ${funds.length} SIPs recorded. ${failures} could not be recorded (usually NAV unavailable) — retry them below.`
      : `Recorded ${funds.length} mutual fund SIP${funds.length === 1 ? '' : 's'} for ${group.name}.`);
    setRecording(false);
  }

  function renderFundGroup(group, funds) {
    if (!funds.length) return null;
    const expanded = expandedFunds.has(group.key);
    const monthly = funds.reduce((sum, entry) => sum + getMonthlyEquivalent(entry), 0);
    const nextDue = funds.map((entry) => entry.nextDueDate).sort()[0];
    const dueCount = funds.filter((entry) => entry.nextDueDate <= getTodayDateValue()).length;
    const autoCount = funds.filter((entry) => entry.autoCreate).length;
    return (
      <article className="recurring-card recurring-fund-card">
        <div className="recurring-card-top">
          <div className="recurring-fund-title">
            <span className="recurring-fund-icon"><Layers size={18} /></span>
            <div>
              <div className="recurring-card-title-row">
                <strong>Mutual Funds</strong>
                <span className="recurring-group-count">{funds.length} SIP{funds.length === 1 ? '' : 's'}</span>
                {dueCount ? <span className="recurring-status recurring-status-danger">{dueCount} due</span> : null}
                {autoCount === funds.length ? <span className="recurring-auto-badge">Auto</span> : null}
              </div>
              <p>Next due {formatDate(nextDue)} · {formatCurrency(monthly)}/mo</p>
            </div>
          </div>
          <div className="recurring-card-amount">{formatCurrency(funds.reduce((sum, entry) => sum + Number(entry.amount || 0), 0))}</div>
        </div>
        <div className="recurring-card-actions">
          <button type="button" className="recurring-primary-btn" disabled={recording} onClick={() => handleRecordFunds(group, funds)}>
            <Save size={16} />
            <span>Record all {funds.length}</span>
          </button>
          <button type="button" className="recurring-review-btn" aria-expanded={expanded} onClick={() => toggleFunds(group.key)}>
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            <span>{expanded ? 'Hide funds' : 'Show funds'}</span>
          </button>
        </div>
        {expanded ? <div className="recurring-fund-list">{funds.map(renderEntryCard)}</div> : null}
      </article>
    );
  }

  function handleEdit(entry) {
    navigate(`/recurring/edit/${entry.id}`);
  }

  function handleDelete(id) {
    if (!window.confirm('Delete this recurring entry?')) return;
    deleteRecurringEntry(id);
  }

  async function handleRecord(entry) {
    if (recording) return;
    const early = isEarly(entry);
    if (early) {
      const message = entry.kind === 'investment'
        ? `Record "${entry.title}" now? It is scheduled for ${formatDate(entry.nextDueDate)} and will count on that date, not today.`
        : `Record "${entry.title}" now? It is scheduled for ${formatDate(entry.nextDueDate)}; the expense will be dated today.`;
      if (!window.confirm(message)) return;
    }
    setRecording(true);
    setRecordMessage('');
    try {
      await recordRecurringEntryNow(entry.id, entry.nextDueDate);
      setRecordMessage(early && entry.kind === 'investment'
        ? `Recorded early. It counts for ${formatDate(entry.nextDueDate)}.`
        : 'Entry recorded.');
    } catch (error) {
      setRecordMessage(error.message || 'Could not record this entry. Please retry.');
    } finally { setRecording(false); }
  }

  function handleSkip(entry) {
    if (!window.confirm(`Skip this ${formatDate(entry.nextDueDate)} occurrence of "${entry.title}"? It won't be recorded and the next due date moves forward.`)) return;
    skipRecurringEntryNow(entry.id);
  }

  function handleReview(entry) {
    if (entry.kind === 'investment') {
      navigate('/investments/new', {
        state: {
          returnTo: '/recurring',
          sourceRecurringId: entry.id,
          prefill: {
            name: entry.title,
            type: entry.investmentType,
            investedAmount: entry.amount,
            currentValue: entry.amount,
            snapshotDate: entry.nextDueDate,
            notes: entry.notes,
          },
        },
      });
      return;
    }

    navigate('/expenses/new', {
      state: {
        returnTo: '/recurring',
        sourceRecurringId: entry.id,
        prefill: {
          name: entry.title,
          amount: entry.amount,
          dateTime: `${entry.nextDueDate}T09:00`,
          category: entry.categoryValue,
          categoryLabel: entry.categoryLabel,
          subcategory: entry.subcategoryValue,
          subcategoryLabel: entry.subcategoryLabel,
          notes: entry.notes,
        },
      },
    });
  }

  async function handleRecordAllDue() {
    if (recording) return;
    const due = dueEntries.filter((entry) => entry.nextDueDate <= getTodayDateValue());
    if (!window.confirm(`Record ${due.length} due payments totalling ${formatCurrency(due.reduce((sum, entry) => sum + Number(entry.amount || 0), 0))}?`)) return;
    setRecording(true);
    const results = await Promise.allSettled(due.map((entry) => recordRecurringEntryNow(entry.id, entry.nextDueDate)));
    const failures = results.filter((result) => result.status === 'rejected').length;
    setRecordMessage(failures ? `${failures} entries could not be recorded. Review the remaining due entries and retry.` : 'All due entries recorded.');
    setRecording(false);
  }

  async function handleRecordUpcomingInvestments() {
    if (recording) return;
    const upcoming = upcomingInvestments;
    const total = formatCurrency(upcoming.reduce((sum, entry) => sum + Number(entry.amount || 0), 0));
    if (!window.confirm(`Record ${upcoming.length} upcoming investment${upcoming.length === 1 ? '' : 's'} totalling ${total} now? Each one counts on its scheduled date, not today.`)) return;
    setRecording(true);
    const results = await Promise.allSettled(upcoming.map((entry) => recordRecurringEntryNow(entry.id, entry.nextDueDate)));
    const failures = results.filter((result) => result.status === 'rejected').length;
    setRecordMessage(failures
      ? `${failures} investments could not be recorded. Review them and retry.`
      : 'Upcoming investments recorded early. Each counts on its scheduled date.');
    setRecording(false);
  }

  function renderEntryCard(entry) {
    const status = getDueStatus(entry);
    const category = entry.kind === 'expense'
      ? getExpenseCategoryInfo(entry.categoryValue, expenseCategories, entry.categoryLabel)
      : null;
    const subcategory = entry.kind === 'expense' && entry.subcategoryValue
      ? getExpenseSubcategoryInfo(
          entry.categoryValue,
          entry.subcategoryValue,
          expenseSubcategories,
          entry.subcategoryLabel,
        )
      : null;
    const linkedInvestment = entry.kind === 'investment' && entry.linkedInvestmentId
      ? investments.find((inv) => inv.id === entry.linkedInvestmentId)
      : null;
    const scopeLabel = entry.kind === 'investment'
      ? (linkedInvestment ? `→ ${linkedInvestment.name}` : getTypeInfo(entry.investmentType).label)
      : [category?.label, subcategory?.label].filter(Boolean).join(' / ') || 'Expense';

    return (
      <article key={entry.id} className="recurring-card">
        <div className="recurring-card-top">
          <div>
            <div className="recurring-card-title-row">
              <strong>{entry.title}</strong>
              <span className={`recurring-status recurring-status-${status.tone}`}>{status.label}</span>
              {entry.autoCreate ? <span className="recurring-auto-badge" title="Recorded automatically on its due date">Auto</span> : null}
            </div>
            <p>{entry.kind === 'investment' ? 'Investment' : 'Expense'} · {formatFrequencyLabel(entry.frequency)} · {scopeLabel}</p>
          </div>
          <div className="recurring-card-amount">{formatCurrency(entry.amount)}</div>
        </div>

        <div className="recurring-card-meta">
          {status.tone === 'success' ? (
            <span className="recurring-recorded-note">
              {entry.kind === 'investment' && entry.paidEarlyDate && entry.paidEarlyDate < entry.lastRecordedDate
                ? `Paid early on ${formatDate(entry.paidEarlyDate)} · counts for ${formatDate(entry.lastRecordedDate)}`
                : `Recorded on ${formatDate(entry.lastRecordedDate)}`}
            </span>
          ) : null}
          <span>Next due: {formatDate(entry.nextDueDate)}</span>
          <span>Monthly impact: {formatCurrency(getMonthlyEquivalent(entry))}</span>
        </div>

        <div className="recurring-card-actions">
          {linkedInvestment ? null : (
            <button type="button" className="recurring-review-btn" onClick={() => handleReview(entry)}>
              <Eye size={16} />
              <span>Review</span>
            </button>
          )}
          <button type="button" className="recurring-primary-btn" disabled={recording} onClick={() => handleRecord(entry)}>
            <Save size={16} />
            <span>{entry.kind === 'investment' && isEarly(entry) ? `Record for ${formatDate(entry.nextDueDate)}` : 'Record'}</span>
          </button>
          <button type="button" className="recurring-skip-btn" onClick={() => handleSkip(entry)}>
            <SkipForward size={16} />
            <span>Skip</span>
          </button>
          <button type="button" className="recurring-icon-btn" onClick={() => handleEdit(entry)}>
            <Pencil size={16} />
          </button>
          <button type="button" className="recurring-icon-btn danger" onClick={() => handleDelete(entry.id)}>
            <Trash2 size={16} />
          </button>
        </div>
      </article>
    );
  }

  return (
    <div className="recurring-page">
      <header className="recurring-header">
        <div>
          <p className="recurring-label">Planner</p>
          <h1 className="recurring-title">Recurring Entries</h1>
        </div>
        <button type="button" className="recurring-add-btn" onClick={() => navigate('/recurring/new')}>
          <Plus size={18} />
          <span>New Recurring</span>
        </button>
      </header>

      <section className="recurring-summary-grid">
        <article className="recurring-stat recurring-stat-highlight">
          <span className="recurring-stat-label">Active templates</span>
          <strong>{recurringEntries.length}</strong>
          <span>{recurringEntries.length ? 'Recurring planners currently active' : 'No recurring entries yet'}</span>
        </article>
        <article className="recurring-stat">
          <span className="recurring-stat-label">Need attention</span>
          <strong>{summary.dueSoonCount}</strong>
          <span>{summary.overdueCount ? `${summary.overdueCount} overdue right now` : 'Nothing overdue right now'}</span>
        </article>
        <article className="recurring-stat">
          <span className="recurring-stat-label">Monthly impact</span>
          <strong>{formatCompactCurrency(summary.estimatedMonthly)}</strong>
          <span>Estimated monthly equivalent across all templates</span>
        </article>
      </section>

      {recordMessage && <p className="form-feedback" role="status">{recordMessage}</p>}
      {recording && <p role="status">Recording payments…</p>}
      {dueEntries.length ? (
        <section className="recurring-due-panel">
          <div>
            <p className="recurring-list-label">Due Queue</p>
            <h2>{dueEntries.length} recurring entr{dueEntries.length === 1 ? 'y' : 'ies'} need recording</h2>
          </div>
          <button type="button" className="btn-primary" disabled={recording} onClick={handleRecordAllDue}>
            Record all due
          </button>
        </section>
      ) : null}
      {upcomingInvestments.length ? (
        <section className="recurring-due-panel">
          <div>
            <p className="recurring-list-label">Pay Early</p>
            <h2>{upcomingInvestments.length} investment{upcomingInvestments.length === 1 ? '' : 's'} scheduled in the next {EARLY_WINDOW_DAYS} days</h2>
            <p className="recurring-early-note">Already invested? Record them now and each still counts on its scheduled date.</p>
          </div>
          <button type="button" className="btn-primary" disabled={recording} onClick={handleRecordUpcomingInvestments}>
            Record upcoming investments
          </button>
        </section>
      ) : null}

      {sipEntries.length ? (
        <section className="recurring-due-panel recurring-auto-panel">
          <div>
            <p className="recurring-list-label">Auto-record</p>
            <h2>{manualSipCount ? `${manualSipCount} of ${sipEntries.length} SIPs are recorded by hand` : `All ${sipEntries.length} SIPs record automatically`}</h2>
            <p className="recurring-early-note">
              {manualSipCount
                ? 'SIPs are bank auto-debits. Turn on auto-record and each one is added on its due date when you open the app.'
                : 'Each SIP is added on its due date when you open the app. You can still record or skip one by hand.'}
            </p>
          </div>
          <button type="button" className={manualSipCount ? 'btn-primary' : 'recurring-skip-btn'} onClick={() => setAutoRecordForAllSips(Boolean(manualSipCount))}>
            {manualSipCount ? 'Auto-record all SIPs' : 'Turn off'}
          </button>
        </section>
      ) : null}

      <section className="recurring-list-panel">
        <div className="recurring-list-head">
          <div>
            <p className="recurring-list-label">Upcoming</p>
            <h2>Planned entries</h2>
          </div>
        </div>

        {recurringEntries.length ? (
          <div className="recurring-groups">
            {groups.map((group) => (
              <section key={group.key} className="recurring-group">
                <div className="recurring-group-head">
                  <div className="recurring-group-heading">
                    {group.isHousehold ? <Users size={15} /> : <User size={15} />}
                    <h3>{group.name}</h3>
                    <span className="recurring-group-count">{group.entries.length}</span>
                  </div>
                  <span className="recurring-group-total">{formatCurrency(group.monthly)}/mo</span>
                </div>
                <div className="recurring-list">
                  {renderFundGroup(group, group.entries.filter(isFundSip))}
                  {group.entries.filter((entry) => !isFundSip(entry)).map(renderEntryCard)}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="recurring-empty">
            <Repeat size={32} />
            <h3>No recurring entries yet</h3>
            <p>Create your first recurring template to speed up monthly tracking and keep due items visible.</p>
            <button type="button" className="btn-primary" onClick={() => navigate('/recurring/new')}>
              Add recurring entry
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
