import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, RefreshCw, Pencil, Trash2, Save, X, TrendingUp, TrendingDown, CirclePlus, ArrowRightLeft, ChevronDown } from 'lucide-react';
import { useApp } from '../context/useApp';
import { formatCurrency, formatCompactCurrency, calculateReturns, DEFAULT_FAMILY_MEMBER } from '../utils/constants';
import { searchSchemes, fetchLatestNav } from '../utils/navService';
import './MutualFunds.css';
import { getLocalDateValue } from '../utils/dateMath';
import { findDuplicateHolding, mergeIntoHolding, isRedeemed } from '../utils/holdings';

const EMPTY = { id: '', name: '', schemeCode: '', schemeName: '', units: '', investedAmount: '', sipAmount: '' };

function todayIso() {
  return getLocalDateValue();
}

export default function MutualFunds() {
  const navigate = useNavigate();
  const { investments, visibleInvestments, ownerName, addInvestment, updateInvestment, deleteInvestment, refreshNavPrices, addLumpsumToInvestment, redeemInvestment, switchInvestment } = useApp();

  const allFunds = useMemo(
    () => visibleInvestments
      .filter((inv) => inv.type === 'mutual_funds')
      .sort((a, b) => (Number(b.currentValue) || 0) - (Number(a.currentValue) || 0)),
    [visibleInvestments],
  );
  // Fully redeemed / switched-out funds leave the list; their history stays for charts.
  const funds = useMemo(() => allFunds.filter((fund) => !isRedeemed(fund)), [allFunds]);
  const redeemedFunds = useMemo(
    () => allFunds.filter(isRedeemed).sort((a, b) => String(b.redeemedOn || '').localeCompare(String(a.redeemedOn || ''))),
    [allFunds],
  );
  const [showRedeemed, setShowRedeemed] = useState(false);

  const totals = useMemo(() => {
    const invested = funds.reduce((s, f) => s + (Number(f.investedAmount) || 0), 0);
    const current = funds.reduce((s, f) => s + (Number(f.currentValue) || 0), 0);
    const sip = funds.reduce((s, f) => s + (Number(f.sipAmount) || 0), 0);
    return { invested, current, gain: current - invested, sip };
  }, [funds]);

  const [editing, setEditing] = useState(null);
  const [lumpsum, setLumpsum] = useState(null); // { fund, amount, date, busy, msg }
  const [exit, setExit] = useState(null); // redeem / switch form state
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [navBusy, setNavBusy] = useState(false);
  const [navMsg, setNavMsg] = useState('');
  const [schemeQuery, setSchemeQuery] = useState('');
  const [schemeResults, setSchemeResults] = useState([]);
  const [navInfo, setNavInfo] = useState(null);

  useEffect(() => {
    if (!editing?.schemeCode) return undefined;
    let active = true;
    fetchLatestNav(editing.schemeCode).then((info) => { if (active) setNavInfo(info); }).catch(() => {});
    return () => { active = false; };
  }, [editing?.schemeCode]);

  async function handleRefresh() {
    setNavBusy(true); setNavMsg('');
    const res = await refreshNavPrices();
    setNavBusy(false);
    if (!res?.ok) setNavMsg(res?.error || 'Could not refresh.');
    else if (!res.updated) setNavMsg(res.message || 'No funds linked to a scheme yet.');
    else setNavMsg(`Updated ${res.updated} of ${res.total} fund${res.total === 1 ? '' : 's'}.`);
    setTimeout(() => setNavMsg(''), 4000);
  }

  async function onSchemeSearch(value) {
    setSchemeQuery(value);
    if (value.trim().length < 3) { setSchemeResults([]); return; }
    try { setSchemeResults(await searchSchemes(value)); } catch { setSchemeResults([]); }
  }

  function pickScheme(scheme) {
    setEditing((prev) => ({
      ...prev,
      schemeCode: scheme.schemeCode,
      schemeName: scheme.schemeName,
      name: prev.name || scheme.schemeName,
    }));
    setSchemeQuery('');
    setSchemeResults([]);
  }

  function save(event) {
    event.preventDefault();
    const units = Number(editing.units) || 0;
    const invested = Number(editing.investedAmount) || 0;
    const name = editing.name.trim() || editing.schemeName.trim();
    if (!name) return;
    const current = navInfo && units ? Math.round(units * navInfo.nav) : (invested || 0);
    const payload = {
      ...editing,
      name,
      type: 'mutual_funds',
      units,
      investedAmount: invested,
      currentValue: current,
      sipAmount: Number(editing.sipAmount) || 0,
      navValue: navInfo?.nav,
      navDate: navInfo?.date,
      snapshotDate: todayIso(),
    };
    if (editing.id) {
      updateInvestment(editing.id, payload);
    } else {
      const existing = findDuplicateHolding(investments, { ...payload, memberId: DEFAULT_FAMILY_MEMBER.id });
      if (existing && window.confirm(`You already hold ${existing.name}. Add these units and the invested amount to that holding instead of creating a second one?`)) {
        updateInvestment(existing.id, { ...mergeIntoHolding(existing, payload), snapshotDate: todayIso() });
        setEditing(null);
        return;
      }
      addInvestment({
        ...payload,
        memberId: DEFAULT_FAMILY_MEMBER.id,
        memberName: ownerName,
        startDate: todayIso(),
        risk: 'medium',
      });
    }
    setEditing(null);
  }

  async function submitLumpsum(event) {
    event.preventDefault();
    const amount = Number(lumpsum.amount) || 0;
    if (amount <= 0) return;
    setLumpsum((prev) => ({ ...prev, busy: true, msg: '' }));
    const res = await addLumpsumToInvestment(lumpsum.fund.id, { amount, date: lumpsum.date });
    if (!res?.ok) {
      setLumpsum((prev) => ({ ...prev, busy: false, msg: res?.error || 'Could not add lumpsum.' }));
      return;
    }
    setLumpsum(null);
  }

  function openExit(fund) {
    const value = Number(fund.currentValue) || 0;
    setExit({
      fund, mode: 'redeem', full: true, amount: value ? String(value) : '', date: todayIso(),
      targetId: '', newScheme: null, query: '', results: [], busy: false, msg: '',
    });
  }

  async function onExitSchemeSearch(value) {
    setExit((prev) => ({ ...prev, query: value }));
    if (value.trim().length < 3) { setExit((prev) => ({ ...prev, results: [] })); return; }
    let results = [];
    try { results = await searchSchemes(value); } catch { results = []; }
    setExit((prev) => (prev && prev.query === value ? { ...prev, results } : prev));
  }

  async function submitExit(event) {
    event.preventDefault();
    const amount = Number(exit.amount) || 0;
    if (amount <= 0) return;
    if (exit.mode === 'switch' && !exit.targetId && !exit.newScheme) {
      setExit((prev) => ({ ...prev, msg: 'Choose the fund you switched into.' }));
      return;
    }
    setExit((prev) => ({ ...prev, busy: true, msg: '' }));
    const options = { amount, full: exit.full, date: exit.date };
    const res = exit.mode === 'switch'
      ? await switchInvestment(exit.fund.id, { ...options, targetId: exit.targetId || undefined, newScheme: exit.targetId ? undefined : exit.newScheme })
      : await redeemInvestment(exit.fund.id, options);
    if (!res?.ok) {
      setExit((prev) => ({ ...prev, busy: false, msg: res?.error || 'Could not save.' }));
      return;
    }
    setExit(null);
  }

  function openEdit(fund) {
    setNavInfo(null);
    setEditing({
      id: fund.id,
      name: fund.name || '',
      schemeCode: fund.schemeCode || '',
      schemeName: fund.schemeName || '',
      units: fund.units || '',
      investedAmount: fund.investedAmount || '',
      sipAmount: fund.sipAmount || '',
    });
  }

  return (
    <div className="mf-page">
      <header className="mf-header">
        <button type="button" className="mf-back" onClick={() => navigate(-1)}><ArrowLeft size={20} /></button>
        <div className="mf-header-copy">
          <p className="mf-label">Portfolio</p>
          <h1 className="mf-title">Mutual Funds</h1>
        </div>
        {funds.some((f) => f.schemeCode && Number(f.units) > 0) ? (
          <button type="button" className="mf-refresh" onClick={handleRefresh} disabled={navBusy}>
            <RefreshCw size={15} className={navBusy ? 'mf-spin' : ''} />
            {navBusy ? '…' : 'NAV'}
          </button>
        ) : null}
      </header>

      <section className="mf-summary">
        <div className="mf-summary-main">
          <span className="mf-summary-label">Current value</span>
          <strong className="mf-summary-value">{formatCompactCurrency(totals.current)}</strong>
          <span className={`mf-summary-gain ${totals.gain >= 0 ? 'pos' : 'neg'}`}>
            {totals.gain >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
            {totals.gain >= 0 ? '+' : ''}{formatCompactCurrency(totals.gain)} ({calculateReturns(totals.invested, totals.current)}%)
          </span>
        </div>
        <div className="mf-summary-side">
          <div><span>Invested</span><strong>{formatCompactCurrency(totals.invested)}</strong></div>
          {totals.sip > 0 ? <div><span>Monthly SIP</span><strong>{formatCompactCurrency(totals.sip)}</strong></div> : null}
        </div>
      </section>
      {navMsg ? <p className="mf-navmsg">{navMsg}</p> : null}

      <div className="mf-toolbar">
        <span className="mf-count">{funds.length} fund{funds.length === 1 ? '' : 's'}</span>
        <button type="button" className="mf-add" onClick={() => { setNavInfo(null); setEditing({ ...EMPTY }); setSchemeQuery(''); setSchemeResults([]); }}>
          <Plus size={16} /> Add fund
        </button>
      </div>

      {funds.length === 0 ? (
        <div className="mf-empty"><p>No mutual funds yet. Add your first fund.</p></div>
      ) : (
        <div className="mf-list">
          {funds.map((fund) => {
            const gain = (Number(fund.currentValue) || 0) - (Number(fund.investedAmount) || 0);
            return (
              <article key={fund.id} className="mf-card">
                <div className="mf-card-top">
                  <div className="mf-card-name">
                    <strong>{fund.name}</strong>
                    <span>
                      {Number(fund.units) ? `${fund.units} units` : 'No units'}
                      {Number(fund.sipAmount) ? ` · SIP ${formatCurrency(fund.sipAmount)}` : ''}
                      {fund.navValue ? ` · NAV ₹${fund.navValue}` : ''}
                    </span>
                  </div>
                  <div className="mf-card-actions">
                    <button type="button" className="mf-icon" title="Add lumpsum" onClick={() => setLumpsum({ fund, amount: '', date: todayIso(), busy: false, msg: '' })}><CirclePlus size={14} /></button>
                    <button type="button" className="mf-icon" title="Redeem or switch" onClick={() => openExit(fund)}><ArrowRightLeft size={14} /></button>
                    <button type="button" className="mf-icon" onClick={() => openEdit(fund)}><Pencil size={14} /></button>
                    <button type="button" className="mf-icon danger" onClick={() => setConfirmDeleteId((c) => (c === fund.id ? '' : fund.id))}><Trash2 size={14} /></button>
                  </div>
                </div>
                <div className="mf-card-metrics">
                  <div><span>Current</span><strong>{formatCurrency(fund.currentValue)}</strong></div>
                  <div><span>Invested</span><strong>{formatCurrency(fund.investedAmount)}</strong></div>
                  <div><span>Returns</span><strong className={gain >= 0 ? 'pos' : 'neg'}>{calculateReturns(fund.investedAmount, fund.currentValue)}%</strong></div>
                </div>
                {confirmDeleteId === fund.id ? (
                  <div className="mf-confirm">
                    <span>Delete this fund?</span>
                    <button type="button" className="mf-cancel" onClick={() => setConfirmDeleteId('')}>Cancel</button>
                    <button type="button" className="mf-danger" onClick={() => { deleteInvestment(fund.id); setConfirmDeleteId(''); }}>Delete</button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {redeemedFunds.length ? (
        <section className="mf-redeemed">
          <button type="button" className="mf-redeemed-toggle" onClick={() => setShowRedeemed((v) => !v)}>
            <span>Redeemed &amp; switched out ({redeemedFunds.length})</span>
            <ChevronDown size={16} className={showRedeemed ? 'open' : ''} />
          </button>
          {showRedeemed ? (
            <div className="mf-redeemed-list">
              {redeemedFunds.map((fund) => {
                const last = (fund.redemptions || [])[fund.redemptions.length - 1] || null;
                return (
                  <div key={fund.id} className="mf-redeemed-row">
                    <div className="mf-card-name">
                      <strong>{fund.name}</strong>
                      <span>
                        {last?.kind === 'switch' ? 'Switched' : 'Redeemed'} {fund.redeemedOn || ''}
                        {last?.amount ? ` · ${formatCurrency(last.amount)}` : ''}
                        {last?.switchedTo ? ` → ${last.switchedTo}` : ''}
                      </span>
                    </div>
                    <button type="button" className="mf-icon danger" title="Delete permanently (also removes its past values from charts)" onClick={() => setConfirmDeleteId((c) => (c === fund.id ? '' : fund.id))}><Trash2 size={14} /></button>
                    {confirmDeleteId === fund.id ? (
                      <div className="mf-confirm mf-confirm-wide">
                        <span>Delete permanently? Its past values leave your net-worth history.</span>
                        <button type="button" className="mf-cancel" onClick={() => setConfirmDeleteId('')}>Cancel</button>
                        <button type="button" className="mf-danger" onClick={() => { deleteInvestment(fund.id); setConfirmDeleteId(''); }}>Delete</button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}

      {exit ? (() => {
        const fundValue = Number(exit.fund.currentValue) || 0;
        const switchTargets = funds.filter((fund) => fund.id !== exit.fund.id);
        const isSwitch = exit.mode === 'switch';
        return (
          <div className="mf-modal-backdrop" onClick={() => setExit(null)}>
            <div className="mf-modal" onClick={(e) => e.stopPropagation()}>
              <div className="mf-modal-head">
                <h3>{isSwitch ? 'Switch fund' : 'Redeem fund'}</h3>
                <button type="button" className="mf-icon" onClick={() => setExit(null)}><X size={18} /></button>
              </div>
              <form onSubmit={submitExit} className="mf-form">
                <div className="mf-linked">
                  <div>
                    <strong>{exit.fund.name}</strong>
                    <span>
                      {Number(exit.fund.units) ? `${exit.fund.units} units · ` : ''}Current {formatCurrency(fundValue)}
                    </span>
                  </div>
                </div>

                <div className="mf-seg">
                  <button type="button" className={!isSwitch ? 'active' : ''} onClick={() => setExit({ ...exit, mode: 'redeem', msg: '' })}>Redeemed</button>
                  <button type="button" className={isSwitch ? 'active' : ''} onClick={() => setExit({ ...exit, mode: 'switch', msg: '' })}>Switched</button>
                </div>
                <div className="mf-seg">
                  <button type="button" className={exit.full ? 'active' : ''} onClick={() => setExit({ ...exit, full: true, amount: exit.amount || (fundValue ? String(fundValue) : '') })}>Entire holding</button>
                  <button type="button" className={!exit.full ? 'active' : ''} onClick={() => setExit({ ...exit, full: false, amount: '' })}>Part of it</button>
                </div>

                <label className="mf-field">
                  <span>{isSwitch ? 'Amount switched (₹)' : 'Amount received (₹)'}</span>
                  <input className="mf-input" type="number" min="0" step="0.01" autoFocus
                    value={exit.amount} onChange={(e) => setExit({ ...exit, amount: e.target.value })} />
                </label>
                <label className="mf-field">
                  <span>{isSwitch ? 'Switch date' : 'Redemption date'}</span>
                  <input className="mf-input" type="date" value={exit.date} max={todayIso()}
                    onChange={(e) => setExit({ ...exit, date: e.target.value })} />
                </label>

                {isSwitch ? (
                  <div className="mf-field">
                    <span>Switched into</span>
                    {exit.newScheme ? (
                      <div className="mf-linked">
                        <div><strong>{exit.newScheme.schemeName}</strong><span>New fund · units bought at that day's NAV</span></div>
                        <button type="button" className="mf-icon" onClick={() => setExit({ ...exit, newScheme: null })}><X size={15} /></button>
                      </div>
                    ) : (
                      <>
                        {switchTargets.length ? (
                          <select className="mf-input" value={exit.targetId} onChange={(e) => setExit({ ...exit, targetId: e.target.value })}>
                            <option value="">— A fund I already hold —</option>
                            {switchTargets.map((fund) => <option key={fund.id} value={fund.id}>{fund.name}</option>)}
                          </select>
                        ) : null}
                        {!exit.targetId ? (
                          <div className="mf-search">
                            <input className="mf-input" placeholder="…or search a new fund (min 3 chars)" value={exit.query} onChange={(e) => onExitSchemeSearch(e.target.value)} />
                            {exit.results.length ? (
                              <div className="mf-results">
                                {exit.results.map((scheme) => (
                                  <button type="button" key={scheme.schemeCode} className="mf-result"
                                    onClick={() => setExit({ ...exit, newScheme: { schemeCode: scheme.schemeCode, schemeName: scheme.schemeName }, query: '', results: [] })}>
                                    {scheme.schemeName}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                ) : null}

                <p className="mf-hint">
                  {exit.full
                    ? `${exit.fund.name} will leave your fund list${Number(exit.fund.sipAmount) ? ' and its SIP will stop' : ''}. Its past values stay in your net-worth history.`
                    : 'The invested amount drops by the cost of the units redeemed; the rest stays invested.'}
                </p>
                {exit.msg ? <p className="mf-navmsg">{exit.msg}</p> : null}
                <div className="mf-modal-actions">
                  <button type="button" className="mf-cancel" onClick={() => setExit(null)}>Cancel</button>
                  <button type="submit" className="mf-save" disabled={exit.busy || !(Number(exit.amount) > 0)}>
                    <ArrowRightLeft size={16} /> {exit.busy ? 'Saving…' : (isSwitch ? 'Save switch' : 'Save redemption')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })() : null}

      {editing ? (
        <div className="mf-modal-backdrop" onClick={() => setEditing(null)}>
          <div className="mf-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mf-modal-head">
              <h3>{editing.id ? 'Edit fund' : 'Add fund'}</h3>
              <button type="button" className="mf-icon" onClick={() => setEditing(null)}><X size={18} /></button>
            </div>
            <form onSubmit={save} className="mf-form">
              {editing.schemeCode ? (
                <div className="mf-linked">
                  <div>
                    <strong>{editing.schemeName}</strong>
                    <span>Code {editing.schemeCode}{navInfo ? ` · NAV ₹${navInfo.nav} (${navInfo.date})` : ''}</span>
                  </div>
                  <button type="button" className="mf-icon" onClick={() => { setNavInfo(null); setEditing({ ...editing, schemeCode: '', schemeName: '' }); }}><X size={15} /></button>
                </div>
              ) : (
                <div className="mf-search">
                  <input className="mf-input" placeholder="Search fund for live NAV (min 3 chars)" value={schemeQuery} onChange={(e) => onSchemeSearch(e.target.value)} />
                  {schemeResults.length ? (
                    <div className="mf-results">
                      {schemeResults.map((s) => (
                        <button type="button" key={s.schemeCode} className="mf-result" onClick={() => pickScheme(s)}>{s.schemeName}</button>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}

              <input className="mf-input" placeholder="Fund name" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              <div className="mf-form-row">
                <input className="mf-input" type="number" step="any" min="0" placeholder="Units / quantity" value={editing.units} onChange={(e) => setEditing({ ...editing, units: e.target.value })} />
                <input className="mf-input" type="number" min="0" placeholder="SIP / month (₹)" value={editing.sipAmount} onChange={(e) => setEditing({ ...editing, sipAmount: e.target.value })} />
              </div>
              <input className="mf-input" type="number" min="0" placeholder="Invested amount (₹)" value={editing.investedAmount} onChange={(e) => setEditing({ ...editing, investedAmount: e.target.value })} />
              {navInfo && Number(editing.units) ? (
                <p className="mf-hint">Current value ≈ {formatCurrency(Math.round(Number(editing.units) * navInfo.nav))} (units × NAV)</p>
              ) : null}

              <div className="mf-modal-actions">
                <button type="button" className="mf-cancel" onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" className="mf-save"><Save size={16} /> Save</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {lumpsum ? (
        <div className="mf-modal-backdrop" onClick={() => setLumpsum(null)}>
          <div className="mf-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mf-modal-head">
              <h3>Add lumpsum</h3>
              <button type="button" className="mf-icon" onClick={() => setLumpsum(null)}><X size={18} /></button>
            </div>
            <form onSubmit={submitLumpsum} className="mf-form">
              <div className="mf-linked">
                <div>
                  <strong>{lumpsum.fund.name}</strong>
                  <span>
                    {lumpsum.fund.schemeCode ? `Buys units at that day's NAV` : 'One-time top-up'}
                    {lumpsum.fund.navValue ? ` · NAV ₹${lumpsum.fund.navValue}` : ''}
                  </span>
                </div>
              </div>
              <input className="mf-input" type="number" min="0" step="0.01" placeholder="Lumpsum amount (₹)" autoFocus
                value={lumpsum.amount} onChange={(e) => setLumpsum({ ...lumpsum, amount: e.target.value })} />
              <input className="mf-input" type="date" value={lumpsum.date}
                onChange={(e) => setLumpsum({ ...lumpsum, date: e.target.value })} />
              {lumpsum.fund.navValue && Number(lumpsum.amount) ? (
                <p className="mf-hint">≈ {(Number(lumpsum.amount) / Number(lumpsum.fund.navValue)).toFixed(3)} units at ₹{lumpsum.fund.navValue}</p>
              ) : null}
              {lumpsum.msg ? <p className="mf-navmsg">{lumpsum.msg}</p> : null}
              <div className="mf-modal-actions">
                <button type="button" className="mf-cancel" onClick={() => setLumpsum(null)}>Cancel</button>
                <button type="submit" className="mf-save" disabled={lumpsum.busy || !(Number(lumpsum.amount) > 0)}>
                  <CirclePlus size={16} /> {lumpsum.busy ? 'Adding…' : 'Add lumpsum'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
