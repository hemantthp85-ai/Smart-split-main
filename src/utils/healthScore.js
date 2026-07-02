

export function computeGroupHealth(group, expenses, debts, recurringExpenses) {
  if (!group) return { score: 100, label: 'Healthy', color: 'green' };

  let score = 100;
  const now = new Date();
  
  const pendingDebtsCount = debts ? debts.length : 0;
  score -= (pendingDebtsCount * 10);

  const members = group.members || [];
  const allHasUpi = members.length > 0 && members.every(m => m.upi_id && m.upi_id.includes('@'));
  if (allHasUpi) {
    score += 5;
  }

  const gRecurring = recurringExpenses ? recurringExpenses.filter(r => r.group_id === group.id && r.status === 'active') : [];
  const hasOverdue = gRecurring.some(r => {
    if (!r.next_due) return false;
    const due = new Date(r.next_due);
    due.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return due <= today;
  });

  if (gRecurring.length > 0 && !hasOverdue) {
    score += 5;
  }

  const finalScore = Math.max(0, Math.min(100, score));

  let label = 'Healthy';
  let color = 'green';

  if (finalScore < 50) {
    label = 'Critical';
    color = 'red';
  } else if (finalScore < 80) {
    label = 'Needs Attention';
    color = 'amber';
  }

  return {
    score: finalScore,
    label,
    color
  };
}
