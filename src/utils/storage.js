const STORAGE_KEYS = {
  INVESTMENTS: 'myMoney_investments',
  FAMILY_MEMBERS: 'myMoney_family_members',
  GOALS: 'myMoney_goals',
  LOANS: 'myMoney_loans',
  CASH: 'myMoney_cash',
  CASH_HISTORY: 'myMoney_cash_history',
  NET_WORTH_SNAPSHOTS: 'myMoney_net_worth_snapshots',
  EXPENSES: 'myMoney_expenses',
  EXPENSE_PAYERS: 'myMoney_expense_payers',
  EXPENSE_PROJECTS: 'myMoney_expense_projects',
  EXPENSE_CATEGORIES: 'myMoney_expense_categories',
  EXPENSE_SUBCATEGORIES: 'myMoney_expense_subcategories',
  EXPENSE_TYPES: 'myMoney_expense_types',
  EXPENSE_BUDGETS: 'myMoney_expense_budgets',
  RECURRING_ENTRIES: 'myMoney_recurring_entries',
  REMINDERS: 'myMoney_reminders',
  APP_SETTINGS: 'myMoney_app_settings',
  AI_REPORTS: 'myMoney_ai_reports',
  SWING_TRADES: 'myMoney_swing_trades',
  CALENDAR_EVENTS: 'myMoney_calendar_events',
  RETIREMENT_PLAN: 'myMoney_retirement_plan',
  INCOME_PLAN: 'myMoney_income_plan',
};

// Keys that hold household data mirrored from Firestore. Cleared on sign-out so the next
// account on a shared device never starts from the previous household's data. The
// planner assumptions are excluded because they exist only in localStorage today.
const HOUSEHOLD_STORAGE_KEYS = Object.entries(STORAGE_KEYS)
  .filter(([name]) => name !== 'RETIREMENT_PLAN' && name !== 'INCOME_PLAN')
  .map(([, key]) => key);

export function clearPersistedHouseholdData() {
  HOUSEHOLD_STORAGE_KEYS.forEach((key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage unavailable; nothing to clear.
    }
  });
}

export function loadInvestments() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.INVESTMENTS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveInvestments(investments) {
  localStorage.setItem(STORAGE_KEYS.INVESTMENTS, JSON.stringify(investments));
}

export function loadSwingTrades() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.SWING_TRADES);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveSwingTrades(swingTrades) {
  try {
    localStorage.setItem(STORAGE_KEYS.SWING_TRADES, JSON.stringify(swingTrades));
  } catch {
    // ignore
  }
}

export function loadFamilyMembers() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.FAMILY_MEMBERS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveFamilyMembers(familyMembers) {
  try {
    localStorage.setItem(STORAGE_KEYS.FAMILY_MEMBERS, JSON.stringify(familyMembers));
  } catch {
    // ignore
  }
}

export function loadGoals() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.GOALS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveGoals(goals) {
  localStorage.setItem(STORAGE_KEYS.GOALS, JSON.stringify(goals));
}

export function loadLoans() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.LOANS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveLoans(loans) {
  localStorage.setItem(STORAGE_KEYS.LOANS, JSON.stringify(loans));
}

export function loadCash() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.CASH);
    return data ? Number(JSON.parse(data)) : 0;
  } catch {
    return 0;
  }
}

export function saveCash(amount) {
  try {
    localStorage.setItem(STORAGE_KEYS.CASH, JSON.stringify(Number(amount) || 0));
  } catch {
    // ignore
  }
}

export function loadIncomePlan(ownerUid) {
  if (!ownerUid) return null;
  try {
    const data = localStorage.getItem(`${STORAGE_KEYS.INCOME_PLAN}_${ownerUid}`);
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

export function saveIncomePlan(ownerUid, plan) {
  if (!ownerUid) return;
  try {
    localStorage.setItem(`${STORAGE_KEYS.INCOME_PLAN}_${ownerUid}`, JSON.stringify(plan));
  } catch {
    // Keep the planner usable when browser storage is unavailable.
  }
}

export function loadCashHistory() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.CASH_HISTORY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveCashHistory(history) {
  try {
    localStorage.setItem(STORAGE_KEYS.CASH_HISTORY, JSON.stringify(history));
  } catch {
    // ignore
  }
}

export function loadNetWorthSnapshots() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.NET_WORTH_SNAPSHOTS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveNetWorthSnapshots(snapshots) {
  try {
    localStorage.setItem(STORAGE_KEYS.NET_WORTH_SNAPSHOTS, JSON.stringify(snapshots));
  } catch {
    // ignore
  }
}

export function loadExpenses() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.EXPENSES);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveExpenses(expenses) {
  try {
    localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(expenses));
  } catch {
    // ignore
  }
}

export function loadExpensePayers() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.EXPENSE_PAYERS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveExpensePayers(payers) {
  try {
    localStorage.setItem(STORAGE_KEYS.EXPENSE_PAYERS, JSON.stringify(payers));
  } catch {
    // ignore
  }
}

export function loadExpenseProjects() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.EXPENSE_PROJECTS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveExpenseProjects(projects) {
  try {
    localStorage.setItem(STORAGE_KEYS.EXPENSE_PROJECTS, JSON.stringify(projects));
  } catch {
    // ignore
  }
}

export function loadExpenseCategories() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.EXPENSE_CATEGORIES);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveExpenseCategories(categories) {
  try {
    localStorage.setItem(STORAGE_KEYS.EXPENSE_CATEGORIES, JSON.stringify(categories));
  } catch {
    // ignore
  }
}

export function loadExpenseSubcategories() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.EXPENSE_SUBCATEGORIES);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveExpenseSubcategories(subcategories) {
  try {
    localStorage.setItem(STORAGE_KEYS.EXPENSE_SUBCATEGORIES, JSON.stringify(subcategories));
  } catch {
    // ignore
  }
}

export function loadExpenseTypes() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.EXPENSE_TYPES);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveExpenseTypes(expenseTypes) {
  try {
    localStorage.setItem(STORAGE_KEYS.EXPENSE_TYPES, JSON.stringify(expenseTypes));
  } catch {
    // ignore
  }
}

export function loadExpenseBudgets() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.EXPENSE_BUDGETS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveExpenseBudgets(expenseBudgets) {
  try {
    localStorage.setItem(STORAGE_KEYS.EXPENSE_BUDGETS, JSON.stringify(expenseBudgets));
  } catch {
    // ignore
  }
}

export function loadRecurringEntries() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.RECURRING_ENTRIES);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveRecurringEntries(recurringEntries) {
  try {
    localStorage.setItem(STORAGE_KEYS.RECURRING_ENTRIES, JSON.stringify(recurringEntries));
  } catch {
    // ignore
  }
}

export function loadReminders() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.REMINDERS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveReminders(reminders) {
  try {
    localStorage.setItem(STORAGE_KEYS.REMINDERS, JSON.stringify(reminders));
  } catch {
    // ignore
  }
}

export function loadAppSettings() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.APP_SETTINGS);
    return data ? JSON.parse(data) : {};
  } catch {
    return {};
  }
}

export function saveAppSettings(appSettings) {
  try {
    localStorage.setItem(STORAGE_KEYS.APP_SETTINGS, JSON.stringify(appSettings));
  } catch {
    // ignore
  }
}

export function loadCalendarEvents() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.CALENDAR_EVENTS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveCalendarEvents(events) {
  try {
    localStorage.setItem(STORAGE_KEYS.CALENDAR_EVENTS, JSON.stringify(events));
  } catch {
    // ignore
  }
}

export function loadRetirementPlan() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.RETIREMENT_PLAN);
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

export function saveRetirementPlan(plan) {
  try {
    localStorage.setItem(STORAGE_KEYS.RETIREMENT_PLAN, JSON.stringify(plan));
  } catch {
    // ignore
  }
}

export function loadAiReports() {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.AI_REPORTS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveAiReports(aiReports) {
  try {
    localStorage.setItem(STORAGE_KEYS.AI_REPORTS, JSON.stringify(aiReports));
  } catch {
    // ignore
  }
}
