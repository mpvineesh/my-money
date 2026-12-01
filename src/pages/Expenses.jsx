import ChartDurationFilter from '../components/ChartDurationFilter';
import { filterByDuration } from '../utils/chartDuration';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { Pencil, Trash2, X } from 'lucide-react';
import NativePickerField from '../components/NativePickerField';
import { useApp } from '../context/useApp';
import {
  formatCurrency,
  getExpenseCategoryInfo,
  getExpenseCategoryOptions,
  getExpenseChartColor,
  getExpenseSubcategoryInfo,
  getExpenseSubcategories,
} from '../utils/constants';
import './Expenses.css';

function getCurrentMonthValue() {
  const now = new Date();
  const timezoneAdjusted = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return timezoneAdjusted.toISOString().slice(0, 7);
}

function getExpensePeriodKey(expense) {
  const value = String(expense?.dateTime || expense?.date || '').trim();
  return /^\d{4}-\d{2}/.test(value) ? value.slice(0, 7) : '';
}

function formatMonthLabel(periodKey) {
  if (!/^\d{4}-\d{2}$/.test(periodKey)) return 'Selected month';
  const [year, month] = periodKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
}

function ExpenseChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;

  const { name, value } = payload[0];
  return (
    <div className="expense-chart-tooltip">
      <p>{name}</p>
      <strong>{formatCurrency(value)}</strong>
    </div>
  );
}

export default function Expenses() {
  const {
    expenses: allExpenses,
    expenseCategories,
    expenseSubcategories,
    expenseBudgets,
    addExpenseBudget,
    updateExpenseBudget,
    deleteExpenseBudget,
  } = useApp();
  const [selectedProjectValue, setSelectedProjectValue] = useState('');
  const [selectedCategoryValue, setSelectedCategoryValue] = useState('');
  const [selectedProjectCategoryValue, setSelectedProjectCategoryValue] = useState('');
  const [budgetMonth, setBudgetMonth] = useState(getCurrentMonthValue());
  const [chartDuration, setChartDuration] = useState('6m');
  const expenses = useMemo(() => filterByDuration(allExpenses, chartDuration, (expense) => expense.dateTime || expense.date, budgetMonth), [allExpenses, chartDuration, budgetMonth]);
  const [budgetForm, setBudgetForm] = useState({
    id: '',
    categoryValue: '',
    subcategoryValue: '',
    amount: '',
  });

  const budgetCategoryOptions = useMemo(
    () => getExpenseCategoryOptions(expenseCategories),
    [expenseCategories],
  );

  const budgetSubcategoryOptions = useMemo(
    () => (budgetForm.categoryValue ? getExpenseSubcategories(budgetForm.categoryValue, expenseSubcategories) : []),
    [budgetForm.categoryValue, expenseSubcategories],
  );

  const totalSpent = useMemo(
    () => expenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0),
    [expenses],
  );

  const projectBreakdown = useMemo(() => {
    const totals = new Map();

    expenses.forEach((expense) => {
      const project = String(expense.project || '').trim();
      if (!project) return;

      const current = totals.get(project);
      const expenseDate = String(expense.dateTime || expense.date || '');
      totals.set(project, {
        key: project,
        name: project,
        amount: (current?.amount || 0) + (Number(expense.amount) || 0),
        count: (current?.count || 0) + 1,
        lastActivity: current?.lastActivity && current.lastActivity > expenseDate ? current.lastActivity : expenseDate,
      });
    });

    return [...totals.values()].sort((left, right) => right.amount - left.amount);
  }, [expenses]);

  const categoryBreakdown = useMemo(() => {
    const totals = new Map();

    expenses.forEach((expense) => {
      const category = getExpenseCategoryInfo(expense.category, expenseCategories, expense.categoryLabel);
      const currentTotal = totals.get(category.value)?.amount || 0;
      totals.set(category.value, {
        key: category.value,
        name: category.label,
        amount: currentTotal + (Number(expense.amount) || 0),
        color: category.color,
      });
    });

    return [...totals.values()].sort((left, right) => right.amount - left.amount);
  }, [expenseCategories, expenses]);

  const activeCategoryValue = categoryBreakdown.some((category) => category.key === selectedCategoryValue)
    ? selectedCategoryValue
    : categoryBreakdown[0]?.key || '';
  const activeCategory = categoryBreakdown.find((category) => category.key === activeCategoryValue) || categoryBreakdown[0];

  const activeProjectValue = projectBreakdown.some((project) => project.key === selectedProjectValue)
    ? selectedProjectValue
    : projectBreakdown[0]?.key || '';
  const activeProject = projectBreakdown.find((project) => project.key === activeProjectValue) || projectBreakdown[0];

  const subcategoryBreakdown = useMemo(() => {
    if (!activeCategoryValue) return [];

    const totals = new Map();

    expenses.forEach((expense) => {
      const category = getExpenseCategoryInfo(expense.category, expenseCategories, expense.categoryLabel);
      if (category.value !== activeCategoryValue) return;

      const subcategory = getExpenseSubcategoryInfo(
        category.value,
        expense.subcategory,
        expenseSubcategories,
        expense.subcategoryLabel,
      );
      const key = subcategory?.value || 'uncategorized';
      const current = totals.get(key);

      totals.set(key, {
        key,
        name: subcategory?.label || 'Uncategorized',
        amount: (current?.amount || 0) + (Number(expense.amount) || 0),
        color: current?.color || subcategory?.color || getExpenseChartColor(totals.size),
      });
    });

    return [...totals.values()].sort((left, right) => right.amount - left.amount);
  }, [activeCategoryValue, expenseCategories, expenseSubcategories, expenses]);

  const projectCategoryBreakdown = useMemo(() => {
    if (!activeProjectValue) return [];

    const totals = new Map();

    expenses.forEach((expense) => {
      const project = String(expense.project || '').trim();
      if (project !== activeProjectValue) return;

      const category = getExpenseCategoryInfo(expense.category, expenseCategories, expense.categoryLabel);
      const current = totals.get(category.value);

      totals.set(category.value, {
        key: category.value,
        name: category.label,
        amount: (current?.amount || 0) + (Number(expense.amount) || 0),
        color: category.color,
      });
    });

    return [...totals.values()].sort((left, right) => right.amount - left.amount);
  }, [activeProjectValue, expenseCategories, expenses]);

  const activeProjectCategoryValue = projectCategoryBreakdown.some((category) => category.key === selectedProjectCategoryValue)
    ? selectedProjectCategoryValue
    : projectCategoryBreakdown[0]?.key || '';
  const activeProjectCategory =
    projectCategoryBreakdown.find((category) => category.key === activeProjectCategoryValue) || projectCategoryBreakdown[0];

  const projectSubcategoryBreakdown = useMemo(() => {
    if (!activeProjectValue || !activeProjectCategoryValue) return [];

    const totals = new Map();

    expenses.forEach((expense) => {
      const project = String(expense.project || '').trim();
      if (project !== activeProjectValue) return;

      const category = getExpenseCategoryInfo(expense.category, expenseCategories, expense.categoryLabel);
      if (category.value !== activeProjectCategoryValue) return;

      const subcategory = getExpenseSubcategoryInfo(
        category.value,
        expense.subcategory,
        expenseSubcategories,
        expense.subcategoryLabel,
      );
      const key = subcategory?.value || 'uncategorized';
      const current = totals.get(key);

      totals.set(key, {
        key,
        name: subcategory?.label || 'Uncategorized',
        amount: (current?.amount || 0) + (Number(expense.amount) || 0),
        color: current?.color || subcategory?.color || getExpenseChartColor(totals.size),
      });
    });

    return [...totals.values()].sort((left, right) => right.amount - left.amount);
  }, [activeProjectCategoryValue, activeProjectValue, expenseCategories, expenseSubcategories, expenses]);

  const monthlyExpenses = useMemo(
    () => allExpenses.filter((expense) => getExpensePeriodKey(expense) === budgetMonth),
    [budgetMonth, allExpenses],
  );

  const monthlySpent = useMemo(
    () => monthlyExpenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0),
    [monthlyExpenses],
  );

  const budgetItems = useMemo(() => {
    return expenseBudgets
      .filter((budget) => budget.periodKey === budgetMonth)
      .map((budget) => {
        const category = getExpenseCategoryInfo(budget.categoryValue, expenseCategories, budget.categoryLabel);
        const subcategory = budget.subcategoryValue
          ? getExpenseSubcategoryInfo(
              category.value,
              budget.subcategoryValue,
              expenseSubcategories,
              budget.subcategoryLabel,
            )
          : null;

        const actual = monthlyExpenses.reduce((sum, expense) => {
          const expenseCategory = getExpenseCategoryInfo(expense.category, expenseCategories, expense.categoryLabel);
          if (expenseCategory.value !== category.value) return sum;

          if (!budget.subcategoryValue) return sum + (Number(expense.amount) || 0);

          const expenseSubcategory = getExpenseSubcategoryInfo(
            expenseCategory.value,
            expense.subcategory,
            expenseSubcategories,
            expense.subcategoryLabel,
          );

          return expenseSubcategory?.value === budget.subcategoryValue
            ? sum + (Number(expense.amount) || 0)
            : sum;
        }, 0);

        const remaining = budget.amount - actual;
        const progress = budget.amount > 0 ? Math.round((actual / budget.amount) * 100) : 0;

        return {
          ...budget,
          actual,
          remaining,
          progress,
          overspent: remaining < 0,
          categoryLabel: category.label,
          subcategoryLabel: subcategory?.label || '',
          scopeLabel: subcategory ? `${category.label} / ${subcategory.label}` : category.label,
        };
      })
      .sort((left, right) => {
        if (left.overspent !== right.overspent) return Number(right.overspent) - Number(left.overspent);
        return right.actual - left.actual;
      });
  }, [budgetMonth, expenseBudgets, expenseCategories, expenseSubcategories, monthlyExpenses]);

  const totalBudget = useMemo(
    () => budgetItems.filter((budget) => !budget.subcategoryValue || !budgetItems.some((parent) => parent.categoryValue === budget.categoryValue && !parent.subcategoryValue)).reduce((sum, budget) => sum + budget.amount, 0),
    [budgetItems],
  );

  const totalBudgetRemaining = totalBudget - monthlySpent;
  const overBudgetCount = budgetItems.filter((budget) => budget.overspent).length;
  const topBudgetIssue = budgetItems.find((budget) => budget.overspent) || null;
  const topCategory = categoryBreakdown[0];
  const topProject = projectBreakdown[0] || null;
  const activeCategoryTotal = activeCategory?.amount || 0;
  const activeProjectTotal = activeProject?.amount || 0;
  const activeProjectCategoryTotal = activeProjectCategory?.amount || 0;

  function resetBudgetForm() {
    setBudgetForm({
      id: '',
      categoryValue: '',
      subcategoryValue: '',
      amount: '',
    });
  }

  function handleBudgetFieldChange(field, value) {
    setBudgetForm((prev) => ({
      ...prev,
      [field]: value,
      ...(field === 'categoryValue' ? { subcategoryValue: '' } : {}),
    }));
  }

  function handleBudgetSubmit(event) {
    event.preventDefault();

    const amount = Number(budgetForm.amount);
    if (!budgetForm.categoryValue || amount <= 0) return;

    const payload = {
      periodKey: budgetMonth,
      categoryValue: budgetForm.categoryValue,
      subcategoryValue: budgetForm.subcategoryValue,
      amount,
    };

    if (budgetForm.id) updateExpenseBudget(budgetForm.id, payload);
    else addExpenseBudget(payload);

    resetBudgetForm();
  }

  function handleBudgetEdit(budget) {
    setBudgetForm({
      id: budget.id,
      categoryValue: budget.categoryValue,
      subcategoryValue: budget.subcategoryValue || '',
      amount: String(budget.amount),
    });
  }

  function handleBudgetDelete(id) {
    if (!window.confirm('Delete this budget?')) return;
    deleteExpenseBudget(id);
    if (budgetForm.id === id) resetBudgetForm();
  }

  return (
    <div className="expenses-page">
      <header className="expense-home-header">
        <div>
          <p className="expense-home-label">My Money</p>
          <h1 className="expense-home-title">Expenses</h1>
        </div>
        <div className="expense-home-actions">
          <Link to="/monthly-review" className="expense-home-link">
            Monthly review
          </Link>
          <Link to="/expenses/list" className="expense-home-link">
            View All Expenses
          </Link>
          <Link to="/expenses/new" className="btn-primary expense-home-cta">Add Expense</Link>
        </div>
      </header>

      <section className="expense-panel expense-budget-panel">
        <div className="expense-panel-header expense-budget-header">
          <div>
            <p className="expense-panel-label">Budgets</p>
            <h2 className="expense-panel-title">Monthly budget planner</h2>
          </div>
          <div className="expense-budget-month">
            <span>Month</span>
            <NativePickerField
              type="month"
              className="expense-budget-picker"
              value={budgetMonth}
              onChange={(event) => { if (event.target.value) setBudgetMonth(event.target.value); }}
              displayValue={formatMonthLabel(budgetMonth)}
              placeholder="Select month"
              ariaLabel="Month"
            />
          </div>
        </div>

        <div className="expense-budget-top">
          <div className="expense-budget-summary-grid">
            <article className="expense-budget-stat">
              <span className="expense-budget-stat-label">Budget set</span>
              <strong>{formatCurrency(totalBudget)}</strong>
              <span>{budgetItems.length ? `${budgetItems.length} budget item${budgetItems.length === 1 ? '' : 's'}` : 'No budgets yet'}</span>
            </article>
            <article className="expense-budget-stat">
              <span className="expense-budget-stat-label">Spent this month</span>
              <strong>{formatCurrency(monthlySpent)}</strong>
              <span>{monthlyExpenses.length ? `${monthlyExpenses.length} expense${monthlyExpenses.length === 1 ? '' : 's'} in ${formatMonthLabel(budgetMonth)}` : 'No expenses recorded for this month'}</span>
            </article>
            <article className={`expense-budget-stat ${totalBudget > 0 && totalBudgetRemaining < 0 ? 'danger' : ''}`}>
              <span className="expense-budget-stat-label">{totalBudget > 0 && totalBudgetRemaining < 0 ? 'Over budget' : 'Remaining'}</span>
              <strong>{totalBudget ? formatCurrency(Math.abs(totalBudgetRemaining)) : 'Not set'}</strong>
              <span>{totalBudget ? `${totalBudgetRemaining >= 0 ? 'Left from plan' : 'Above your plan'}` : 'Add a budget target to compare'}</span>
            </article>
            <article className={`expense-budget-stat ${overBudgetCount ? 'danger' : ''}`}>
              <span className="expense-budget-stat-label">Alerts</span>
              <strong>{overBudgetCount}</strong>
              <span>{topBudgetIssue ? `${topBudgetIssue.scopeLabel} is over by ${formatCurrency(Math.abs(topBudgetIssue.remaining))}` : 'No budget overruns right now'}</span>
            </article>
          </div>

          <details className="form-details" open={budgetForm.id ? true : undefined}><summary>{budgetForm.id ? 'Edit budget' : 'Add a budget target'}</summary>
          <form className="expense-budget-form" onSubmit={handleBudgetSubmit}>
            <div className="expense-budget-form-head">
              <div>
                <h3>{budgetForm.id ? 'Edit budget' : 'Add budget target'}</h3>
                <p>{budgetForm.id ? 'Update the current budget item.' : 'Budget an entire category or a specific subcategory.'}</p>
              </div>
              {budgetForm.id ? (
                <button type="button" className="expense-budget-clear" onClick={resetBudgetForm}>
                  <X size={16} />
                  <span>Cancel</span>
                </button>
              ) : null}
            </div>

            <div className="expense-budget-form-grid">
              <label className="expense-budget-field">
                <span>Category</span>
                <select
                  value={budgetForm.categoryValue}
                  onChange={(event) => handleBudgetFieldChange('categoryValue', event.target.value)}
                  required
                >
                  <option value="">Select category</option>
                  {budgetCategoryOptions.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="expense-budget-field">
                <span>Subcategory</span>
                <select
                  value={budgetForm.subcategoryValue}
                  onChange={(event) => handleBudgetFieldChange('subcategoryValue', event.target.value)}
                  disabled={!budgetForm.categoryValue}
                >
                  <option value="">Entire category</option>
                  {budgetSubcategoryOptions.map((subcategory) => (
                    <option key={subcategory.value} value={subcategory.value}>
                      {subcategory.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="expense-budget-field">
                <span>Budget amount</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={budgetForm.amount}
                  onChange={(event) => handleBudgetFieldChange('amount', event.target.value)}
                  required
                />
              </label>
            </div>

            <div className="expense-budget-form-actions">
              <button type="submit" className="btn-primary">
                {budgetForm.id ? 'Update Budget' : 'Save Budget'}
              </button>
            </div>
          </form>
          </details>
        </div>

        <div className="expense-budget-list">
          {budgetItems.length ? (
            budgetItems.map((budget) => (
              <article key={budget.id} className="expense-budget-item">
                <div className="expense-budget-item-main">
                  <div>
                    <strong>{budget.scopeLabel}</strong>
                    <span>{budget.subcategoryValue ? 'Subcategory budget' : 'Category budget'}</span>
                  </div>
                  <div className="expense-budget-item-amounts">
                    <strong>{formatCurrency(budget.actual)}</strong>
                    <span>of {formatCurrency(budget.amount)}</span>
                  </div>
                </div>

                <div className="expense-budget-progress">
                  <span
                    className={budget.overspent ? 'danger' : ''}
                    style={{ width: `${Math.min(Math.max(budget.progress, 0), 100)}%` }}
                  />
                </div>

                <div className="expense-budget-item-footer">
                  <span className={`expense-budget-status ${budget.overspent ? 'danger' : ''}`}>
                    {budget.overspent
                      ? `Over by ${formatCurrency(Math.abs(budget.remaining))}`
                      : `${formatCurrency(budget.remaining)} left`}
                  </span>

                  <div className="expense-budget-item-actions">
                    <button type="button" className="expense-budget-action" onClick={() => handleBudgetEdit(budget)}>
                      <Pencil size={15} />
                      <span>Edit</span>
                    </button>
                    <button type="button" className="expense-budget-action danger" onClick={() => handleBudgetDelete(budget.id)}>
                      <Trash2 size={15} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            ))
          ) : (
            <div className="expense-budget-empty">
              <h3>No budgets for {formatMonthLabel(budgetMonth)}</h3>
              <p>Add a budget target above to compare planned spend versus actual expense totals.</p>
            </div>
          )}
        </div>
      </section>

      {monthlyExpenses.length > 0 && <section className="expense-panel">
        <h2 className="expense-panel-title">Recent expenses · {formatMonthLabel(budgetMonth)}</h2>
        {[...monthlyExpenses].sort((a, b) => String(b.dateTime || b.date).localeCompare(String(a.dateTime || a.date))).slice(0, 5).map((expense) => (
          <Link key={expense.id} to={`/expenses/edit/${expense.id}`} className="expense-breakdown-item" style={{ color: 'inherit', textDecoration: 'none' }}><span>{expense.name}</span><strong>{formatCurrency(expense.amount)}</strong></Link>
        ))}
        <Link to={`/expenses/list?from=${budgetMonth}-01&to=${budgetMonth}-${new Date(Number(budgetMonth.slice(0, 4)), Number(budgetMonth.slice(5, 7)), 0).getDate()}`}>View this month’s transactions</Link>
      </section>}

      <div className="chart-duration-heading">
        <h2 className="expense-panel-title">Expense analysis</h2>
        <ChartDurationFilter value={chartDuration} onChange={setChartDuration} label="Expense analysis chart duration" />
      </div>
      <p className="chart-duration-caption">{chartDuration === 'all' ? 'All recorded expenses' : chartDuration === '1y' ? '12 months of expenses' : '6 months of expenses'}, ending {formatMonthLabel(budgetMonth)}. Applies to all category and project charts below.</p>
      {expenses.length > 0 ? (
        <>
          <section className="expense-home-summary">
            <article className="expense-stat-card expense-stat-highlight">
              <span className="expense-stat-label">Spent in selected duration</span>
              <strong className="expense-stat-value">{formatCurrency(totalSpent)}</strong>
              <span className="expense-stat-note">Across {expenses.length} recorded expenses</span>
            </article>

            <article className="expense-stat-card">
              <span className="expense-stat-label">Top category</span>
              <strong className="expense-stat-value">{topCategory?.name || 'Other'}</strong>
              <span className="expense-stat-note">
                {topCategory ? formatCurrency(topCategory.amount) : 'No category data yet'}
              </span>
            </article>

            {projectBreakdown.length ? (
              <>
            <article className="expense-stat-card">
              <span className="expense-stat-label">Tracked projects</span>
              <strong className="expense-stat-value">{projectBreakdown.length}</strong>
              <span className="expense-stat-note">
                {projectBreakdown.length ? 'Project-tagged expense groups' : 'Start adding project names to expenses'}
              </span>
            </article>

            <article className="expense-stat-card">
              <span className="expense-stat-label">Top project</span>
              <strong className="expense-stat-value">{topProject?.name || 'No project yet'}</strong>
              <span className="expense-stat-note">
                {topProject ? `${formatCurrency(topProject.amount)} across ${topProject.count} expense${topProject.count === 1 ? '' : 's'}` : 'No project-tagged expenses yet'}
              </span>
            </article>
              </>
            ) : null}
          </section>

          <details className="form-details">
            <summary>{projectBreakdown.length ? 'Explore category and project analysis' : 'Explore category analysis'}</summary>
          <section className="expense-panel expense-allocation-panel">
            <div className="expense-panel-header">
              <div>
                <p className="expense-panel-label">Expense Allocation</p>
                <h2 className="expense-panel-title">How expenses in this duration are distributed</h2>
              </div>
            </div>

            <div className="expense-allocation-grid">
              <article className="expense-panel expense-chart-panel expense-panel-nested">
                <div className="expense-panel-header">
                  <div>
                    <p className="expense-panel-label">Allocation</p>
                    <h3 className="expense-panel-title">Expense split by category</h3>
                  </div>
                </div>

                <div className="expense-chart-wrap">
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={categoryBreakdown}
                        dataKey="amount"
                        nameKey="name"
                        innerRadius={68}
                        outerRadius={98}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {categoryBreakdown.map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ExpenseChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="expense-chart-center">
                    <span>Total</span>
                    <strong>{formatCurrency(totalSpent)}</strong>
                  </div>
                </div>
              </article>

              <article className="expense-panel expense-panel-nested">
                <div className="expense-panel-header">
                  <div>
                    <p className="expense-panel-label">Breakdown</p>
                    <h3 className="expense-panel-title">Where most of it goes</h3>
                  </div>
                </div>

                <div className="expense-breakdown-list">
                  {categoryBreakdown.map((item) => (
                    <div key={item.key} className="expense-breakdown-item">
                      <div className="expense-breakdown-main">
                        <span className="expense-breakdown-dot" style={{ backgroundColor: item.color }} />
                        <div>
                          <strong>{item.name}</strong>
                          <span>{totalSpent ? `${Math.round((item.amount / totalSpent) * 100)}% of total` : '0%'}</span>
                        </div>
                      </div>
                      <strong>{formatCurrency(item.amount)}</strong>
                    </div>
                  ))}
                </div>
              </article>
            </div>
          </section>

          {projectBreakdown.length ? (
            <section className="expense-panel expense-project-panel">
              <div className="expense-panel-header">
                <div>
                  <p className="expense-panel-label">Projects</p>
                  <h2 className="expense-panel-title">Project-wise expense allocation</h2>
                </div>
              </div>

              <div className="expense-project-grid">
                <div className="expense-chart-wrap">
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={projectBreakdown}
                        dataKey="amount"
                        nameKey="name"
                        innerRadius={68}
                        outerRadius={98}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {projectBreakdown.map((entry, index) => (
                          <Cell key={entry.key} fill={getExpenseChartColor(index)} />
                        ))}
                      </Pie>
                      <Tooltip content={<ExpenseChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="expense-chart-center">
                    <span>Projects</span>
                    <strong>{formatCurrency(totalSpent)}</strong>
                  </div>
                </div>

                <div className="expense-project-list">
                  {projectBreakdown.map((project) => (
                    <article key={project.key} className="expense-project-item">
                      <div>
                        <strong>{project.name}</strong>
                        <span>{project.count} expense{project.count === 1 ? '' : 's'} linked</span>
                      </div>
                      <div className="expense-project-item-amounts">
                        <strong>{formatCurrency(project.amount)}</strong>
                        <span>{totalSpent ? `${Math.round((project.amount / totalSpent) * 100)}% of total spend` : '0% of total spend'}</span>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </section>
          ) : null}

          {projectBreakdown.length ? (
            <section className="expense-panel expense-project-drilldown-panel">
              <div className="expense-panel-header">
                <div>
                  <p className="expense-panel-label">Project Drill Down</p>
                  <h2 className="expense-panel-title">Category split within a project</h2>
                </div>
              </div>

              <div className="expense-category-filters">
                {projectBreakdown.map((project) => (
                  <button
                    key={project.key}
                    type="button"
                    className={`expense-category-filter ${activeProject?.key === project.key ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedProjectValue(project.key);
                      setSelectedProjectCategoryValue('');
                    }}
                  >
                    {project.name}
                  </button>
                ))}
              </div>

              <div className="expense-subcategory-grid">
                <div className="expense-chart-wrap">
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={projectCategoryBreakdown}
                        dataKey="amount"
                        nameKey="name"
                        innerRadius={68}
                        outerRadius={98}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {projectCategoryBreakdown.map((entry) => (
                          <Cell key={`${activeProjectValue}:${entry.key}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ExpenseChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="expense-chart-center">
                    <span>{activeProject?.name || 'Project'}</span>
                    <strong>{formatCurrency(activeProjectTotal)}</strong>
                  </div>
                </div>

                <div className="expense-breakdown-list">
                  {projectCategoryBreakdown.map((item) => (
                    <div key={`${activeProjectValue}:${item.key}`} className="expense-breakdown-item">
                      <div className="expense-breakdown-main">
                        <span className="expense-breakdown-dot" style={{ backgroundColor: item.color }} />
                        <div>
                          <strong>{item.name}</strong>
                          <span>{activeProjectTotal ? `${Math.round((item.amount / activeProjectTotal) * 100)}% of project` : '0%'}</span>
                        </div>
                      </div>
                      <strong>{formatCurrency(item.amount)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          ) : null}

          <section className="expense-panel expense-subcategory-panel">
            <div className="expense-panel-header">
              <div>
                <p className="expense-panel-label">Drill Down</p>
                <h2 className="expense-panel-title">Subcategory split by category</h2>
              </div>
            </div>

            <div className="expense-category-filters">
              {categoryBreakdown.map((category) => (
                <button
                  key={category.key}
                  type="button"
                  className={`expense-category-filter ${activeCategory?.key === category.key ? 'active' : ''}`}
                  style={
                    activeCategory?.key === category.key
                      ? { backgroundColor: `${category.color}15`, color: category.color, borderColor: `${category.color}50` }
                      : {}
                  }
                  onClick={() => setSelectedCategoryValue(category.key)}
                >
                  {category.name}
                </button>
              ))}
            </div>

            {activeCategory ? (
              <div className="expense-subcategory-grid">
                <div className="expense-chart-wrap">
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={subcategoryBreakdown}
                        dataKey="amount"
                        nameKey="name"
                        innerRadius={68}
                        outerRadius={98}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {subcategoryBreakdown.map((entry) => (
                          <Cell key={`${activeCategory.key}:${entry.key}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ExpenseChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="expense-chart-center">
                    <span>{activeCategory.name}</span>
                    <strong>{formatCurrency(activeCategoryTotal)}</strong>
                  </div>
                </div>

                <div className="expense-breakdown-list">
                  {subcategoryBreakdown.map((item) => (
                    <div key={`${activeCategory.key}:${item.key}`} className="expense-breakdown-item">
                      <div className="expense-breakdown-main">
                        <span className="expense-breakdown-dot" style={{ backgroundColor: item.color }} />
                        <div>
                          <strong>{item.name}</strong>
                          <span>{activeCategoryTotal ? `${Math.round((item.amount / activeCategoryTotal) * 100)}% of category` : '0%'}</span>
                        </div>
                      </div>
                      <strong>{formatCurrency(item.amount)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {projectCategoryBreakdown.length ? (
            <section className="expense-panel expense-subcategory-panel">
              <div className="expense-panel-header">
                <div>
                  <p className="expense-panel-label">Project Drill Down</p>
                  <h2 className="expense-panel-title">Subcategory split within project category</h2>
                </div>
              </div>

              <div className="expense-category-filters">
                {projectCategoryBreakdown.map((category) => (
                  <button
                    key={`${activeProjectValue}:${category.key}`}
                    type="button"
                    className={`expense-category-filter ${activeProjectCategory?.key === category.key ? 'active' : ''}`}
                    style={
                      activeProjectCategory?.key === category.key
                        ? { backgroundColor: `${category.color}15`, color: category.color, borderColor: `${category.color}50` }
                        : {}
                    }
                    onClick={() => setSelectedProjectCategoryValue(category.key)}
                  >
                    {category.name}
                  </button>
                ))}
              </div>

              {activeProjectCategory ? (
                <div className="expense-subcategory-grid">
                  <div className="expense-chart-wrap">
                    <ResponsiveContainer width="100%" height={260}>
                      <PieChart>
                        <Pie
                          data={projectSubcategoryBreakdown}
                          dataKey="amount"
                          nameKey="name"
                          innerRadius={68}
                          outerRadius={98}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {projectSubcategoryBreakdown.map((entry) => (
                            <Cell key={`${activeProjectValue}:${activeProjectCategory.key}:${entry.key}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip content={<ExpenseChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="expense-chart-center">
                      <span>{activeProjectCategory.name}</span>
                      <strong>{formatCurrency(activeProjectCategoryTotal)}</strong>
                    </div>
                  </div>

                  <div className="expense-breakdown-list">
                    {projectSubcategoryBreakdown.map((item) => (
                      <div key={`${activeProjectValue}:${activeProjectCategory.key}:${item.key}`} className="expense-breakdown-item">
                        <div className="expense-breakdown-main">
                          <span className="expense-breakdown-dot" style={{ backgroundColor: item.color }} />
                          <div>
                            <strong>{item.name}</strong>
                            <span>{activeProjectCategoryTotal ? `${Math.round((item.amount / activeProjectCategoryTotal) * 100)}% of category` : '0%'}</span>
                          </div>
                        </div>
                        <strong>{formatCurrency(item.amount)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}
          </details>

        </>
      ) : (
        <div className="expense-empty-state">
          <h2>No expenses in this duration</h2>
          <p>Choose a longer duration or another ending month, or add an expense to see your breakdown.</p>
          <Link to="/expenses/new" className="btn-primary">Add Expense</Link>
        </div>
      )}
    </div>
  );
}
