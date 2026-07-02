import React from 'react';
import { MessageSquare, Clock, AlertTriangle } from 'lucide-react';
import { formatINR, getDaysPending, sendWhatsAppNudge } from '../utils/nudgeHelper';


export default function NudgeCard({ debt, groupName, compact = false }) {
  const days = debt.days_pending != null ? debt.days_pending : getDaysPending(debt.created_at);
  const fromName = (debt.from_user && debt.from_user.name) ? debt.from_user.name : (debt.from || 'Someone');
  const toName   = (debt.to_user && debt.to_user.name)   ? debt.to_user.name   : (debt.to   || 'You');
  const amount   = formatINR(debt.amount);

  const urgencyColor = days >= 30 ? 'var(--negative)' : days >= 14 ? '#F59E0B' : '#F97316';
  const urgencyLabel = days >= 30 ? 'Overdue' : days >= 14 ? 'Very late' : 'Overdue';

  const handleNudge = () => sendWhatsAppNudge(debt, groupName);

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, rgba(248, 113, 113, 0.06), rgba(249, 115, 22, 0.04))',
        border: '1px solid rgba(249, 115, 22, 0.3)',
        borderLeft: '4px solid ' + urgencyColor,
        borderRadius: compact ? '12px' : '16px',
        padding: compact ? '12px 14px' : '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '10px',
            background: 'rgba(249, 115, 22, 0.12)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <AlertTriangle size={16} color={urgencyColor} />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-1)' }}>
              {fromName}
            </span>
            <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>owes</span>
            <span style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-1)' }}>
              {toName}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
            <Clock size={10} color={urgencyColor} />
            <span style={{ fontSize: '11px', color: urgencyColor, fontWeight: '600' }}>
              {urgencyLabel} · {days} day{days !== 1 ? 's' : ''} pending
            </span>
          </div>
        </div>

        <span
          style={{
            fontWeight: '800',
            fontSize: '15px',
            color: urgencyColor,
            letterSpacing: '-0.3px',
            flexShrink: 0,
          }}
        >
          {amount}
        </span>
      </div>

      
      <button
        onClick={handleNudge}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          padding: compact ? '7px 12px' : '9px 14px',
          background: 'linear-gradient(135deg, #25D366, #128C7E)',
          border: 'none',
          borderRadius: '10px',
          color: '#fff',
          fontWeight: '700',
          fontSize: '12px',
          cursor: 'pointer',
          letterSpacing: '0.02em',
          boxShadow: '0 2px 8px rgba(37, 211, 102, 0.35)',
          transition: 'transform 0.15s ease, box-shadow 0.15s ease',
        }}
        onMouseDown={e => (e.currentTarget.style.transform = 'scale(0.96)')}
        onMouseUp={e => (e.currentTarget.style.transform = 'scale(1)')}
        onTouchStart={e => (e.currentTarget.style.transform = 'scale(0.96)')}
        onTouchEnd={e => (e.currentTarget.style.transform = 'scale(1)')}
      >
        <MessageSquare size={13} fill="rgba(255,255,255,0.9)" />
        Send WhatsApp Reminder
      </button>
    </div>
  );
}
