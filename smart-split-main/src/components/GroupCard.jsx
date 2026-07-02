import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { getAvatarColor, formatINR } from '../utils/localStorage';
import { useApp } from '../context/AppContext';

export default function GroupCard({ group, userBalance }) {
  const navigate = useNavigate();
  const { getGroupHealthScore } = useApp();

  const isOwed   = userBalance >  0.01;
  const owes     = userBalance < -0.01;
  const settled  = !isOwed && !owes;

  const emoji    = group.name.match(/[\u{1F300}-\u{1FFFF}]/u)?.[0] || null;
  const initial  = group.name.replace(/[\u{1F300}-\u{1FFFF}]/gu, '').trim().charAt(0) || '?';

  const health = getGroupHealthScore(group.id);

  const healthDot = 
    health.color === 'green' ? '🟢' :
    health.color === 'amber' ? '🟡' : '🔴';

  return (
    <button
      onClick={() => navigate(`/group/${group.id}`)}
      className="card"
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        textAlign: 'left',
        borderLeft: isOwed ? '4px solid var(--positive)' : owes ? '4px solid var(--negative)' : '4px solid var(--border-2)',
        cursor: 'pointer',
      }}
    >
      
      <div
        style={{
          width: '48px',
          height: '48px',
          borderRadius: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          fontSize: '20px',
          fontWeight: '900',
          background: 'rgba(5,150,105,0.08)',
          border: '1px solid rgba(5,150,105,0.2)',
        }}
      >
        {emoji || <span style={{ color: 'var(--brand)', fontWeight: '900' }}>{initial}</span>}
      </div>

      
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <p style={{ color: 'var(--text-1)', fontWeight: '700', fontSize: '15px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
            {group.name}
          </p>
          <span className="badge badge-gray" style={{ fontSize: '10px', gap: '2px', padding: '2px 6px' }}>
            {healthDot} {health.score}
          </span>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px' }}>
          
          <div className="avatar-stack">
            {group.members.slice(0, 4).map((memberObj, i) => {
              const name   = typeof memberObj === 'string' ? memberObj : memberObj?.name || 'User';
              const colors = getAvatarColor(name);
              return (
                <div
                  key={typeof memberObj === 'string' ? memberObj : memberObj?.userId || i}
                  className="avatar avatar-sm"
                  style={{
                    backgroundColor: colors.bg,
                    color: colors.text,
                    marginLeft: i > 0 ? -8 : 0,
                    zIndex: 4 - i,
                  }}
                  title={name}
                >
                  {name.charAt(0)}
                </div>
              );
            })}
            {group.members.length > 4 && (
              <div
                className="avatar avatar-sm"
                style={{
                  background: 'rgba(0,0,0,0.05)',
                  color: 'rgba(0,0,0,0.4)',
                  marginLeft: -8,
                  zIndex: 0,
                }}
              >
                +{group.members.length - 4}
              </div>
            )}
          </div>
          <span style={{ color: 'var(--text-3)', fontSize: '12px' }}>{group.members.length} members</span>
        </div>
      </div>

      
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
        {settled ? (
          <span className="badge badge-green">Settled ✓</span>
        ) : isOwed ? (
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '9px', color: 'var(--positive)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.5px', margin: 0 }}>get back</p>
            <p style={{ color: 'var(--positive)', fontWeight: '800', fontSize: '14px', margin: 0 }}>{formatINR(userBalance)}</p>
          </div>
        ) : (
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '9px', color: 'var(--negative)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.5px', margin: 0 }}>you owe</p>
            <p style={{ color: 'var(--negative)', fontWeight: '800', fontSize: '14px', margin: 0 }}>{formatINR(-userBalance)}</p>
          </div>
        )}
        <ChevronRight size={14} style={{ color: 'var(--text-4)' }} />
      </div>
    </button>
  );
}
