import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Users2 } from 'lucide-react';
import Layout from '../components/Layout';
import GroupCard from '../components/GroupCard';
import { useApp } from '../context/AppContext';
import { getUserGroupBalance } from '../utils/debtSimplification';

export default function Groups() {
  const navigate = useNavigate();
  const { currentUser, groups, allExpenses, aiOpen } = useApp();

  const groupBalances = useMemo(() => {
    const result = {};
    for (const group of groups) {
      const expenses = allExpenses[group.id] || [];
      result[group.id] = getUserGroupBalance(currentUser?.name, expenses);
    }
    return result;
  }, [groups, allExpenses, currentUser?.name]);

  return (
    <Layout title="All Groups">
      <div className="fade-up" style={{ padding: '20px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <p style={{ color: 'var(--text-3)', fontSize: '0.875rem', fontWeight: '600' }}>
            {groups.length} group{groups.length !== 1 ? 's' : ''}
          </p>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={() => navigate('/join-group')}
              className="btn btn-secondary"
              style={{ width: 'auto', padding: '6px 14px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold' }}
            >
              Join Group
            </button>
            <button onClick={() => navigate('/create-group')}
              className="btn btn-primary"
              style={{ width: 'auto', padding: '6px 14px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold', boxShadow: '0 4px 12px var(--brand-glow)' }}
            >
              + Create
            </button>
          </div>
        </div>

        {groups.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '64px 0' }}>
            <div style={{ width: '80px', height: '80px', borderRadius: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '20px', background: 'rgba(5, 150, 105, 0.08)', border: '1px solid rgba(5, 150, 105, 0.15)' }}>
              <Users2 size={36} style={{ color: 'var(--brand)', opacity: 0.6 }} />
            </div>
            <p style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '1.125rem', marginBottom: '8px', letterSpacing: '-0.025em' }}>No groups yet</p>
            <p style={{ color: 'var(--text-3)', fontSize: '0.875rem', marginBottom: '28px', textAlign: 'center', lineHeight: '1.625' }}>
              Create a group or join one with an invite code
            </p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button onClick={() => navigate('/create-group')}
                className="btn btn-primary"
                style={{ width: 'auto', padding: '12px 20px', borderRadius: '16px', fontSize: '0.875rem', fontWeight: 'bold', boxShadow: '0 8px 24px var(--brand-glow)' }}
              >
                Create Group
              </button>
              <button onClick={() => navigate('/join-group')}
                className="btn btn-secondary"
                style={{ width: 'auto', padding: '12px 20px', borderRadius: '16px', fontSize: '0.875rem', fontWeight: '600' }}
              >
                Join Group
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {groups.map(group => (
              <GroupCard key={group.id} group={group} userBalance={groupBalances[group.id] || 0} />
            ))}
          </div>
        )}
      </div>

      {!aiOpen && (
        <button onClick={() => navigate('/create-group')}
          className="fab-action"
          title="New Group"
        >
          +
        </button>
      )}
    </Layout>
  );
}
