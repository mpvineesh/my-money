import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Pencil, ReceiptText, Search, X } from 'lucide-react';
import { useApp } from '../context/useApp';
import { formatCurrency, formatCompactCurrency, formatDate, getTypeInfo } from '../utils/constants';
import { SOURCE_LABELS, buildExpenseActivity, buildInvestmentActivity, sortActivity } from '../utils/activity';
import './Transactions.css';

const KIND_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'investment', label: 'Investments' },
  { value: 'expense', label: 'Expenses' },
];

const SOURCE_FILTERS = [
  { value: 'all', label: 'Anyone' },
  { value: 'system', label: 'Auto & recurring' },
  { value: 'user', label: 'Added by you' },
];

const isSystemSource = (source) => source === 'auto' || source === 'recurring';

function monthLabel(periodKey) {
  const [year, month] = periodKey.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function EditSheet({ row, onClose }) {
  const { editInvestmentEntry, isReadOnly } = useApp();
  const [date, setDate] = useState(row.date);
  const [amount, setAmount] = useState(String(row.amount));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function apply(nextAmount) {
    setBusy(true);
    setError('');
    const result = await editInvestmentEntry(row.investmentId, { date: row.date, amount: row.amount, opening: row.opening }, { date, amount: nextAmount });
    setBusy(false);
    if (result?.ok) onClose(nextAmount > 0 ? 'Entry updated.' : 'Entry deleted.');
    else setError(result?.error || 'Could not save this change.');
  }

  function save(event) {
    event.preventDefault();
    const value = Number(amount);
    if (!(value > 0)) { setError('Enter an amount greater than 0, or use Delete.'); return; }
    if (value === row.amount && date === row.date) { onClose(''); return; }
    apply(value);
  }

  function remove() {
    if (!window.confirm(`Delete ${formatCurrency(row.amount)} on ${formatDate(row.date)} from ${row.name}? The holding's invested amount and value go down by this amount.`)) return;
    apply(0);
  }

  return (
    <div className="txns-sheet-backdrop" role="presentation" onClick={() => !busy && onClose('')}>
      <form className="txns-sheet" role="dialog" aria-modal="true" aria-label={`Edit ${row.name}`} onClick={(event) => event.stopPropagation()} onSubmit={save}>
        <div className="txns-sheet-head">
          <div>
            <p className="txns-sheet-label">Edit investment entry</p>
            <h2>{row.name}</h2>
            <p className="txns-sheet-sub">{getTypeInfo(row.type).label} · {row.memberName} · {SOURCE_LABELS[row.source] || 'Manual'}</p>
          </div>
          <button type="button" className="txns-icon-btn" aria-label="Close" onClick={() => onClose('')} disabled={busy}><X size={18} /></button>
        </div>

        <label className="txns-field">
          <span>Date</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </label>
        <label className="txns-field">
          <span>Amount added</span>
          <div className="txns-input-prefix">
            <span>₹</span>
            <input type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required />
          </div>
        </label>

        <p className="txns-sheet-note">
          {row.unitsTracked && !row.opening
            ? 'Units are re-priced at the NAV of each date, and the holding\'s invested amount and value are adjusted.'
            : 'The holding\'s invested amount and value are adjusted by the difference.'}
          {row.amount < 0 ? ' This entry is a withdrawal; edit the holding to change it.' : ''}
        </p>
        {error ? <p className="txns-sheet-error" role="alert">{error}</p> : null}

        <div className="txns-sheet-actions">
          <button type="button" className="txns-delete-btn" onClick={remove} disabled={busy || isReadOnly || row.amount < 0}>Delete</button>
          <button type="submit" className="btn-primary" disabled={busy || isReadOnly || row.amount < 0}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>
  );
}

export default function Transactions() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { visibleInvestments, expenses, recurringEntries, investmentVisibilityMember } = useApp();
  const focusedId = searchParams.get('investment') || '';
  const focusedInvestment = focusedId ? visibleInvestments.find((investment) => investment.id === focusedId) : null;

  const [kind, setKind] = useState(focusedId ? 'investment' : (searchParams.get('kind') || 'all'));
  const [sourceFilter, setSourceFilter] = useState('all');
  const [month, setMonth] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState('');

  const allRows = useMemo(() => sortActivity([
    ...buildInvestmentActivity(visibleInvestments, recurringEntries),
    ...buildExpenseActivity(expenses),
  ]), [expenses, recurringEntries, visibleInvestments]);

  const months = useMemo(() => [...new Set(allRows.map((row) => row.date.slice(0, 7)))].sort().reverse(), [allRows]);

  const rows = useMemo(() => {
    const text = query.trim().toLowerCase();
    return allRows.filter((row) => {
      if (focusedId && row.investmentId !== focusedId) return false;
      if (kind !== 'all' && row.kind !== kind) return false;
      if (sourceFilter === 'system' && !isSystemSource(row.source)) return false;
      if (sourceFilter === 'user' && isSystemSource(row.source)) return false;
      if (month !== 'all' && !row.date.startsWith(month)) return false;
      if (text && !`${row.name} ${row.memberName} ${row.type}`.toLowerCase().includes(text)) return false;
      return true;
    });
  }, [allRows, focusedId, kind, month, query, sourceFilter]);

  const grouped = useMemo(() => {
    const map = new Map();
    rows.forEach((row) => {
      const key = row.date.slice(0, 7);
      if (!map.has(key)) map.set(key, { key, rows: [], invested: 0, spent: 0 });
      const group = map.get(key);
      group.rows.push(row);
      if (row.kind === 'investment') group.invested += row.amount;
      else group.spent += -row.amount;
    });
    return [...map.values()];
  }, [rows]);

  function openRow(row) {
    if (row.kind === 'expense') navigate(`/expenses/edit/${row.expenseId}`, { state: { returnTo: '/transactions' } });
    else setEditing(row);
  }

  function closeSheet(result) {
    setEditing(null);
    if (result) {
      setMessage(result);
      setTimeout(() => setMessage(''), 3000);
    }
  }

  function clearFocus() {
    searchParams.delete('investment');
    setSearchParams(searchParams, { replace: true });
  }

  const scopeLabel = investmentVisibilityMember ? investmentVisibilityMember.name : 'Whole family';

  return (
    <div className="txns-page">
      <header className="txns-header">
        <button type="button" className="txns-icon-btn" onClick={() => navigate(-1)} aria-label="Back"><ArrowLeft size={20} /></button>
        <div>
          <h1>Transactions</h1>
          <p>Every investment and expense entry · {scopeLabel}. Tap one to correct it.</p>
        </div>
      </header>

      <div className="txns-search">
        <Search size={16} />
        <input type="search" placeholder="Search by name or member" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Month">
          <option value="all">All months</option>
          {months.map((key) => <option key={key} value={key}>{monthLabel(key)}</option>)}
        </select>
      </div>

      <div className="txns-chips">
        {KIND_FILTERS.map((filter) => (
          <button key={filter.value} type="button" className={`txns-chip ${kind === filter.value ? 'active' : ''}`} onClick={() => setKind(filter.value)}>{filter.label}</button>
        ))}
        <span className="txns-chip-sep" />
        {SOURCE_FILTERS.map((filter) => (
          <button key={filter.value} type="button" className={`txns-chip ${sourceFilter === filter.value ? 'active' : ''}`} onClick={() => setSourceFilter(filter.value)}>{filter.label}</button>
        ))}
      </div>

      {focusedInvestment ? (
        <div className="txns-focus">
          <span>Showing <strong>{focusedInvestment.name}</strong></span>
          <button type="button" onClick={clearFocus}>Show all <X size={14} /></button>
        </div>
      ) : null}

      {message ? <p className="txns-message" role="status">{message}</p> : null}

      {grouped.length ? grouped.map((group) => (
        <section key={group.key} className="txns-month">
          <div className="txns-month-head">
            <h2>{monthLabel(group.key)}</h2>
            <span>
              {group.invested ? `Invested ${formatCompactCurrency(group.invested)}` : ''}
              {group.invested && group.spent ? ' · ' : ''}
              {group.spent ? `Spent ${formatCompactCurrency(group.spent)}` : ''}
            </span>
          </div>
          <div className="txns-list">
            {group.rows.map((row) => (
              <button key={row.key} type="button" className="txns-row" onClick={() => openRow(row)}>
                <div className="txns-row-main">
                  <div className="txns-row-title">
                    <strong>{row.name}</strong>
                    <span className={`txns-source ${isSystemSource(row.source) ? 'system' : ''}`}>{row.opening ? 'Opening' : (SOURCE_LABELS[row.source] || 'Manual')}</span>
                  </div>
                  <span className="txns-row-meta">
                    {formatDate(row.date)} · {row.kind === 'investment' ? getTypeInfo(row.type).label : row.type}{row.memberName ? ` · ${row.memberName}` : ''}
                  </span>
                </div>
                <span className={`txns-amount ${row.amount < 0 ? 'out' : 'in'}`}>
                  {row.amount > 0 ? '+' : '−'}{formatCurrency(Math.abs(row.amount))}
                </span>
                <Pencil size={14} className="txns-edit-icon" />
              </button>
            ))}
          </div>
        </section>
      )) : (
        <div className="txns-empty">
          <ReceiptText size={32} />
          <p>No transactions match these filters.</p>
        </div>
      )}

      {editing ? <EditSheet key={editing.key} row={editing} onClose={closeSheet} /> : null}
    </div>
  );
}
