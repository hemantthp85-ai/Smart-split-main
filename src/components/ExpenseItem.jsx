import React from 'react';
import { getCategoryEmoji, formatINR, formatDate } from '../utils/localStorage';
import ReactionBar from './ReactionBar';

const CAT_COLORS = {
  Food:          { bg: '#FEF3C7', text: '#D97706' },
  Travel:        { bg: '#E0F2FE', text: '#0284C7' },
  Rent:          { bg: '#EEF2FF', text: '#4F46E5' },
  Utilities:     { bg: '#CCFBF1', text: '#0D9488' },
  Entertainment: { bg: '#FCE7F3', text: '#DB2777' },
  Other:         { bg: '#F3F4F6', text: '#4B5563' },
};


export default function ExpenseItem({ expense, currentUser, currentUserId, onReact, reactPending }) {
  const isSettlement = expense.isSettlement;

  const getShare = () => {
    if (!expense.splits) return 0;
    if (Array.isArray(expense.splits)) {
      const split = expense.splits.find(s => s.name === currentUser);
      return split ? split.amount : 0;
    }
    return expense.splits[currentUser] || 0;
  };

  const userShare = getShare();
  const userPaid  = expense.paidBy === currentUser;
  const emoji     = isSettlement ? '✅' : getCategoryEmoji(expense.category);
  const catStyle  = CAT_COLORS[expense.category] || CAT_COLORS.Other;

  return (
    <div className="list-item" style={{ width: '100%', flexDirection: 'column', alignItems: 'stretch', gap: 0 }}>
      
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', width: '100%' }}>
        
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '18px',
            flexShrink: 0,
            ...(isSettlement
              ? { background: '#D1FAE5', color: '#047857' }
              : { background: catStyle.bg, color: catStyle.text }
            )
          }}
        >
          {emoji}
        </div>

        
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ color: 'var(--text-1)', fontWeight: '600', fontSize: '16px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
            {expense.description}
          </p>
          <p style={{ color: 'var(--text-3)', fontSize: '12px', marginTop: '2px', marginBottom: 0 }}>
            <span style={{ fontWeight: '500', color: 'var(--text-2)' }}>{expense.paidBy} paid</span>
            <span style={{ color: 'var(--border-2)', margin: '0 6px' }}>·</span>
            <span>{formatDate(expense.date)}</span>
          </p>
        </div>

        
        <div style={{ flexShrink: 0, textAlign: 'right' }}>
          <p style={{ color: 'var(--text-1)', fontWeight: '700', fontSize: '16px', margin: 0 }}>
            {formatINR(expense.amount)}
          </p>
          {!isSettlement && (
            <p style={{ fontSize: '12px', marginTop: '2px', fontWeight: '700', color: userPaid ? 'var(--positive)' : userShare > 0 ? 'var(--negative)' : 'var(--text-4)', margin: 0 }}>
              {userPaid ? 'you paid' : userShare > 0 ? `you owe ${formatINR(userShare)}` : 'not involved'}
            </p>
          )}
        </div>
      </div>

      
      {!isSettlement && onReact && (
        <ReactionBar
          reactions={expense.reactions || {}}
          currentUserId={currentUserId}
          onReact={onReact}
          disabled={reactPending}
        />
      )}
    </div>
  );
}

