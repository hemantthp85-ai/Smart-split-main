

export function simplifyDebts(expenses) {
  const net = {};

  for (const expense of expenses) {
    const { paidBy, splits, amount } = expense;

    net[paidBy] = (net[paidBy] || 0) + amount;

    if (splits) {
      if (Array.isArray(splits)) {
        for (const split of splits) {
          const name = split.name;
          const share = Number(split.amount) || 0;
          net[name] = (net[name] || 0) - share;
        }
      } else if (typeof splits === 'object') {
        for (const [member, share] of Object.entries(splits)) {
          net[member] = (net[member] || 0) - Number(share);
        }
      }
    }
  }

  const creditors = []; // { name, amount } – amount > 0
  const debtors = [];   // { name, amount } – amount < 0 (stored as positive)

  for (const [name, balance] of Object.entries(net)) {
    const rounded = Math.round(balance * 100) / 100;
    if (rounded > 0.01) creditors.push({ name, amount: rounded });
    else if (rounded < -0.01) debtors.push({ name, amount: -rounded });
  }

  const transactions = [];

  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    const debtor = debtors[0];
    const creditor = creditors[0];

    const settlement = Math.min(debtor.amount, creditor.amount);
    const rounded = Math.round(settlement * 100) / 100;

    if (rounded > 0) {
      transactions.push({
        from: debtor.name,
        to: creditor.name,
        amount: rounded,
      });
    }

    debtor.amount = Math.round((debtor.amount - settlement) * 100) / 100;
    creditor.amount = Math.round((creditor.amount - settlement) * 100) / 100;

    if (debtor.amount < 0.01) debtors.shift();
    if (creditor.amount < 0.01) creditors.shift();
  }

  return transactions;
}


export function calculateNetBalances(expenses) {
  const net = {};

  for (const expense of expenses) {
    const { paidBy, splits, amount } = expense;
    net[paidBy] = (net[paidBy] || 0) + amount;

    if (splits) {
      if (Array.isArray(splits)) {
        for (const split of splits) {
          const name = split.name;
          const share = Number(split.amount) || 0;
          net[name] = (net[name] || 0) - share;
        }
      } else if (typeof splits === 'object') {
        for (const [member, share] of Object.entries(splits)) {
          net[member] = (net[member] || 0) - Number(share);
        }
      }
    }
  }

  return net;
}


export function getUserBalance(userName, allGroupExpenses) {
  let owed = 0;
  let owes = 0;

  for (const expenses of Object.values(allGroupExpenses)) {
    const balances = calculateNetBalances(expenses);
    const balance = balances[userName] || 0;
    if (balance > 0) owed += balance;
    else if (balance < 0) owes += -balance;
  }

  return { owed, owes, net: owed - owes };
}


export function getUserGroupBalance(userName, expenses) {
  const balances = calculateNetBalances(expenses);
  return balances[userName] || 0;
}

export function simplifyDebtsFromBalances(memberBalances) {
  const creditors = [];
  const debtors = [];

  memberBalances.forEach(m => {
    const rounded = Math.round(m.balance * 100) / 100;
    if (rounded > 0.01) {
      creditors.push({ userId: m.userId, name: m.name, upi_id: m.upi_id, amount: rounded });
    } else if (rounded < -0.01) {
      debtors.push({ userId: m.userId, name: m.name, upi_id: m.upi_id, amount: -rounded });
    }
  });

  const transactions = [];

  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    const debtor = debtors[0];
    const creditor = creditors[0];

    const settlement = Math.min(debtor.amount, creditor.amount);
    const rounded = Math.round(settlement * 100) / 100;

    if (rounded > 0.01) {
      transactions.push({
        from_user: { userId: debtor.userId, name: debtor.name, upi_id: debtor.upi_id },
        to_user: { userId: creditor.userId, name: creditor.name, upi_id: creditor.upi_id },
        amount: rounded,
        status: 'pending'
      });
    }

    debtor.amount = Math.round((debtor.amount - settlement) * 100) / 100;
    creditor.amount = Math.round((creditor.amount - settlement) * 100) / 100;

    if (debtor.amount < 0.01) debtors.shift();
    if (creditor.amount < 0.01) creditors.shift();
  }

  return transactions;
}

export function computeGroupSummary(members, expenses, completedSettlements) {
  const totalOwed = {};
  members.forEach(m => totalOwed[m.userId] = 0);

  expenses.forEach(expense => {
    if (Array.isArray(expense.splits)) {
      expense.splits.forEach(split => {
        totalOwed[split.userId] = 
          (totalOwed[split.userId] || 0) + (Number(split.amount) || 0);
      });
    } else if (expense.splits && typeof expense.splits === 'object') {
      Object.entries(expense.splits).forEach(([name, amt]) => {
        const member = members.find(m => m.name === name);
        if (member) {
          totalOwed[member.userId] = 
            (totalOwed[member.userId] || 0) + (Number(amt) || 0);
        }
      });
    }
  });

  const totalPaid = {};
  members.forEach(m => totalPaid[m.userId] = 0);
  expenses.forEach(expense => {
    const payerId = expense.paid_by?.userId || expense.paidBy;
    if (payerId) {
      let resolvedId = payerId;
      if (!payerId.startsWith('local-') && !members.some(m => m.userId === payerId)) {
        const match = members.find(m => m.name === payerId);
        if (match) resolvedId = match.userId;
      }
      totalPaid[resolvedId] = 
        (totalPaid[resolvedId] || 0) + (Number(expense.amount) || 0);
    }
  });

  completedSettlements.forEach(s => {
    const fromId = s.from_user?.userId || s.from;
    const toId = s.to_user?.userId || s.to;
    if (fromId && toId) {
      totalPaid[fromId] = (totalPaid[fromId] || 0) + (Number(s.amount) || 0);
      totalPaid[toId] = (totalPaid[toId] || 0) - (Number(s.amount) || 0);
    }
  });

  const memberBalances = members.map(m => {
    const paid = totalPaid[m.userId] || 0;
    const owed = totalOwed[m.userId] || 0;
    const balance = paid - owed;
    
    const expensesPaid = expenses.filter(e => {
      const payerId = e.paid_by?.userId || e.paidBy;
      return payerId === m.userId || (payerId === m.name);
    }).map(e => ({
      description: e.description,
      amount: Number(e.amount) || 0
    }));

    return {
      ...m,
      totalPaid: Math.round(paid * 100) / 100,
      totalOwed: Math.round(owed * 100) / 100,
      balance: Math.round(balance * 100) / 100,
      status: balance > 0.5 ? 'receives' 
             : balance < -0.5 ? 'owes' 
             : 'settled',
      expenses_paid: expensesPaid
    };
  });

  const settlementSteps = simplifyDebtsFromBalances(memberBalances);

  const grandTotal = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const byCategory = {};
  expenses.forEach(e => {
    const cat = e.category || 'Other';
    byCategory[cat] = (byCategory[cat] || 0) + (Number(e.amount) || 0);
  });

  return {
    grandTotal: Math.round(grandTotal * 100) / 100,
    memberCount: members.length,
    memberBalances,
    settlementSteps,
    byCategory,
    expenseCount: expenses.length,
  };
}
