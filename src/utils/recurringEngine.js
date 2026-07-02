

import { recurringAPI } from './api';

const runningTriggers = new Set();

export async function checkAndTriggerRecurring(recurringExpenses, refreshGroupDataFn) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const activeDue = recurringExpenses.filter(rec => {
    if (rec.status !== 'active') return false;
    if (runningTriggers.has(rec.id)) return false; // Lock: prevent multiple concurrent triggers
    const nextDue = new Date(rec.next_due);
    nextDue.setHours(0, 0, 0, 0);
    return nextDue <= today;
  });

  if (activeDue.length === 0) return;

  activeDue.forEach(rec => runningTriggers.add(rec.id));

  console.log(`[RecurringEngine] Found ${activeDue.length} pending recurring expenses to trigger.`);

  for (const rec of activeDue) {
    try {
      await recurringAPI.trigger(rec.id);
      console.log(`[RecurringEngine] Successfully triggered recurring expense: ${rec.description}`);
    } catch (e) {
      console.error(`[RecurringEngine] Failed to trigger recurring expense ${rec.description}`, e);
      runningTriggers.delete(rec.id);
    }
  }

  if (refreshGroupDataFn) {
    await refreshGroupDataFn();
  }
}
