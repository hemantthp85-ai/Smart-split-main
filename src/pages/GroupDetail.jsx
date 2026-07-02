import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Plus, Copy, Check, Receipt, Scale, Activity, Trash2, Share2, BarChart3 } from 'lucide-react';
import Layout from '../components/Layout';
import ExpenseItem from '../components/ExpenseItem';
import DebtCard from '../components/DebtCard';
import NudgeCard from '../components/NudgeCard';
import UPIModal from '../components/UPIModal';
import { useApp } from '../context/AppContext';
import { getAvatarColor, formatINR, formatDate } from '../utils/localStorage';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
import { getStaleDebts } from '../utils/nudgeHelper';

const TABS = [
  { key: 'expenses', label: 'Expenses', icon: Receipt },
  { key: 'balances', label: 'Balances', icon: Scale },
  { key: 'activity', label: 'Activity', icon: Activity },
  { key: 'summary',  label: 'Summary',  icon: BarChart3 },
];

export default function GroupDetail() {
  const { groupId } = useParams();
  const navigate    = useNavigate();
  const {
    currentUser, groups,
    getGroupExpenses, getSimplifiedDebts, getActivity,
    settleDebt, fetchGroupExpenses, fetchSimplifiedDebts, fetchActivity,
    deleteGroup,
    aiOpen,
    addReaction,
  } = useApp();

  const group    = useMemo(() => groups.find(g => g.id === groupId), [groups, groupId]);
  const expenses = useMemo(() => getGroupExpenses(groupId), [getGroupExpenses, groupId]);
  const debts    = useMemo(() => getSimplifiedDebts(groupId), [getSimplifiedDebts, groupId]);
  const activity = useMemo(() => getActivity(groupId), [getActivity, groupId]);

  const isCreator = useMemo(() => {
    if (!group || !currentUser) return false;
    return group.created_by === currentUser.id || group.createdBy === currentUser.id;
  }, [group, currentUser]);

  const [activeTab,   setActiveTab]   = useState('expenses');
  const [copiedCode,  setCopiedCode]  = useState(false);
  const [settleModal, setSettleModal] = useState(null);
  const [reactPending, setReactPending] = useState({});

  const staleDebts = useMemo(() => getStaleDebts(debts), [debts]);

  const handleReact = useCallback(async (expenseId, emoji) => {
    if (reactPending[expenseId]) return;
    setReactPending(prev => ({ ...prev, [expenseId]: true }));
    try {
      await addReaction(expenseId, emoji, groupId);
    } finally {
      setReactPending(prev => { const n = { ...prev }; delete n[expenseId]; return n; });
    }
  }, [addReaction, groupId, reactPending]);

  useEffect(() => {
    if (groupId) {
      fetchGroupExpenses(groupId);
      fetchSimplifiedDebts(groupId);
      fetchActivity(groupId);
    }
  }, [groupId, fetchGroupExpenses, fetchSimplifiedDebts, fetchActivity]);

  const totalSpend = useMemo(() =>
    expenses.filter(e => !e.isSettlement).reduce((s, e) => s + e.amount, 0), [expenses]);

  const handleDeleteGroup = async () => {
    if (window.confirm(`Delete "${group.name}"? This permanently removes all expenses and settlements.`)) {
      try {
        await deleteGroup(groupId);
        navigate('/dashboard');
      } catch (err) {
        alert(err.message || 'Failed to delete group');
      }
    }
  };

  const copyInviteCode = () => {
    navigator.clipboard.writeText(group.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleShareInvite = async () => {
    const inviteCode = group.inviteCode;
    const inviteLink = `balanceiq://join/${inviteCode}`;
    const shareMessage = 
      `Join my group "${group.name}" on BalanceIQ!\n\n` +
      `Tap to join instantly: ${inviteLink}\n\n` +
      `Or enter code manually: ${inviteCode}`;

    try {
      await Share.share({
        title: `Join ${group.name} on BalanceIQ`,
        text: shareMessage,
        url: inviteLink,
        dialogTitle: 'Invite to group',
      });
    } catch (e) {
      await navigator.clipboard.writeText(shareMessage);
      alert('Invite message copied to clipboard!');
    }
  };

  const handleSettle = async (debt) => {
    try {
      await settleDebt(groupId, debt.from, debt.to, debt.amount);
      setSettleModal(null);
    } catch (err) {
      alert(err.message || 'Failed to settle debt');
    }
  };

  if (!group) {
    return (
      <Layout title="Group" showBack>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '80px 16px', background: 'var(--bg)', height: '100%' }}>
          <div style={{ fontSize: '3.75rem', marginBottom: '16px' }}>😕</div>
          <p style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '1.125rem' }}>Group not found</p>
          <button onClick={() => navigate('/dashboard')} style={{ marginTop: '16px', color: 'var(--brand)', fontSize: '0.875rem', fontWeight: 'bold', border: 'none', background: 'none', cursor: 'pointer' }}>
            ← Back to Dashboard
          </button>
        </div>
      </Layout>
    );
  }

  const budgetPct = group.budget > 0 ? Math.min(100, (totalSpend / group.budget) * 100) : 0;
  const budgetOverrun = totalSpend > group.budget && group.budget > 0;
  const budgetWarning = !budgetOverrun && budgetPct > 85;

  return (
    <Layout
      title={group.name}
      showBack
      rightAction={null}
    >
      
      <div style={{ padding: '20px 16px 16px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>

        
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ display: 'flex' }}>
              {group.members.map((m, i) => {
                const name   = typeof m === 'string' ? m : m?.name || 'User';
                const colors = getAvatarColor(name);
                return (
                  <div
                    key={typeof m === 'string' ? m : m?.userId || i}
                    className="avatar-circle"
                    style={{
                      backgroundColor: colors.bg, color: colors.text,
                      marginLeft: i > 0 ? -10 : 0,
                      zIndex: group.members.length - i,
                      border: '2px solid #FFFFFF',
                      width: 32, height: 32, fontSize: 12,
                    }}
                    title={name}
                  >
                    {name.charAt(0)}
                  </div>
                );
              })}
            </div>
            <span style={{ color: 'var(--text-3)', fontSize: '0.875rem' }}>{group.members.length} members</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              onClick={copyInviteCode}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 10px',
                borderRadius: '10px',
                fontSize: '0.75rem',
                fontWeight: 'bold',
                background: copiedCode ? 'rgba(5,150,105,0.08)' : 'rgba(0,0,0,0.03)',
                border: `1px solid ${copiedCode ? 'rgba(5,150,105,0.2)' : 'rgba(0,0,0,0.06)'}`,
                color: copiedCode ? '#059669' : 'rgba(0,0,0,0.5)',
                cursor: 'pointer',
              }}
            >
              {copiedCode ? <Check size={11} /> : <Copy size={11} />}
              {copiedCode ? 'Copied' : group.inviteCode}
            </button>
            
            {Capacitor.isNativePlatform() && (
              <button
                onClick={handleShareInvite}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', borderRadius: '10px', background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-3)', cursor: 'pointer' }}
              >
                <Share2 size={12} />
              </button>
            )}

            <button
              onClick={handleDeleteGroup}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', borderRadius: '10px', background: 'var(--negative-bg)', border: '1px solid #FECACA', color: 'var(--negative)', cursor: 'pointer' }}
              title="Delete Group"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>

        
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px', marginBottom: '16px' }}>
          {[
            { label: 'Total Spend', value: formatINR(totalSpend), valueColor: 'var(--text-1)' },
            { label: 'Expenses',   value: expenses.filter(e => !e.isSettlement).length, valueColor: '#4F46E5' },
            { label: 'Pending',    value: debts.length, valueColor: debts.length > 0 ? 'var(--negative)' : 'var(--positive)' },
          ].map(({ label, value, valueColor }) => (
            <div
              key={label}
              style={{ borderRadius: '16px', padding: '12px', textAlign: 'center', background: 'var(--surface-2)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)' }}
            >
              <p style={{ fontWeight: 900, fontSize: '18px', letterSpacing: '-0.025em', color: valueColor }}>{value}</p>
              <p style={{ color: 'var(--text-4)', fontSize: '10px', marginTop: '2px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.025em' }}>{label}</p>
            </div>
          ))}
        </div>

        
        {group.budget > 0 && (
          <div
            style={{ borderRadius: '16px', padding: '14px', background: 'var(--surface-2)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ color: 'var(--text-4)', fontSize: '11px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.025em' }}>Budget</span>
              <span style={{ color: 'var(--text-2)', fontSize: '12px', fontWeight: 'bold' }}>
                {formatINR(totalSpend)} / {formatINR(group.budget)}
              </span>
            </div>
            <div style={{ height: '8px', borderRadius: '4px', background: 'var(--border-2)', overflow: 'hidden', position: 'relative' }}>
              <div
                style={{
                  height: '100%',
                  borderRadius: '4px',
                  width: `${budgetPct}%`,
                  background: budgetOverrun
                    ? 'linear-gradient(90deg,#ef4444,#f43f5e)'
                    : budgetWarning
                    ? 'linear-gradient(90deg,#f59e0b,#fbbf24)'
                    : 'linear-gradient(90deg,#059669,#10b981)',
                  transition: 'width 0.3s ease',
                }}
              />
            </div>
            <p style={{
              fontSize: '10px',
              fontWeight: 'bold',
              marginTop: '8px',
              color: budgetOverrun
                ? 'var(--negative)'
                : budgetWarning
                ? 'var(--warning)'
                : 'var(--positive)',
            }}>
              {budgetOverrun
                ? `⚠️ Over budget by ${formatINR(totalSpend - group.budget)}`
                : budgetWarning
                ? `⚠️ ${Math.round(budgetPct)}% spent — approaching limit`
                : `✓ ${Math.round(budgetPct)}% of budget used`}
            </p>
          </div>
        )}
      </div>

      
      <div
        className="tab-bar"
        style={{
          position: 'sticky',
          top: 57,
          zIndex: 20,
          background: 'rgba(255,255,255,0.92)',
          backdropFilter: 'blur(20px)',
        }}
      >
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => {
              if (key === 'summary') {
                navigate(`/group/${groupId}/summary`);
              } else {
                setActiveTab(key);
              }
            }}
            className={`tab-item ${activeTab === key ? 'active' : ''}`}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      
      <div style={{ padding: '16px 16px 128px', background: 'var(--bg)', minHeight: '100vh' }}>

        
        {activeTab === 'expenses' && (
          <div className="fade-up">
            {expenses.filter(e => !e.isSettlement).length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '56px 16px', background: 'var(--surface)', borderRadius: '24px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', textAlign: 'center' }}>
                <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🧾</div>
                <p style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '1.125rem', marginBottom: '8px', letterSpacing: '-0.025em' }}>No expenses yet</p>
                <p style={{ color: 'var(--text-3)', fontSize: '0.875rem', marginBottom: '24px', lineHeight: '1.625' }}>Add your first group expense to get started.</p>
                <button
                  onClick={() => navigate(`/group/${groupId}/add-expense`)}
                  className="btn btn-primary"
                  style={{ width: 'auto', padding: '12px 24px', borderRadius: '16px' }}
                >
                  + Add Expense
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {expenses.filter(e => !e.isSettlement).map(expense => (
                  <ExpenseItem
                    key={expense.id}
                    expense={expense}
                    currentUser={currentUser?.name}
                    currentUserId={currentUser?.id}
                    onReact={(emoji) => handleReact(expense.id, emoji)}
                    reactPending={!!reactPending[expense.id]}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'balances' && (
          <div className="fade-up">
            
            {staleDebts.length > 0 && staleDebts.some(d => d.to_user?.userId === currentUser?.id) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                <p style={{ color: 'var(--text-3)', fontSize: '0.7rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
                  Overdue Reminders
                </p>
                {staleDebts
                  .filter(d => d.to_user?.userId === currentUser?.id)
                  .map((debt, i) => (
                    <NudgeCard key={i} debt={debt} groupName={group?.name} compact />
                  ))
                }
              </div>
            )}

            {debts.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '56px 16px', background: 'var(--surface)', borderRadius: '24px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', textAlign: 'center' }}>
                <div
                  style={{ width: '64px', height: '64px', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.875rem', marginBottom: '20px', background: 'var(--brand-light)', color: 'var(--brand)' }}
                >
                  🎉
                </div>
                <p style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '1.125rem', marginBottom: '8px', letterSpacing: '-0.025em' }}>All settled up!</p>
                <p style={{ color: 'var(--text-3)', fontSize: '0.875rem', lineHeight: '1.625' }}>No pending debts in this group.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <p style={{ color: 'var(--text-3)', fontSize: '0.75rem', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                  {debts.length} simplified debt{debts.length !== 1 ? 's' : ''} · Tap to pay
                </p>
                {debts.map((debt, i) => (
                  <DebtCard
                    key={i}
                    debt={debt}
                    onSettleUp={d => setSettleModal(d)}
                    currentUserName={currentUser?.name}
                    groupName={group?.name}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        
        {activeTab === 'activity' && (
          <div className="fade-up">
            {activity.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '56px 16px', background: 'var(--surface)', borderRadius: '24px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', textAlign: 'center' }}>
                <div style={{ fontSize: '3rem', marginBottom: '16px' }}>📭</div>
                <p style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '1.125rem', marginBottom: '8px', letterSpacing: '-0.025em' }}>No activity yet</p>
                <p style={{ color: 'var(--text-3)', fontSize: '0.875rem', lineHeight: '1.625' }}>Actions will appear here.</p>
              </div>
            ) : (
              <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '16px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)' }}>
                {activity.map((item, i) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      gap: '12px',
                      padding: '14px 0',
                      borderBottom: i < activity.length - 1 ? '1px solid var(--border)' : 'none'
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', flexShrink: 0, paddingTop: '4px' }}>
                      <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: item.type === 'settlement' ? 'var(--positive)' : '#6366F1' }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ color: 'var(--text-2)', fontSize: '0.875rem', lineHeight: '1.375' }}>{item.description}</p>
                      <p style={{ color: 'var(--text-4)', fontSize: '10px', marginTop: '4px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{formatDate(item.timestamp)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      
      {activeTab === 'balances' && (
        <div style={{ position: 'fixed', bottom: '80px', left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: '430px', padding: '0 16px', display: 'flex', gap: '8px', zIndex: 40, pointerEvents: 'auto' }}>
          <button
            onClick={() => navigate(`/group/${groupId}/history`)}
            className="btn btn-secondary"
            style={{ flex: 1, padding: '14px', borderRadius: '16px', background: 'var(--surface)', boxShadow: 'var(--shadow-sm)' }}
          >
            History
          </button>
          <button
            onClick={() => navigate(`/group/${groupId}/recurring`)}
            className="btn btn-secondary"
            style={{ flex: 1, padding: '14px', borderRadius: '16px', background: 'var(--surface)', boxShadow: 'var(--shadow-sm)' }}
          >
            Recurring 🔄
          </button>
        </div>
      )}

      
      {!aiOpen && activeTab === 'expenses' && (
        <button
          onClick={() => navigate(`/group/${groupId}/add-expense`)}
          className="fab-action"
        >
          +
        </button>
      )}

      
      {settleModal && (
        <UPIModal
          debt={settleModal}
          onClose={() => setSettleModal(null)}
          onMarkSettled={handleSettle}
        />
      )}
    </Layout>
  );
}
