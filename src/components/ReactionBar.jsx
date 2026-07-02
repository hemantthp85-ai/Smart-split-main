import React, { useState, useCallback } from 'react';
import { Smile } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

const EMOJIS = ['😂', '💀', '🔥', '❤️', '😮', '🤑'];


export default function ReactionBar({ reactions = {}, currentUserId, onReact, disabled = false }) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const haptic = useCallback(async () => {
    if (Capacitor.isNativePlatform()) {
      try { await Haptics.impact({ style: ImpactStyle.Light }); } catch (_) {}
    }
  }, []);

  const handleReact = async (emoji) => {
    if (disabled) return;
    await haptic();
    onReact(emoji);
    setPickerOpen(false);
  };

  const activeReactions = Object.entries(reactions).filter(([, users]) => users.length > 0);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '4px',
        marginTop: '8px',
        position: 'relative',
      }}
    >
      
      {activeReactions.map(([emoji, users]) => {
        const mine = users.includes(currentUserId);
        return (
          <button
            key={emoji}
            onClick={() => handleReact(emoji)}
            disabled={disabled}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              padding: '3px 8px',
              borderRadius: '20px',
              border: mine ? '1.5px solid var(--brand)' : '1.5px solid var(--border)',
              background: mine ? 'var(--brand-light)' : 'var(--surface-2)',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: '600',
              color: mine ? 'var(--brand)' : 'var(--text-2)',
              transition: 'all 0.15s ease',
              transform: 'scale(1)',
            }}
            onMouseDown={e => { e.currentTarget.style.transform = 'scale(0.92)'; }}
            onMouseUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
            onTouchStart={e => { e.currentTarget.style.transform = 'scale(0.92)'; }}
            onTouchEnd={e => { e.currentTarget.style.transform = 'scale(1)'; }}
          >
            <span style={{ fontSize: '14px', lineHeight: 1 }}>{emoji}</span>
            <span style={{ fontSize: '11px' }}>{users.length}</span>
          </button>
        );
      })}

      
      <button
        onClick={() => setPickerOpen(v => !v)}
        disabled={disabled}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '3px',
          padding: '3px 8px',
          borderRadius: '20px',
          border: '1.5px dashed var(--border)',
          background: pickerOpen ? 'var(--surface-2)' : 'transparent',
          cursor: 'pointer',
          color: 'var(--text-3)',
          transition: 'all 0.15s ease',
          fontSize: '12px',
        }}
      >
        <Smile size={13} />
        <span>+</span>
      </button>

      
      {pickerOpen && (
        <div
          style={{
            position: 'absolute',
            bottom: '100%',
            left: 0,
            zIndex: 50,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: '16px',
            padding: '10px 12px',
            display: 'flex',
            gap: '6px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.18)',
            marginBottom: '6px',
            animation: 'fadeUp 0.18s ease',
          }}
        >
          {EMOJIS.map(emoji => (
            <button
              key={emoji}
              onClick={() => handleReact(emoji)}
              style={{
                fontSize: '22px',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '4px',
                borderRadius: '10px',
                transition: 'transform 0.12s ease',
                lineHeight: 1,
              }}
              onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.25)'; }}
              onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
              onTouchStart={e => { e.currentTarget.style.transform = 'scale(1.25)'; }}
              onTouchEnd={e => { e.currentTarget.style.transform = 'scale(1)'; }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
