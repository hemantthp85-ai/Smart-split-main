import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, TrendingUp, TrendingDown, Wallet } from 'lucide-react';
import Layout from '../components/Layout';
import GroupCard from '../components/GroupCard';
import NudgeCard from '../components/NudgeCard';
import { useApp } from '../context/AppContext';
import { formatINR } from '../utils/localStorage';
import { getStaleDebts } from '../utils/nudgeHelper';

export default function Dashboard() {
  const navigate = useNavigate();
  const {
    currentUser, groups, pendingSettlements, recurringExpenses, aiOpen,
    backendNotifications, markAllNotificationsRead,
    getSimplifiedDebts,
  } = useApp();
  const [showNotifications, setShowNotifications] = useState(false);

  const globalNudgeDebts = useMemo(() => {
    const allDebts = [];
    for (const g of groups) {
      const debts = getSimplifiedDebts(g.id) || [];
      const stale = getStaleDebts(debts).filter(d => d.to_user?.userId === currentUser?.id);
      stale.forEach(d => allDebts.push({ ...d, _groupName: g.name }));
    }
    return allDebts;
  }, [groups, getSimplifiedDebts, currentUser]);

  const groupBalances = useMemo(() => {
    const result = {};
    for (const group of groups) {
      result[group.id] = group.user_net_balance ?? 0.0;
    }
    return result;
  }, [groups]);

  const totalOwed = useMemo(() =>
    Object.values(groupBalances).reduce((s, v) => s + (v > 0 ? v : 0), 0),
    [groupBalances]);

  const totalOwes = useMemo(() =>
    Object.values(groupBalances).reduce((s, v) => s + (v < 0 ? -v : 0), 0),
    [groupBalances]);

  const notifications = useMemo(() => {
    const items = [];
    
    (pendingSettlements || []).forEach(s => {
      items.push({
        id: s.id,
        type: 'settlement',
        icon: '💸',
        title: `${s.from_user?.name || 'Someone'} owes you ₹${s.amount}`,
        subtitle: `In ${groups.find(g => 
          g.id === s.group_id)?.name || 'a group'}`,
        time: s.created_at,
        unread: true,
      });
    });
    
    (recurringExpenses || [])
      .filter(r => {
        if (!r.next_due) return false;
        const due = new Date(r.next_due);
        const diff = (due - new Date()) / (1000*60*60*24);
        return diff <= 3 && diff >= 0 && r.status === 'active';
      })
      .forEach(r => {
        items.push({
          id: r.id,
          type: 'recurring',
          icon: '📅',
          title: `${r.description} due soon`,
          subtitle: `₹${r.amount} · ${r.frequency}`,
          time: r.next_due,
          unread: true,
        });
      });

    (backendNotifications || []).forEach(n => {
      items.push({
        id: n.id,
        type: n.type || 'notification',
        icon: n.emoji || '🔔',
        title: n.message,
        subtitle: '',
        time: n.timestamp,
        unread: !n.read,
      });
    });
    
    return items.sort((a, b) => 
      new Date(b.time || 0) - new Date(a.time || 0)
    );
  }, [pendingSettlements, recurringExpenses, groups, backendNotifications]);

  const getGreeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const netPosition = totalOwed - totalOwes;
  const netPill = 
    netPosition > 0.01 ? { text: `You're owed ${formatINR(netPosition)} overall`, className: 'badge badge-green' } :
    netPosition < -0.01 ? { text: `You owe ${formatINR(-netPosition)} overall`, className: 'badge badge-red' } :
    { text: `All settled up!`, className: 'badge badge-gray' };

  return (
    <Layout title={null}>
      {showNotifications && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 200,
        }}>
          
          <div
            onClick={() => setShowNotifications(false)}
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.3)',
            }}
          />
          
          
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            background: 'white',
            borderRadius: '0 0 20px 20px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
            maxHeight: '70vh',
            overflowY: 'auto',
            padding: '16px',
            paddingTop: 'calc(16px + env(safe-area-inset-top))',
          }}>
            
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '16px',
            }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '700' }}>
                Notifications
              </h3>
              <button
                onClick={() => setShowNotifications(false)}
                style={{ 
                  background: 'none', border: 'none',
                  fontSize: '20px', cursor: 'pointer',
                  color: '#6B7280',
                }}
              >
                ✕
              </button>
            </div>
            
            {notifications.length === 0 ? (
              <div style={{ 
                textAlign: 'center', padding: '32px',
                color: '#9CA3AF',
              }}>
                <div style={{ fontSize: '32px', marginBottom: '8px' }}>🔔</div>
                <p style={{ margin: 0 }}>
                  All caught up! No notifications.
                </p>
              </div>
            ) : (
              notifications.map(n => (
                <div key={n.id} style={{
                  display: 'flex',
                  gap: '12px',
                  padding: '12px 0',
                  borderBottom: '1px solid #F3F4F6',
                  alignItems: 'flex-start',
                }}>
                  <div style={{
                    width: '40px', height: '40px',
                    background: '#F0FAF4',
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '18px',
                    flexShrink: 0,
                  }}>
                    {n.icon}
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ 
                      margin: '0 0 2px',
                      fontSize: '14px',
                      fontWeight: '600',
                      color: '#111827',
                    }}>
                      {n.title}
                    </p>
                    <p style={{ 
                      margin: 0,
                      fontSize: '12px',
                      color: '#6B7280',
                    }}>
                      {n.subtitle}
                    </p>
                  </div>
                  {n.unread && (
                    <div style={{
                      width: '8px', height: '8px',
                      background: '#059669',
                      borderRadius: '50%',
                      marginTop: '4px',
                      flexShrink: 0,
                    }} />
                  )}
                </div>
              ))
            )}
            
          </div>
        </div>
      )}
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

        
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div>
            <p style={{ fontSize: '12px', color: 'var(--text-3)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px', margin: 0 }}>{getGreeting()},</p>
            <h2 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-1)', letterSpacing: '-0.5px', marginTop: '4px', marginBottom: 0 }}>
              {currentUser?.name || 'Friend'} <span>👋</span>
            </h2>
          </div>
          <button
            onClick={() => {
              setShowNotifications(!showNotifications);
              if (!showNotifications && markAllNotificationsRead) markAllNotificationsRead();
            }}
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              border: '1.5px solid #E5E7EB',
              background: 'white',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
            }}
          >
            🔔
            {notifications.filter(n => n.unread).length > 0 && (
              <div style={{
                position: 'absolute',
                top: '6px',
                right: '6px',
                width: '8px',
                height: '8px',
                background: '#EF4444',
                borderRadius: '50%',
                border: '1.5px solid white',
              }} />
            )}
          </button>
        </div>

        
        <div className="card" style={{ padding: '20px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '32px', height: '32px', borderRadius: '12px', background: 'var(--brand-light)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Wallet size={16} />
              </div>
              <span style={{ color: 'var(--text-2)', fontSize: '14px', fontWeight: '600' }}>Overall Position</span>
            </div>
            <span className={netPill.className} style={{ fontSize: '12px', padding: '4px 12px' }}>
              {netPill.text}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
            <div>
              <p style={{ fontSize: '10px', color: 'var(--text-3)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px', margin: 0 }}>You get back</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <TrendingUp size={16} style={{ color: 'var(--positive)' }} />
                <span style={{ color: 'var(--text-1)', fontWeight: '800', fontSize: '20px', letterSpacing: '-0.5px' }}>{formatINR(totalOwed)}</span>
              </div>
            </div>
            <div style={{ paddingLeft: '16px', borderLeft: '1px solid var(--border)' }}>
              <p style={{ fontSize: '10px', color: 'var(--text-3)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px', margin: 0 }}>You owe</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <TrendingDown size={16} style={{ color: 'var(--negative)' }} />
                <span style={{ color: 'var(--text-1)', fontWeight: '800', fontSize: '20px', letterSpacing: '-0.5px' }}>{formatINR(totalOwes)}</span>
              </div>
            </div>
          </div>
        </div>

        
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <h3 style={{ color: 'var(--text-2)', fontWeight: '700', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', margin: 0 }}>Your Groups</h3>
          <button
            onClick={() => navigate('/create-group')}
            className="chip active"
            style={{ padding: '6px 12px', fontSize: '12px' }}
          >
            <Plus size={13} />New Group
          </button>
        </div>

        
        {globalNudgeDebts.length > 0 && (
          <div style={{ marginBottom: '20px' }}>
            <h3 style={{ color: 'var(--text-2)', fontWeight: '700', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px', margin: '0 0 10px' }}>
              ⚠️ Overdue Reminders
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {globalNudgeDebts.map((debt, i) => (
                <NudgeCard key={i} debt={debt} groupName={debt._groupName} />
              ))}
            </div>
          </div>
        )}

        
        {groups.length === 0 ? (
          <div className="empty-state card" style={{ padding: '48px 24px' }}>
            <div className="empty-state-icon" style={{ margin: 0, marginBottom: '16px' }}>
              🏕️
            </div>
            <p className="empty-state-title">No groups yet</p>
            <p className="empty-state-text" style={{ marginBottom: '24px' }}>
              Create a group for your next trip, roommates, or split bills with friends.
            </p>
            <button
              onClick={() => navigate('/create-group')}
              className="btn btn-primary"
              style={{ maxWidth: '280px' }}
            >
              Create First Group
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {groups.map((group, i) => (
              <GroupCard
                key={group.id}
                group={group}
                userBalance={groupBalances[group.id] || 0}
              />
            ))}
          </div>
        )}
      </div>

      
      {!aiOpen && (
        <button
          onClick={() => navigate('/create-group')}
          className="fab-right"
          title="New Group"
        >
          +
        </button>
      )}
    </Layout>
  );
}
