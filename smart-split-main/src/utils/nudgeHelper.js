

export const NUDGE_THRESHOLD_DAYS = 7;


export function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}


export function getDaysPending(createdAt) {
  if (!createdAt) return 0;
  try {
    const created = new Date(createdAt);
    const now = new Date();
    const diff = now - created;
    return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
  } catch (e) {
    return 0;
  }
}


export function getStaleDebts(debts) {
  if (!debts) return [];
  return debts
    .filter((d) => {
      const days = d.days_pending != null ? d.days_pending : getDaysPending(d.created_at);
      return d.status === 'pending' && days >= NUDGE_THRESHOLD_DAYS;
    })
    .sort((a, b) => {
      const dA = a.days_pending != null ? a.days_pending : getDaysPending(a.created_at);
      const dB = b.days_pending != null ? b.days_pending : getDaysPending(b.created_at);
      return dB - dA;
    });
}


export function generateWhatsAppNudge(debt, groupName) {
  const name = groupName || 'SplitSmart';
  const fromName = (debt.from_user && debt.from_user.name) ? debt.from_user.name : (debt.from || 'Friend');
  const amount = formatINR(debt.amount);
  const days = debt.days_pending != null ? debt.days_pending : getDaysPending(debt.created_at);
  const upiId = (debt.to_user && debt.to_user.upi_id) ? debt.to_user.upi_id : 'SplitSmart';

  const message =
    'Hey *' + fromName + '*! Just a friendly reminder ' +
    'you owe *' + amount + '* for *"' + name + '"* on SplitSmart.\n\n' +
    "It's been " + days + ' day' + (days !== 1 ? 's' : '') + ' - let\'s settle up!\n\n' +
    'Pay via UPI: *' + upiId + '*';

  return 'https://wa.me/?text=' + encodeURIComponent(message);
}


export function sendWhatsAppNudge(debt, groupName) {
  const url = generateWhatsAppNudge(debt, groupName);
  window.open(url, '_blank', 'noopener,noreferrer');
}
