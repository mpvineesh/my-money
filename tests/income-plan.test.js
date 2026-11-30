import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateIncomePlan,
  DEFAULT_INCOME_ASSETS,
  getIncomePlanAssetTotal,
  rebalanceIncomeAllocation,
} from '../src/utils/incomePlan.js';

test('default asset total follows the selected investment view', () => {
  const investments = [
    { currentValue: 20_000 },
    { currentValue: 30_000 },
  ];

  assert.equal(getIncomePlanAssetTotal(investments, 10_000, null), 60_000);
  assert.equal(getIncomePlanAssetTotal(investments, 10_000, { id: 'member-1' }), 50_000);
});

test('default income allocation covers the full portfolio', () => {
  const total = DEFAULT_INCOME_ASSETS.reduce((sum, asset) => sum + asset.allocationPct, 0);
  assert.equal(total, 100);
});

test('changing one allocation rebalances the rest to 100 percent', () => {
  const assets = rebalanceIncomeAllocation(DEFAULT_INCOME_ASSETS, 'bonds', 40);
  const total = assets.reduce((sum, asset) => sum + asset.allocationPct, 0);
  assert.ok(Math.abs(total - 100) < 1e-10);
  assert.equal(assets.find((asset) => asset.id === 'bonds').allocationPct, 40);
});

test('income estimate compounds asset values and adjusts the goal for inflation', () => {
  const result = calculateIncomePlan({
    totalAssets: 1_000_000,
    monthlyIncomeTarget: 50_000,
    years: 10,
    inflationRate: 6,
    assets: [
      { id: 'fd', allocationPct: 100, annualReturn: 7, incomeYield: 7 },
    ],
  });

  assert.ok(Math.abs(result.projectedAssets - 1_967_151.357) < 1);
  assert.ok(Math.abs(result.projectedMonthlyIncome - 11_475.05) < 1);
  assert.ok(Math.abs(result.targetAtHorizon - 89_542.38) < 1);
  assert.equal(result.incomeGap < 0, true);
});

test('zero yield stays finite and exposes that no corpus estimate is available', () => {
  const result = calculateIncomePlan({
    totalAssets: 100_000,
    monthlyIncomeTarget: 10_000,
    years: 5,
    inflationRate: 0,
    assets: [{ id: 'growth', allocationPct: 100, annualReturn: 8, incomeYield: 0 }],
  });

  assert.equal(result.projectedMonthlyIncome, 0);
  assert.equal(result.requiredCorpus, null);
});
