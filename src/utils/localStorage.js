export const KEYS = {
  CURRENT_USER: 'splitsmart_current_user',
  GROUPS: 'splitsmart_groups',
  EXPENSES: 'splitsmart_expenses',
  ACTIVITY: 'splitsmart_activity',
  RECURRING: 'splitsmart_recurring',
};

const AVATAR_COLORS = [
  { bg: '#064e3b', text: '#34d399' },
  { bg: '#1e3a5f', text: '#60a5fa' },
  { bg: '#4c1d95', text: '#c4b5fd' },
  { bg: '#7c2d12', text: '#fb923c' },
  { bg: '#831843', text: '#f472b6' },
  { bg: '#1a2e05', text: '#86efac' },
  { bg: '#292524', text: '#d6d3d1' },
  { bg: '#134e4a', text: '#5eead4' },
];

export function getAvatarColor(name) {
  const index = (name?.charCodeAt(0) || 0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[index];
}

export function generateId() {
  return Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
}

export function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function buildMockData() {
  const groupId = 'goa-trip-2025';
  const members = ['Rahul', 'Arun', 'Karthik', 'Priya'];

  const group = {
    id: groupId,
    name: 'Goa Trip 2025 🏖️',
    inviteCode: 'GOA25X',
    members,
    createdAt: '2025-12-20T08:00:00.000Z',
    createdBy: 'Rahul',
  };

  const expenses = [
    {
      id: 'exp-001',
      groupId,
      description: 'Beach Villa (3 nights)',
      amount: 12000,
      category: 'Rent',
      paidBy: 'Rahul',
      date: '2025-12-21',
      splitType: 'equal',
      splits: { Rahul: 3000, Arun: 3000, Karthik: 3000, Priya: 3000 },
      createdAt: '2025-12-21T10:00:00.000Z',
    },
    {
      id: 'exp-002',
      groupId,
      description: 'Scooter Rentals',
      amount: 2400,
      category: 'Travel',
      paidBy: 'Arun',
      date: '2025-12-22',
      splitType: 'shares',
      splits: { Rahul: 600, Arun: 600, Karthik: 600, Priya: 600 },
      createdAt: '2025-12-22T09:30:00.000Z',
    },
    {
      id: 'exp-003',
      groupId,
      description: 'Seafood Dinner at Thalassa',
      amount: 3600,
      category: 'Food',
      paidBy: 'Priya',
      date: '2025-12-22',
      splitType: 'percentage',
      splits: { Rahul: 1080, Arun: 720, Karthik: 900, Priya: 900 },
      createdAt: '2025-12-22T20:00:00.000Z',
    },
    {
      id: 'exp-004',
      groupId,
      description: 'Sunburn Festival Tickets',
      amount: 5000,
      category: 'Entertainment',
      paidBy: 'Karthik',
      date: '2025-12-23',
      splitType: 'exact',
      splits: { Rahul: 1500, Arun: 1000, Karthik: 1500, Priya: 1000 },
      createdAt: '2025-12-23T12:00:00.000Z',
    },
    {
      id: 'exp-005',
      groupId,
      description: 'Fuel & Tolls',
      amount: 1800,
      category: 'Travel',
      paidBy: 'Rahul',
      date: '2025-12-24',
      splitType: 'equal',
      splits: { Rahul: 450, Arun: 450, Karthik: 450, Priya: 450 },
      createdAt: '2025-12-24T08:00:00.000Z',
    },
  ];

  const activity = expenses.map((e) => ({
    id: 'act-' + e.id,
    groupId,
    type: 'expense_added',
    actor: e.paidBy,
    description: `${e.paidBy} added "${e.description}" ₹${e.amount.toLocaleString('en-IN')}`,
    timestamp: e.createdAt,
  }));

  return { group, expenses, activity };
}

export function initStorage() {
  const existing = localStorage.getItem(KEYS.GROUPS);
  if (existing) return; // already seeded

  const { group, expenses, activity } = buildMockData();

  localStorage.setItem(KEYS.GROUPS, JSON.stringify([group]));
  localStorage.setItem(KEYS.EXPENSES, JSON.stringify({ [group.id]: expenses }));
  localStorage.setItem(KEYS.ACTIVITY, JSON.stringify({ [group.id]: activity }));
  localStorage.setItem(KEYS.RECURRING, JSON.stringify({}));
}

export function getCurrentUser() {
  const raw = localStorage.getItem(KEYS.CURRENT_USER);
  return raw ? JSON.parse(raw) : null;
}

export function setCurrentUser(user) {
  localStorage.setItem(KEYS.CURRENT_USER, JSON.stringify(user));
}

export function clearCurrentUser() {
  localStorage.removeItem(KEYS.CURRENT_USER);
}

export function getGroups() {
  const raw = localStorage.getItem(KEYS.GROUPS);
  return raw ? JSON.parse(raw) : [];
}

export function saveGroups(groups) {
  localStorage.setItem(KEYS.GROUPS, JSON.stringify(groups));
}

export function getGroupById(groupId) {
  return getGroups().find((g) => g.id === groupId) || null;
}

export function getGroupByInviteCode(code) {
  return getGroups().find((g) => g.inviteCode === code.toUpperCase()) || null;
}

export function saveGroup(group) {
  const groups = getGroups();
  const idx = groups.findIndex((g) => g.id === group.id);
  if (idx >= 0) {
    groups[idx] = group;
  } else {
    groups.push(group);
  }
  saveGroups(groups);
}

export function getAllExpenses() {
  const raw = localStorage.getItem(KEYS.EXPENSES);
  return raw ? JSON.parse(raw) : {};
}

export function getExpensesForGroup(groupId) {
  const all = getAllExpenses();
  return all[groupId] || [];
}

export function saveExpensesForGroup(groupId, expenses) {
  const all = getAllExpenses();
  all[groupId] = expenses;
  localStorage.setItem(KEYS.EXPENSES, JSON.stringify(all));
}

export function addExpenseToGroup(groupId, expense) {
  const expenses = getExpensesForGroup(groupId);
  expenses.push(expense);
  saveExpensesForGroup(groupId, expenses);
}

export function getActivityForGroup(groupId) {
  const raw = localStorage.getItem(KEYS.ACTIVITY);
  const all = raw ? JSON.parse(raw) : {};
  return all[groupId] || [];
}

export function addActivityItem(groupId, item) {
  const raw = localStorage.getItem(KEYS.ACTIVITY);
  const all = raw ? JSON.parse(raw) : {};
  if (!all[groupId]) all[groupId] = [];
  all[groupId].unshift(item); // newest first
  localStorage.setItem(KEYS.ACTIVITY, JSON.stringify(all));
}

export function getRecurringForGroup(groupId) {
  const raw = localStorage.getItem(KEYS.RECURRING);
  const all = raw ? JSON.parse(raw) : {};
  return all[groupId] || [];
}

export function saveRecurringForGroup(groupId, items) {
  const raw = localStorage.getItem(KEYS.RECURRING);
  const all = raw ? JSON.parse(raw) : {};
  all[groupId] = items;
  localStorage.setItem(KEYS.RECURRING, JSON.stringify(all));
}

export function addRecurringToGroup(groupId, item) {
  const items = getRecurringForGroup(groupId);
  items.push(item);
  saveRecurringForGroup(groupId, items);
}

export const CATEGORIES = [
  { value: 'Food', emoji: '🍕', label: 'Food' },
  { value: 'Travel', emoji: '✈️', label: 'Travel' },
  { value: 'Rent', emoji: '🏠', label: 'Rent' },
  { value: 'Utilities', emoji: '💡', label: 'Utilities' },
  { value: 'Entertainment', emoji: '🎬', label: 'Entertainment' },
  { value: 'Other', emoji: '📦', label: 'Other' },
];

export function getCategoryEmoji(category) {
  return CATEGORIES.find((c) => c.value === category)?.emoji || '📦';
}

export function formatINR(amount) {
  return `₹${Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function getNextDueDate(frequency, fromDate = new Date()) {
  const d = new Date(fromDate);
  if (frequency === 'Weekly') d.setDate(d.getDate() + 7);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString();
}
