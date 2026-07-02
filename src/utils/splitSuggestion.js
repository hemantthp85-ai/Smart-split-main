

export function suggestSplit(expenses, category, groupId, members) {
  if (!expenses || expenses.length === 0 || !category || !groupId) return null;

  const recent = expenses
    .filter(e => e.category === category && e.group_id === groupId && !e.isSettlement)
    .slice(0, 5); // expenses are sorted newest first

  if (recent.length === 0) return null;

  const splitTypes = recent.map(e => e.split_type);
  const uniqueTypes = [...new Set(splitTypes)];

  if (uniqueTypes.length === 1) {
    const type = uniqueTypes[0];
    
    const firstSplits = recent[0].splits || [];
    const firstMemberIds = firstSplits.map(s => s.userId).sort().join(',');
    
    let isConsistentParticipants = true;
    for (let i = 1; i < recent.length; i++) {
      const currentSplits = recent[i].splits || [];
      const currentMemberIds = currentSplits.map(s => s.userId).sort().join(',');
      if (firstMemberIds !== currentMemberIds) {
        isConsistentParticipants = false;
        break;
      }
    }

    if (isConsistentParticipants) {
      const typeLabel = 
        type === 'equal' ? 'equally' :
        type === 'percentage' ? 'by percentage' :
        type === 'exact' ? 'by exact amounts' : 'by shares';

      return {
        split_type: type,
        splits: firstSplits,
        confidence: 'high',
        message: `💡 Suggested: Split ${typeLabel} (matches your last ${recent.length} ${category} splits)`,
      };
    }
  }

  return null;
}
