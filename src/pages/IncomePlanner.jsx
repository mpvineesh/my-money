import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, ShieldCheck, TrendingUp, Wallet } from 'lucide-react';
import { useApp } from '../context/useApp';
import { useAuth } from '../context/useAuth';
import { formatCurrency } from '../utils/constants';
import { loadIncomePlan, saveIncomePlan } from '../utils/storage';
import {
  calculateIncomePlan,
  DEFAULT_INCOME_PLAN,
  getIncomePlanAssetTotal,
  rebalanceIncomeAllocation,
} from '../utils/incomePlan';
import './IncomePlanner.css';

function getPlan(ownerUid) {
  const stored = loadIncomePlan(ownerUid);
  return {
    ...DEFAULT_INCOME_PLAN,
    ...stored,
    assets: DEFAULT_INCOME_PLAN.assets.map((asset) => ({
      ...asset,
      ...(stored?.assets?.find((item) => item.id === asset.id) || {}),
    })),
  };
}

export default function IncomePlanner() {
  const { visibleInvestments, investmentVisibilityMember, cash } = useApp();
  const { user, household } = useAuth();
  const ownerUid = household?.ownerUid || user?.uid;
  const viewLabel = investmentVisibilityMember?.name || 'Whole family';
  const defaultAssetTotal = useMemo(
    () => getIncomePlanAssetTotal(visibleInvestments, cash, investmentVisibilityMember),
    [cash, investmentVisibilityMember, visibleInvestments],
  );
  const [plan, setPlan] = useState(() => getPlan(ownerUid));
  const [assetsInput, setAssetsInput] = useState(null);
  const parsedAssetTotal = Number(assetsInput ?? defaultAssetTotal);
  const totalAssets = Number.isFinite(parsedAssetTotal) ? Math.max(0, parsedAssetTotal) : 0;
  const result = useMemo(
    () => calculateIncomePlan({ ...plan, totalAssets }),
    [plan, totalAssets],
  );

  useEffect(() => {
    saveIncomePlan(ownerUid, plan);
  }, [ownerUid, plan]);

  function updateField(field, value) {
    setPlan((current) => ({ ...current, [field]: value }));
  }

  function updateAsset(assetId, field, value) {
    setPlan((current) => ({
      ...current,
      assets: field === 'allocationPct'
        ? rebalanceIncomeAllocation(current.assets, assetId, value)
        : current.assets.map((asset) => asset.id === assetId ? { ...asset, [field]: value } : asset),
    }));
  }

  function resetPlan() {
    setAssetsInput(null);
    setPlan({ ...DEFAULT_INCOME_PLAN, assets: DEFAULT_INCOME_PLAN.assets.map((asset) => ({ ...asset })) });
  }

  return (
    <div className="income-planner">
      <header className="income-header">
        <div>
          <p className="income-eyebrow">Planner</p>
          <h1 className="income-title">Monthly income planner</h1>
          <p className="income-subtitle">
            Explore an illustrative mix for turning your assets into future monthly income.
          </p>
        </div>
        <button type="button" className="income-reset" onClick={resetPlan}>
          <RotateCcw size={15} /> Reset
        </button>
      </header>

      <section className="income-inputs">
        <label className="income-input-card">
          <span className="income-input-label">Assets to plan with</span>
          <span className="income-input-wrap">
            <span aria-hidden="true">₹</span>
            <input
              type="number"
              min="0"
              step="10000"
              inputMode="decimal"
              value={assetsInput ?? Math.round(defaultAssetTotal)}
              onChange={(event) => setAssetsInput(event.target.value)}
              aria-label="Assets to plan with in rupees"
            />
          </span>
          <span className="income-input-hint">
            Defaults to the {viewLabel} view’s tracked investments{investmentVisibilityMember ? '' : ' + cash'}.
            Planning only; holdings are unchanged.
          </span>
        </label>
        <label className="income-input-card">
          <span className="income-input-label">Monthly income goal (today)</span>
          <span className="income-input-wrap">
            <span aria-hidden="true">₹</span>
            <input
              type="number"
              min="0"
              step="5000"
              inputMode="decimal"
              value={plan.monthlyIncomeTarget}
              onChange={(event) => updateField('monthlyIncomeTarget', event.target.value)}
              aria-label="Monthly income goal in rupees"
            />
          </span>
          <span className="income-input-hint">The goal is adjusted for inflation at your target year.</span>
        </label>
        <label className="income-input-card">
          <span className="income-input-label">Years to build income</span>
          <span className="income-input-wrap">
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              inputMode="numeric"
              value={plan.years}
              onChange={(event) => updateField('years', event.target.value)}
              aria-label="Years to build income"
            />
            <span>years</span>
          </span>
          <span className="income-input-hint">Assumes returns are reinvested until this year.</span>
        </label>
        <label className="income-input-card">
          <span className="income-input-label">Inflation assumption</span>
          <span className="income-input-wrap">
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              inputMode="decimal"
              value={plan.inflationRate}
              onChange={(event) => updateField('inflationRate', event.target.value)}
              aria-label="Inflation assumption percentage"
            />
            <span>% / year</span>
          </span>
          <span className="income-input-hint">Editable estimate used to express your future goal.</span>
        </label>
      </section>

      <section className="income-summary" aria-live="polite">
        <div className="income-summary-main">
          <span className="income-summary-label">Estimated monthly income in {Math.min(100, Math.max(0, Number(plan.years) || 0))} years</span>
          <strong>{formatCurrency(result.projectedMonthlyIncome)}</strong>
          <span className="income-summary-note">
            Future goal: {formatCurrency(result.targetAtHorizon)} / month
          </span>
        </div>
        <div className={`income-summary-status ${result.incomeGap >= 0 ? 'is-on-track' : 'is-short'}`}>
          <span>{result.incomeGap >= 0 ? 'Above goal' : 'Monthly gap'}</span>
          <strong>{formatCurrency(Math.abs(result.incomeGap))}</strong>
        </div>
      </section>

      <div className="income-content">
        <section className="income-card income-allocation">
          <div className="income-card-heading">
            <div>
              <p className="income-card-kicker">Suggested starting mix</p>
              <h2>Adjust your allocation</h2>
            </div>
            <Wallet size={20} aria-hidden="true" />
          </div>
          <p className="income-card-copy">
            Change one allocation and the others rebalance proportionally to keep the total at 100%.
          </p>

          <div className="income-allocation-bar" aria-label="Asset allocation breakdown">
            {result.projections.map((asset) => (
              <span
                key={asset.id}
                style={{ width: `${asset.allocationPct}%`, background: asset.color }}
                title={`${asset.label}: ${asset.allocationPct.toFixed(1)}%`}
              />
            ))}
          </div>

          <div className="income-asset-list">
            {result.projections.map((asset) => (
              <article className="income-asset" key={asset.id}>
                <div className="income-asset-top">
                  <span className="income-asset-name">
                    <i style={{ background: asset.color }} aria-hidden="true" />
                    {asset.label}
                  </span>
                  <strong>{formatCurrency(asset.amountNow)}</strong>
                </div>
                <label className="income-allocation-control">
                  <span>Allocation <b>{asset.allocationPct.toFixed(1)}%</b></span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={asset.allocationPct}
                    onChange={(event) => updateAsset(asset.id, 'allocationPct', event.target.value)}
                    aria-label={`${asset.label} allocation percentage`}
                  />
                </label>
                <div className="income-assumptions">
                  <label>
                    <span>Annual return</span>
                    <span className="income-assumption-input">
                      <input
                        type="number"
                        min="-100"
                        max="100"
                        step="0.5"
                        value={asset.annualReturn}
                        onChange={(event) => updateAsset(asset.id, 'annualReturn', event.target.value)}
                        aria-label={`${asset.label} annual return percentage`}
                      />%
                    </span>
                  </label>
                  <label>
                    <span>Income yield</span>
                    <span className="income-assumption-input">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={asset.incomeYield}
                        onChange={(event) => updateAsset(asset.id, 'incomeYield', event.target.value)}
                        aria-label={`${asset.label} income yield percentage`}
                      />%
                    </span>
                  </label>
                  <span className="income-projected-value">
                    At target year <b>{formatCurrency(asset.projectedValue)}</b>
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>

        <aside className="income-results">
          <section className="income-card income-result-card">
            <div className="income-card-heading">
              <div>
                <p className="income-card-kicker">Projection</p>
                <h2>At your target year</h2>
              </div>
              <TrendingUp size={20} aria-hidden="true" />
            </div>
            <dl className="income-result-list">
              <div><dt>Projected portfolio value</dt><dd>{formatCurrency(result.projectedAssets)}</dd></div>
              <div><dt>Income goal in future rupees</dt><dd>{formatCurrency(result.targetAtHorizon)} / mo</dd></div>
              <div>
                <dt>Approx. corpus needed</dt>
                <dd>{result.requiredCorpus === null ? 'Set an income yield' : formatCurrency(result.requiredCorpus)}</dd>
              </div>
            </dl>
            <div className="income-result-foot">
              Your projected income is based on the entered income yields, not a guaranteed payout.
            </div>
          </section>

          <section className="income-note">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>Illustrative planning, not financial advice</strong>
              <p>
                Return and yield defaults are examples only, before tax, and can vary or be negative.
                Mutual fund distributions, bond coupons, FD rates, and REIT payouts are not assured.
                Review product risk, liquidity, tax, and deposit limits before investing.
              </p>
            </div>
          </section>
          <p className="income-saved-note">Your planner assumptions are saved on this device for this household.</p>
        </aside>
      </div>
    </div>
  );
}
