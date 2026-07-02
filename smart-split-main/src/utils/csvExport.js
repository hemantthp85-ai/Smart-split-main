

import { getCategoryEmoji, formatDate } from './localStorage';


function toCSV(headers, rows) {
  const escape = (val) => {
    const str = String(val ?? '');
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };

  const headerRow = headers.map(escape).join(',');
  const dataRows = rows.map((row) => headers.map((h) => escape(row[h])).join(','));
  return [headerRow, ...dataRows].join('\n');
}

import { saveOrShareFile } from './fileSaver';


function downloadCSV(csvContent, filename) {
  saveOrShareFile(csvContent, filename, 'text/csv', false);
}


export function exportGroupExpenses(group, expenses) {
  const headers = ['Date', 'Description', 'Category', 'Amount (₹)', 'Paid By', 'Split Type'];
  const rows = expenses.map((e) => ({
    'Date': formatDate(e.date),
    'Description': e.description,
    'Category': `${getCategoryEmoji(e.category)} ${e.category}`,
    'Amount (₹)': e.amount,
    'Paid By': e.paidBy,
    'Split Type': e.splitType,
  }));

  const csv = toCSV(headers, rows);
  const filename = `${group.name.replace(/[^a-z0-9]/gi, '_')}_expenses_${new Date().toISOString().slice(0, 10)}.csv`;
  downloadCSV(csv, filename);
}


export function exportAllExpenses(groups, allExpenses) {
  const headers = ['Group', 'Date', 'Description', 'Category', 'Amount (₹)', 'Paid By', 'Split Type'];
  const rows = [];

  for (const group of groups) {
    const expenses = allExpenses[group.id] || [];
    for (const e of expenses) {
      rows.push({
        'Group': group.name,
        'Date': formatDate(e.date),
        'Description': e.description,
        'Category': `${getCategoryEmoji(e.category)} ${e.category}`,
        'Amount (₹)': e.amount,
        'Paid By': e.paidBy,
        'Split Type': e.splitType,
      });
    }
  }

  const csv = toCSV(headers, rows);
  const filename = `balanceiq_all_expenses_${new Date().toISOString().slice(0, 10)}.csv`;
  downloadCSV(csv, filename);
}
