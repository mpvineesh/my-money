import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Flag, Plus, X } from 'lucide-react';
import { useApp } from '../context/useApp';
import { FAMILY_GOAL_SCOPE, formatCompactCurrency, formatCurrency, formatDate } from '../utils/constants';
import { getLocalDateValue } from '../utils/dateMath';
import { LOCKED_TYPES, MILESTONE_ANNUAL_RETURN, MILESTONE_ICONS, etaLabel, measureWealth } from '../utils/milestones';
import './Milestones.css';

const basisLabel = (basis) => (basis === 'spendable' ? 'Spendable' : 'Net worth');

function MilestoneSheet({ milestone, defaultMemberId, onClose }) {
  const { addMilestone, updateMilestone, deleteMilestone, investmentMemberOptions, isReadOnly } = useApp();
  const isEdit = Boolean(milestone?.id);
  const [form, setForm] = useState(() => ({
    icon: milestone?.icon || MILESTONE_ICONS[0],
    name: milestone?.name || '',
    triggerAmount: milestone?.triggerAmount ? String(milestone.triggerAmount) : '',
    basis: milestone?.basis || 'networth',
    cost: milestone?.cost ? String(milestone.cost) : '',
    stayAbove: Boolean(milestone?.stayAbove),
    memberId: milestone?.memberId || defaultMemberId || FAMILY_GOAL_SCOPE.id,
    notes: milestone?.notes || '',
  }));
  const [error, setError] = useState('');
  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  const scopes = [FAMILY_GOAL_SCOPE, ...investmentMemberOptions];
  const trigger = Number(form.triggerAmount) || 0;
  const cost = Number(form.cost) || 0;

  function save(event) {
    event.preventDefault();
    if (!form.name.trim()) { setError('Give it a name.'); return; }
    if (!(trigger > 0)) { setError('Enter the amount that unlocks it.'); return; }
    const scope = scopes.find((item) => item.id === form.memberId) || FAMILY_GOAL_SCOPE;
    const data = {
      icon: form.icon,
      name: form.name.trim(),
      triggerAmount: trigger,
      basis: form.basis,
      cost,
      stayAbove: cost > 0 && form.stayAbove,
      memberId: scope.id,
      memberName: scope.name,
      notes: form.notes.trim(),
    };
    // Changing what unlocks it re-arms the unlock check.
    const lineChanged = isEdit && (milestone.triggerAmount !== data.triggerAmount || milestone.basis !== data.basis
      || milestone.memberId !== data.memberId || milestone.stayAbove !== data.stayAbove || (data.stayAbove && milestone.cost !== data.cost));
    try {
      if (isEdit) updateMilestone(milestone.id, lineChanged && !milestone.doneAt ? { ...data, unlockedAt: '', celebratedAt: '' } : data);
      else addMilestone(data);
      onClose();
    } catch (saveError) {
      setError(saveError.message);
    }
  }

  function remove() {
    if (!window.confirm(`Delete the "${milestone.name}" milestone?`)) return;
    deleteMilestone(milestone.id);
    onClose();
  }

  return (
    <div className="ms-sheet-backdrop" role="presentation" onClick={onClose}>
      <form className="ms-sheet" role="dialog" aria-modal="true" aria-label={isEdit ? 'Edit milestone' : 'New milestone'} onClick={(event) => event.stopPropagation()} onSubmit={save}>
        <div className="ms-sheet-head">
          <h2>{isEdit ? 'Edit milestone' : 'New milestone'}</h2>
          <button type="button" className="ms-icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="ms-icons" role="radiogroup" aria-label="Icon">
          {MILESTONE_ICONS.map((icon) => (
            <button key={icon} type="button" role="radio" aria-checked={form.icon === icon} className={`ms-icon-choice ${form.icon === icon ? 'active' : ''}`} onClick={() => setForm((prev) => ({ ...prev, icon }))}>{icon}</button>
          ))}
        </div>

        <label className="ms-field">
          <span>What's the reward?</span>
          <input value={form.name} onChange={set('name')} placeholder="Buy a car" maxLength={60} required />
        </label>

        <label className="ms-field">
          <span>Unlocks when wealth reaches</span>
          <div className="ms-prefix"><span>₹</span><input type="number" inputMode="numeric" min="0" step="1" value={form.triggerAmount} onChange={set('triggerAmount')} placeholder="20000000" required /></div>
          {trigger > 0 ? <small>{formatCompactCurrency(trigger)}</small> : null}
        </label>

        <div className="ms-field">
          <span>Measured on</span>
          <div className="ms-segment">
            <button type="button" className={form.basis === 'networth' ? 'active' : ''} onClick={() => setForm((prev) => ({ ...prev, basis: 'networth' }))}>Net worth</button>
            <button type="button" className={form.basis === 'spendable' ? 'active' : ''} onClick={() => setForm((prev) => ({ ...prev, basis: 'spendable' }))}>Spendable</button>
          </div>
          <small>{form.basis === 'spendable' ? `Leaves out ${LOCKED_TYPES.map((t) => t.toUpperCase()).join(', ')}, money you can't touch yet.` : 'Everything you own minus loans.'}</small>
        </div>

        <label className="ms-field">
          <span>Estimated cost (optional)</span>
          <div className="ms-prefix"><span>₹</span><input type="number" inputMode="numeric" min="0" step="1" value={form.cost} onChange={set('cost')} placeholder="1500000" /></div>
          {cost > 0 ? <small>{formatCompactCurrency(cost)}</small> : null}
        </label>

        <label className={`ms-check ${cost > 0 ? '' : 'disabled'}`}>
          <input type="checkbox" checked={cost > 0 && form.stayAbove} onChange={set('stayAbove')} disabled={!(cost > 0)} />
          <span>
            <strong>Stay above the line after spending</strong>
            <small>{cost > 0 && trigger > 0 ? `Unlocks at ${formatCompactCurrency(trigger + cost)}, so you still have ${formatCompactCurrency(trigger)} after paying.` : 'Add a cost to use this.'}</small>
          </span>
        </label>

        <label className="ms-field">
          <span>Whose wealth</span>
          <select value={form.memberId} onChange={set('memberId')}>
            {scopes.map((scope) => <option key={scope.id} value={scope.id}>{scope.name}</option>)}
          </select>
          {form.memberId !== FAMILY_GOAL_SCOPE.id ? <small>Counts only their own holdings, not household cash or loans.</small> : null}
        </label>

        <label className="ms-field">
          <span>Notes</span>
          <input value={form.notes} onChange={set('notes')} placeholder="Optional" maxLength={300} />
        </label>

        {error ? <p className="ms-error" role="alert">{error}</p> : null}

        <div className="ms-sheet-actions">
          {isEdit ? <button type="button" className="ms-delete-btn" onClick={remove} disabled={isReadOnly}>Delete</button> : <span />}
          <button type="submit" className="btn-primary" disabled={isReadOnly}>{isEdit ? 'Save' : 'Add milestone'}</button>
        </div>
      </form>
    </div>
  );
}

function DoneSheet({ milestone, onClose }) {
  const { updateMilestone } = useApp();
  const navigate = useNavigate();
  const [amount, setAmount] = useState(milestone.cost ? String(milestone.cost) : '');
  const [date, setDate] = useState(getLocalDateValue());
  const [record, setRecord] = useState(true);
  const spent = Number(amount) || 0;

  function save(event) {
    event.preventDefault();
    updateMilestone(milestone.id, { doneAt: date, actualCost: spent, unlockedAt: milestone.unlockedAt || date, celebratedAt: milestone.celebratedAt || date });
    onClose();
    if (record && spent > 0) {
      navigate('/expenses/new', {
        state: {
          prefill: { name: milestone.name, amount: spent, date, category: /trip|travel|holiday|vacation|tour/i.test(milestone.name) ? 'travel' : 'shopping', notes: 'Milestone reward' },
          returnTo: '/goals?tab=milestones',
        },
      });
    }
  }

  return (
    <div className="ms-sheet-backdrop" role="presentation" onClick={onClose}>
      <form className="ms-sheet" role="dialog" aria-modal="true" aria-label="Mark done" onClick={(event) => event.stopPropagation()} onSubmit={save}>
        <div className="ms-sheet-head">
          <h2>{milestone.icon} {milestone.name} done</h2>
          <button type="button" className="ms-icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </div>
        <label className="ms-field">
          <span>What it cost</span>
          <div className="ms-prefix"><span>₹</span><input type="number" inputMode="numeric" min="0" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
        </label>
        <label className="ms-field">
          <span>Date</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </label>
        <label className={`ms-check ${spent > 0 ? '' : 'disabled'}`}>
          <input type="checkbox" checked={record && spent > 0} onChange={(event) => setRecord(event.target.checked)} disabled={!(spent > 0)} />
          <span>
            <strong>Also record it as an expense</strong>
            <small>Opens the expense form filled in, so it shows up in Transactions.</small>
          </span>
        </label>
        <div className="ms-sheet-actions">
          <span />
          <button type="submit" className="btn-primary">Mark done</button>
        </div>
      </form>
    </div>
  );
}

function Rung({ milestone, onOpen, onDone, onUndo, readOnly }) {
  const { status } = milestone;
  return (
    <li className={`ms-rung ${status}`}>
      <span className="ms-rung-dot" aria-hidden="true">{status === 'done' ? <Check size={14} /> : milestone.icon}</span>
      <div className="ms-rung-card">
        <button type="button" className="ms-rung-main" onClick={() => onOpen(milestone)}>
          <span className="ms-rung-top">
            <strong>{status === 'done' ? `${milestone.icon} ` : ''}{milestone.name}</strong>
            <span className="ms-rung-line">{formatCompactCurrency(milestone.line)}</span>
          </span>
          <span className="ms-rung-meta">
            {basisLabel(milestone.basis)}
            {milestone.memberId !== FAMILY_GOAL_SCOPE.id ? ` · ${milestone.memberName}` : ''}
            {milestone.stayAbove ? ` · ${formatCompactCurrency(milestone.triggerAmount)} + ${formatCompactCurrency(milestone.cost)} cost` : (milestone.cost ? ` · costs ~${formatCompactCurrency(milestone.cost)}` : '')}
          </span>
          {status === 'upcoming' ? (
            <>
              <span className="ms-bar"><span style={{ width: `${Math.round(milestone.progress * 100)}%` }} /></span>
              <span className="ms-rung-status">
                <b>{formatCompactCurrency(milestone.remaining)} to go</b> · {etaLabel(milestone)}
              </span>
            </>
          ) : null}
          {status === 'unlocked' ? (
            <span className="ms-rung-status unlocked">
              🎉 Unlocked{milestone.unlockedAt ? ` ${formatDate(milestone.unlockedAt)}` : ''}
              {milestone.dipped ? <em> · {basisLabel(milestone.basis).toLowerCase()} is {formatCompactCurrency(milestone.remaining)} below the line right now</em> : null}
            </span>
          ) : null}
          {status === 'done' ? (
            <span className="ms-rung-status done">
              Done {formatDate(milestone.doneAt)}{milestone.actualCost ? ` · spent ${formatCompactCurrency(milestone.actualCost)}` : ''}
            </span>
          ) : null}
        </button>
        {!readOnly && status === 'unlocked' ? <button type="button" className="ms-rung-action" onClick={() => onDone(milestone)}>Mark done</button> : null}
        {!readOnly && status === 'done' ? <button type="button" className="ms-rung-action subtle" onClick={() => onUndo(milestone)}>Undo</button> : null}
      </div>
    </li>
  );
}

export default function Milestones() {
  const { milestones: allMilestones, investments, cash, loans, isReadOnly, updateMilestone, investmentVisibilityMember } = useApp();
  // Follow the Investment visibility setting: one member shows their own
  // milestones measured on their own holdings.
  const scopeId = investmentVisibilityMember?.id || FAMILY_GOAL_SCOPE.id;
  const isFamily = scopeId === FAMILY_GOAL_SCOPE.id;
  const milestones = isFamily ? allMilestones : allMilestones.filter((item) => item.memberId === scopeId);
  const [editing, setEditing] = useState(null);
  const [finishing, setFinishing] = useState(null);

  const netWorth = useMemo(() => measureWealth({ investments, cash, loans }, { memberId: scopeId }), [cash, investments, loans, scopeId]);
  const spendable = useMemo(() => measureWealth({ investments, cash, loans }, { memberId: scopeId, basis: 'spendable' }), [cash, investments, loans, scopeId]);
  const wealthLabel = isFamily ? 'Net worth today' : `${investmentVisibilityMember.name}'s holdings today`;
  const next = milestones.find((item) => item.status === 'upcoming');
  const firstUpcoming = milestones.findIndex((item) => item.status === 'upcoming');
  const hereIndex = firstUpcoming === -1 ? milestones.length : firstUpcoming;

  function undo(milestone) {
    if (!window.confirm(`Mark "${milestone.name}" as not done? Any expense you recorded for it stays.`)) return;
    updateMilestone(milestone.id, { doneAt: '', actualCost: 0 });
  }

  const here = (
    <li key="here" className="ms-here">
      <span className="ms-here-dot" aria-hidden="true" />
      <div>
        <strong>You are here · {formatCompactCurrency(netWorth)}</strong>
        <span>{wealthLabel}{spendable !== netWorth ? ` · spendable ${formatCompactCurrency(spendable)}` : ''}</span>
      </div>
    </li>
  );

  return (
    <div className="ms-panel">
      <section className="ms-summary">
        <div>
          <p className="ms-summary-label">Next milestone</p>
          {next ? (
            <>
              <h2>{next.icon} {next.name}</h2>
              <p>{formatCompactCurrency(next.remaining)} to go · {etaLabel(next)}</p>
            </>
          ) : (
            <>
              <h2>{milestones.length ? 'All unlocked 🎉' : 'Reward yourself at a number'}</h2>
              <p>{milestones.length ? 'Set the next one higher.' : 'e.g. buy a car when net worth reaches ₹2 Cr.'}</p>
            </>
          )}
        </div>
        {!isReadOnly ? (
          <button type="button" className="goals-add-btn" onClick={() => setEditing({})}>
            <Plus size={18} /><span>Milestone</span>
          </button>
        ) : null}
      </section>

      {milestones.length ? (
        <ol className="ms-ladder">
          {milestones.flatMap((milestone, index) => {
            const rung = <Rung key={milestone.id} milestone={milestone} onOpen={(item) => !isReadOnly && setEditing(item)} onDone={setFinishing} onUndo={undo} readOnly={isReadOnly} />;
            return index === hereIndex ? [here, rung] : [rung];
          }).concat(hereIndex === milestones.length ? [here] : [])}
        </ol>
      ) : (
        <div className="goals-empty">
          <Flag size={44} strokeWidth={1} />
          <h3>{isFamily ? 'Set wealth milestones' : `No milestones for ${investmentVisibilityMember.name} yet`}</h3>
          <p>Pick a reward and the number that unlocks it. You'll see how far away it is and roughly when you'll get there.</p>
          {!isReadOnly ? <button type="button" className="btn-primary" onClick={() => setEditing({})}>Add your first milestone</button> : null}
        </div>
      )}

      {milestones.length ? (
        <p className="ms-footnote">
          Dates assume your recurring investments continue and holdings grow about {Math.round(MILESTONE_ANNUAL_RETURN * 100)}% a year. Once unlocked, a milestone stays unlocked through market dips.
          {' '}{wealthLabel}: {formatCurrency(netWorth)}.
        </p>
      ) : null}

      {editing ? <MilestoneSheet key={editing.id || 'new'} milestone={editing.id ? editing : null} defaultMemberId={scopeId} onClose={() => setEditing(null)} /> : null}
      {finishing ? <DoneSheet key={finishing.id} milestone={finishing} onClose={() => setFinishing(null)} /> : null}
    </div>
  );
}
