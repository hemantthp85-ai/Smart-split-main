import React from 'react';
import { formatINR } from '../utils/localStorage';
import { ArrowRight, Zap, MessageSquare } from 'lucide-react';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

export default function DebtCard({ debt, onSettleUp, currentUserName, groupName = 'SplitSmart' }) {
  const { from, to, amount } = debt;
  const isCurrentFrom    = from === currentUserName;
  const isCurrentTo      = to   === currentUserName;

  const triggerHaptic = async () => {
    if (Capacitor.isNativePlatform()) {
      try {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } catch (e) {
        console.warn('Haptics failed', e);
      }
    }
  };

  const handleWhatsAppReminder = () => {
    const toUser = debt.to_user || {};
    const upiId = toUser.upi_id || `${to.toLowerCase().replace(/\s+/g, '.')}@upi`;
    const cleanAmount = parseFloat(amount).toFixed(2);
    const text = `Hey *${from}*! 👋 Friendly reminder — you owe *₹${cleanAmount}* for *"${groupName}"* on SplitSmart.\n\nThanks! 🚀`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div
      className="card"
      style={{
        borderLeft: isCurrentTo ? '4px solid var(--positive)' : isCurrentFrom ? '4px solid var(--negative)' : '4px solid var(--border-2)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: '700', fontSize: '14px', color: 'var(--text-1)' }}>{from}</span>
            <ArrowRight size={12} style={{ color: 'var(--text-4)' }} />
            <span style={{ fontWeight: '700', fontSize: '14px', color: 'var(--text-1)' }}>{to}</span>
          </div>
          <p style={{ color: 'var(--text-3)', fontSize: '11px', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px', marginBottom: 0 }}>
            via {debt.to_user?.upi_id || `${to.toLowerCase().replace(/\s+/g, '.')}@upi`}
          </p>
        </div>

        
        <div style={{ flexShrink: 0 }}>
          <p style={{ fontWeight: '700', fontSize: '16px', letterSpacing: '-0.2px', color: isCurrentFrom ? 'var(--negative)' : isCurrentTo ? 'var(--positive)' : 'var(--text-1)', margin: 0 }}>
            {formatINR(amount)}
          </p>
        </div>
      </div>

      
      {(isCurrentFrom || isCurrentTo) && (
        <div style={{ display: 'flex', gap: '8px', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
          {isCurrentFrom && (
            <button
              onClick={async () => { await triggerHaptic(); onSettleUp(debt); }}
              className="btn btn-primary"
              style={{ flex: 1, padding: '8px 12px', fontSize: '12px' }}
            >
              <Zap size={12} fill="white" />
              Pay via UPI
            </button>
          )}
          {isCurrentTo && (
            <>
              <button
                onClick={handleWhatsAppReminder}
                className="btn btn-outline"
                style={{ flex: 1, padding: '8px 12px', fontSize: '12px' }}
              >
                <MessageSquare size={12} />
                Remind
              </button>
              <button
                onClick={async () => { await triggerHaptic(); onSettleUp(debt); }}
                className="btn btn-secondary"
                style={{ flex: 1, padding: '8px 12px', fontSize: '12px' }}
              >
                <Zap size={12} />
                Mark Settled
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
