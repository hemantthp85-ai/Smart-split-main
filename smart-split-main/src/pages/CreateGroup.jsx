import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { useApp } from '../context/AppContext';
import { Share } from '@capacitor/share';

export default function CreateGroup() {
  const navigate = useNavigate();
  const { createGroup } = useApp();

  const [groupName, setGroupName] = useState('');
  const [budget, setBudget] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [createdGroup, setCreatedGroup] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!groupName.trim()) {
      setError('Group name is required');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const g = await createGroup({
        name: groupName.trim(),
        budget_limit: budget ? parseFloat(budget) : null
      });
      setCreatedGroup(g);
    } catch (err) {
      setError(err.message || 'Failed to create group');
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async () => {
    if (!createdGroup) return;
    const shareText = `Join my SplitSmart group "${createdGroup.name}"!\n\nUse this invite link:\nbalanceiq://join/${createdGroup.inviteCode}\n\nOr enter code: ${createdGroup.inviteCode}`;
    try {
      await Share.share({
        title: `Join ${createdGroup.name}`,
        text: shareText,
        dialogTitle: 'Invite friends'
      });
    } catch (e) {
      navigator.clipboard.writeText(shareText);
      alert('Invite message copied to clipboard!');
    }
  };

  if (createdGroup) {
    return (
      <Layout title="Invite Members" showBack={false}>
        <div style={{ minHeight: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '24px 16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div style={{ textAlign: 'center', padding: '24px 0' }}>
              <div style={{ width: '64px', height: '64px', background: 'var(--brand-light)', color: 'var(--brand)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '30px', margin: '0 auto 16px', fontWeight: '700' }}>
                ✓
              </div>
              <h2 style={{ fontSize: '24px', fontWeight: '700', color: 'var(--text-1)', margin: 0 }}>Group Created!</h2>
              <p style={{ color: 'var(--text-3)', marginTop: '4px', margin: 0 }}>"{createdGroup.name}" is ready</p>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <p style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '1px', textAlign: 'center', margin: 0 }}>
                Invite Your Friends
              </p>
              
              <div style={{
                background: '#F0FAF4',
                border: '1px solid #D1FAE5',
                borderRadius: '12px',
                padding: '16px',
                marginBottom: '12px',
              }}>
                <p style={{ 
                  fontSize: '12px', color: '#059669',
                  fontWeight: '600', margin: '0 0 8px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}>
                  INVITE CODE
                </p>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                  <span style={{
                    fontSize: '28px',
                    fontWeight: '800',
                    letterSpacing: '4px',
                    color: '#111827',
                    fontFamily: 'monospace',
                  }}>
                    {createdGroup.inviteCode}
                  </span>
                  <button onClick={() => {
                    navigator.clipboard.writeText(createdGroup.inviteCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }} style={{
                    padding: '8px 14px',
                    background: '#059669',
                    color: 'white',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}>
                    {copiedCode ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>

              <div style={{
                background: '#F8F9FA',
                border: '1px solid #E5E7EB',
                borderRadius: '12px',
                padding: '12px 16px',
                marginBottom: '16px',
              }}>
                <p style={{ 
                  fontSize: '12px', color: '#6B7280',
                  fontWeight: '600', margin: '0 0 6px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}>
                  INVITE LINK
                </p>
                <p style={{
                  fontSize: '13px',
                  color: '#374151',
                  margin: '0',
                  wordBreak: 'break-all',
                  fontFamily: 'monospace',
                }}>
                  {`balanceiq://join/${createdGroup.inviteCode}`}
                </p>
              </div>

              <button
                onClick={handleShare}
                style={{
                  width: '100%',
                  padding: '14px',
                  background: '#059669',
                  color: 'white',
                  border: 'none',
                  borderRadius: '12px',
                  fontSize: '16px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                📤 Share Invite Link
              </button>
            </div>
          </div>

          <button
            onClick={() => navigate(`/group/${createdGroup.id}`)}
            className="btn btn-primary"
            style={{ marginTop: '32px' }}
          >
            Go to Group →
          </button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Create Group" showBack>
      <div style={{ padding: '24px 16px' }}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label className="input-label" style={{ margin: 0 }}>
              Group Name
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Ooty Trip, Flat Rent"
              className="input"
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label className="input-label" style={{ margin: 0 }}>
              Budget Limit (optional)
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-4)', fontWeight: '700' }}>₹</span>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="e.g. 15000"
                className="input"
                style={{ paddingLeft: '32px' }}
              />
            </div>
          </div>

          <div className="success-box">
            ℹ️ You'll get an invite code to share with members after creating.
          </div>

          {error && (
            <div className="error-box">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary"
          >
            {loading ? (
              <div className="spinner" />
            ) : (
              <>+ Create Group</>
            )}
          </button>
        </form>
      </div>
    </Layout>
  );
}
