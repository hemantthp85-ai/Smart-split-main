

export function computeInsights(expenses, groups, currentUser, recurringExpenses) {
  if (!currentUser || !expenses || expenses.length === 0) return [];

  const insights = [];
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

  const thisMonthExpenses = expenses.filter(e => new Date(e.date) >= thirtyDaysAgo && !e.isSettlement);
  const lastMonthExpenses = expenses.filter(e => {
    const d = new Date(e.date);
    return d >= sixtyDaysAgo && d < thirtyDaysAgo && !e.isSettlement;
  });

  const getCategorySpend = (expList) => {
    const spend = {};
    expList.forEach(e => {
      const cat = e.category || 'Other';
      const userSplit = e.splits?.find(s => s.userId === currentUser.id);
      const userOwes = userSplit ? userSplit.amount : (e.paid_by?.userId === currentUser.id ? e.amount / 4 : 0);
      spend[cat] = (spend[cat] || 0) + userOwes;
    });
    return spend;
  };

  const thisMonthCat = getCategorySpend(thisMonthExpenses);
  const lastMonthCat = getCategorySpend(lastMonthExpenses);

  Object.keys(thisMonthCat).forEach(cat => {
    const thisAmt = thisMonthCat[cat];
    const lastAmt = lastMonthCat[cat] || 0;
    if (lastAmt > 500 && thisAmt > lastAmt) {
      const percent = Math.round(((thisAmt - lastAmt) / lastAmt) * 100);
      if (percent >= 15) {
        insights.push({
          type: 'spending',
          title: '💡 Spending Insight',
          text: `You spent ${percent}% more on ${cat} this month vs last month (₹${Math.round(thisAmt)} vs ₹${Math.round(lastAmt)}).`,
          priority: 85
        });
      }
    }
  });

  groups.forEach(g => {
    const gExpenses = expenses.filter(e => e.group_id === g.id && !e.isSettlement);
    if (gExpenses.length > 0) {
      const totalPaid = {};
      let gTotal = 0;
      gExpenses.forEach(e => {
        const payerId = e.paid_by?.userId;
        if (payerId) {
          totalPaid[payerId] = (totalPaid[payerId] || 0) + e.amount;
          gTotal += e.amount;
        }
      });

      if (gTotal > 2000) {
        let topPayerId = null;
        let maxAmt = 0;
        Object.entries(totalPaid).forEach(([uid, amt]) => {
          if (amt > maxAmt) {
            maxAmt = amt;
            topPayerId = uid;
          }
        });

        const topPayerName = gExpenses.find(e => e.paid_by?.userId === topPayerId)?.paid_by?.name || 'Someone';
        const percent = Math.round((maxAmt / gTotal) * 100);
        if (percent >= 50) {
          insights.push({
            type: 'contributor',
            title: '🏆 Top Contributor',
            text: `${topPayerName} paid for ${percent}% of ${g.name} expenses upfront. Most generous payer this month!`,
            priority: topPayerId === currentUser.id ? 90 : 70
          });
        }
      }
    }
  });

  if (recurringExpenses && recurringExpenses.length > 0) {
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    recurringExpenses.forEach(rec => {
      if (rec.status === 'active' && rec.next_due) {
        const due = new Date(rec.next_due);
        if (due >= now && due <= sevenDaysFromNow) {
          const days = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          const dayLabel = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
          insights.push({
            type: 'recurring',
            title: '📅 Recurring Alert',
            text: `${rec.description} (₹${rec.amount}) is due ${dayLabel}. Tap to log early.`,
            priority: 95 - days // Closer due dates = higher priority
          });
        }
      }
    });
  }

  if (thisMonthExpenses.length > 0) {
    const counts = {};
    thisMonthExpenses.forEach(e => {
      counts[e.category] = (counts[e.category] || 0) + 1;
    });

    let topCat = null;
    let maxCount = 0;
    Object.entries(counts).forEach(([cat, count]) => {
      if (count > maxCount) {
        maxCount = count;
        topCat = cat;
      }
    });

    if (maxCount >= 3) {
      insights.push({
        type: 'spending',
        title: '📊 Frequent Spend',
        text: `You logged ${maxCount} items for ${topCat} this month. It's your most frequent category!`,
        priority: 60
      });
    }
  }

  return insights.sort((a, b) => b.priority - a.priority);
}
