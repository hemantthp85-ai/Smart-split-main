import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Download, Users, Wallet, Award, Edit3, Check, X, Shield, Sparkles } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import Layout from '../components/Layout';
import { useApp } from '../context/AppContext';
import { formatINR, getCategoryEmoji, getAvatarColor } from '../utils/localStorage';
import { exportAllExpenses } from '../utils/csvExport';
import { validateAndCorrectUPIId } from '../utils/upiHelper';

const CHART_COLORS = ['#059669', '#0284c7', '#4f46e5', '#d97706', '#dc2626', '#0891b2', '#2563eb'];

const CustomTooltip = ({ active, payload }) => {
  if (active && payload?.length) {
    return (
      <div style={{ background: 'var(--surface)', borderRadius: '12px', padding: '8px 12px', boxShadow: 'var(--shadow-md)', fontSize: '0.875rem', border: '1px solid var(--border)' }}>
        <p style={{ color: 'var(--text-1)', fontWeight: 'bold' }}>{payload[0].name}</p>
        <p style={{ color: 'var(--brand)', fontWeight: '900' }}>{formatINR(payload[0].value)}</p>
      </div>
    );
  }
  return null;
};

const UPIInput = ({ value, onChange }) => {
  const validation = validateAndCorrectUPIId(value);
  
  return (
    <div>
      <div style={{
        display: 'flex',
        border: `1.5px solid ${
          value && validation.needsCorrection 
            ? '#F59E0B'
            : value && validation.valid 
              ? '#059669' 
              : '#E5E7EB'
        }`,
        borderRadius: '12px',
        overflow: 'hidden',
        background: 'white',
      }}>
        <input
          type="text"
          placeholder="yourname@sbin"
          value={value}
          onChange={e => onChange(e.target.value)}
          style={{
            flex: 1,
            padding: '14px 16px',
            fontSize: '16px',
            border: 'none',
            outline: 'none',
            color: '#111827',
            fontFamily: 'monospace',
            width: '100%',
          }}
        />
        
        {value && (
          <div style={{
            padding: '14px 12px',
            display: 'flex',
            alignItems: 'center',
            fontSize: '18px',
          }}>
            {validation.needsCorrection ? '⚠️'
              : validation.valid ? '✅' 
              : '❌'}
          </div>
        )}
      </div>

      
      {value && validation.needsCorrection && (
        <div style={{
          marginTop: '8px',
          padding: '10px 12px',
          background: '#FEF3C7',
          border: '1px solid #FDE68A',
          borderRadius: '8px',
          fontSize: '13px',
          color: '#92400E',
        }}>
          ⚠️ {validation.message}
          <br />
          <button
            type="button"
            onClick={() => onChange(validation.corrected)}
            style={{
              marginTop: '6px',
              padding: '4px 12px',
              background: '#F59E0B',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer',
            }}
          >
            Use "{validation.corrected}" instead
          </button>
        </div>
      )}

      
      {value && validation.valid && validation.warning && (
        <p style={{
          margin: '6px 0 0',
          fontSize: '12px',
          color: '#F59E0B',
        }}>
          ⚠️ {validation.warning}
        </p>
      )}

      
      {value && validation.valid && !validation.warning && (
        <p style={{
          margin: '6px 0 0',
          fontSize: '12px',
          color: '#059669',
          fontWeight: '600',
        }}>
          ✅ Valid UPI ID
        </p>
      )}

      
      <div style={{
        display: 'flex',
        gap: '6px',
        marginTop: '10px',
        flexWrap: 'wrap',
      }}>
        {['@sbin','@okhdfcbank','@okicici',
          '@okaxis','@ybl','@paytm'].map(handle => (
          <button
            type="button"
            key={handle}
            onClick={() => {
              const prefix = value.split('@')[0] || '';
              onChange(prefix + handle);
            }}
            style={{
              padding: '5px 10px',
              fontSize: '12px',
              border: '1px solid #E5E7EB',
              borderRadius: '999px',
              background: 'white',
              color: '#374151',
              cursor: 'pointer',
              fontFamily: 'monospace',
            }}
          >
            {handle}
          </button>
        ))}
      </div>

      <p style={{
        margin: '8px 0 0',
        fontSize: '11px',
        color: '#9CA3AF',
        lineHeight: '1.5',
      }}>
        Find your UPI ID: GPay → Profile icon → UPI IDs
        | PhonePe → My UPI IDs | Paytm → Profile
      </p>
    </div>
  );
};

export default function Profile() {
  const navigate = useNavigate();
  const { currentUser, groups, allExpenses, logout, updateUpi, insights } = useApp();
  const [isEditingUpi, setIsEditingUpi]  = useState(false);
  const [editUpiValue, setEditUpiValue]  = useState('');
  const [editError,    setEditError]     = useState('');
  const [editSuccess,  setEditSuccess]   = useState(false);
  const [editLoading,  setEditLoading]   = useState(false);

  const [lockEnabled, setLockEnabled] = useState(() => localStorage.getItem('balanceiq_lock_enabled') === 'true');
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [setupError, setSetupError] = useState('');

  const handleToggleLock = () => {
    if (lockEnabled) {
      localStorage.removeItem('balanceiq_lock_enabled');
      localStorage.removeItem('balanceiq_lock_pin');
      setLockEnabled(false);
    } else {
      setNewPin('');
      setConfirmPin('');
      setSetupError('');
      setShowPinSetup(true);
    }
  };

  const handleSavePin = () => {
    setSetupError('');
    if (newPin.length !== 4 || !/^\d+$/.test(newPin)) {
      setSetupError('PIN must be exactly 4 digits');
      return;
    }
    if (newPin !== confirmPin) {
      setSetupError('PINs do not match');
      return;
    }
    localStorage.setItem('balanceiq_lock_pin', newPin);
    localStorage.setItem('balanceiq_lock_enabled', 'true');
    setLockEnabled(true);
    setShowPinSetup(false);
  };

  const handleSaveUpi = async () => {
    setEditError('');
    setEditSuccess(false);
    if (!editUpiValue.trim())              return setEditError('UPI ID cannot be empty');
    if (!validateAndCorrectUPIId(editUpiValue.trim()).valid) return setEditError('Invalid UPI ID format (name@handle)');
    setEditLoading(true);
    try {
      await updateUpi(editUpiValue.trim());
      setIsEditingUpi(false);
      setEditSuccess(true);
    } catch (err) {
      setEditError(err.message || 'Failed to update UPI ID');
    } finally {
      setEditLoading(false);
    }
  };

  const avatarColors = getAvatarColor(currentUser?.name || 'A');

  const stats = useMemo(() => {
    let totalPaid = 0, totalExpenses = 0;
    const byCat = {};
    for (const group of groups) {
      const expenses = allExpenses[group.id] || [];
      for (const e of expenses) {
        if (e.isSettlement) continue;
        totalExpenses++;
        if (e.paidBy === currentUser?.name) totalPaid += e.amount;
        let myShare = 0;
        if (e.splits) {
          if (Array.isArray(e.splits)) {
            const s = e.splits.find(s => s.name === currentUser?.name);
            myShare = s ? s.amount : 0;
          } else {
            myShare = e.splits[currentUser?.name] || 0;
          }
        }
        byCat[e.category] = (byCat[e.category] || 0) + myShare;
      }
    }
    const chartData = Object.entries(byCat)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value: Math.round(value), emoji: getCategoryEmoji(name) }))
      .sort((a, b) => b.value - a.value);
    return { totalPaid, totalExpenses, chartData };
  }, [groups, allExpenses, currentUser?.name]);

  return (
    <Layout title={null}>
      <div className="fade-up" style={{ padding: '24px 16px 16px' }}>

        
        <div
          style={{ borderRadius: '24px', padding: '20px', marginBottom: '20px', background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', position: 'relative', overflow: 'hidden' }}
        >
          
          <div style={{ position: 'absolute', top: -30, right: -30, width: 120, height: 120, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(5,150,105,0.06), transparent 70%)', pointerEvents: 'none' }} />

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px' }}>
            <div
              className="avatar-circle"
              style={{
                position: 'relative',
                width: 60,
                height: 60,
                fontSize: 22,
                fontWeight: 900,
                backgroundColor: avatarColors.bg,
                color: avatarColors.text,
                border: '2px solid var(--border)',
              }}
            >
              {currentUser?.name?.charAt(0) || '?'}
              <div style={{
                position: 'absolute', bottom: -2, right: -2, width: 16, height: 16, borderRadius: '50%',
                background: 'linear-gradient(135deg,#059669,#10b981)',
                border: '2px solid var(--surface)',
              }} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={{ color: 'var(--text-1)', fontWeight: '900', fontSize: '1.25rem', letterSpacing: '-0.025em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>{currentUser?.name || 'Profile'}</h2>
              <p style={{ color: 'var(--text-3)', fontSize: '0.875rem', margin: '4px 0 0' }}>+91 {currentUser?.phone || '—'}</p>
              <span style={{ background: 'var(--brand-light)', color: 'var(--brand-dark)', fontSize: '10px', fontWeight: 'bold', padding: '2px 8px', borderRadius: '4px', marginTop: '6px', display: 'inline-block' }}>Active Member</span>
            </div>
            <button
              onClick={() => { logout(); navigate('/'); }}
              style={{ width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '16px', transition: 'all 0.2s', background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)', color: 'rgb(239,68,68)', cursor: 'pointer' }}
              title="Logout"
            >
              <LogOut size={16} />
            </button>
          </div>

          
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, marginTop: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span className="input-label" style={{ margin: 0 }}>UPI ID</span>
              {!isEditingUpi ? (
                <button
                  onClick={() => { setEditUpiValue(currentUser?.upi_id || ''); setIsEditingUpi(true); setEditError(''); setEditSuccess(false); }}
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--brand)', fontSize: '0.75rem', fontWeight: 'bold', border: 'none', background: 'none', cursor: 'pointer' }}
                >
                  <Edit3 size={11} /> Edit
                </button>
              ) : (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button onClick={handleSaveUpi} disabled={editLoading}
                    style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--brand)', fontSize: '0.75rem', fontWeight: 'bold', border: 'none', background: 'none', cursor: 'pointer', opacity: editLoading ? 0.5 : 1 }}
                  ><Check size={11} /> Save</button>
                  <button onClick={() => setIsEditingUpi(false)}
                    style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-3)', fontSize: '0.75rem', fontWeight: 'bold', border: 'none', background: 'none', cursor: 'pointer' }}
                  ><X size={11} /> Cancel</button>
                </div>
              )}
            </div>
            {!isEditingUpi ? (
              <div>
                <p style={{ color: 'var(--text-1)', fontFamily: 'monospace', fontSize: '0.875rem', fontWeight: '600', wordBreak: 'break-all', margin: 0 }}>
                  {currentUser?.upi_id || <span style={{ color: 'var(--text-4)', fontStyle: 'italic' }}>Not set</span>}
                </p>
                {editSuccess && <p style={{ color: 'var(--brand)', fontSize: '10px', marginTop: '4px', fontWeight: '600', margin: '4px 0 0' }}>✓ UPI ID updated</p>}
              </div>
            ) : (
              <div>
                <UPIInput value={editUpiValue} onChange={setEditUpiValue} />
                {editError && <p style={{ color: 'var(--negative)', fontSize: '10px', marginTop: '6px', margin: '6px 0 0' }}>{editError}</p>}
              </div>
            )}
          </div>
        </div>

        
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px', marginBottom: '20px' }}>
          {[
            { icon: Users,  label: 'Groups',    value: groups.length,                color: '#0284c7', bg: 'rgba(2,132,199,0.06)', border: 'rgba(2,132,199,0.15)' },
            { icon: Wallet, label: 'Total Paid', value: formatINR(stats.totalPaid), color: '#059669', bg: 'rgba(5,150,105,0.06)', border: 'rgba(5,150,105,0.15)' },
            { icon: Award,  label: 'Expenses',  value: stats.totalExpenses,          color: '#4f46e5', bg: 'rgba(79,70,229,0.06)', border: 'rgba(79,70,229,0.15)' },
          ].map(({ icon: Icon, label, value, color, bg, border }) => (
            <div key={label} style={{ borderRadius: '16px', padding: '14px', textAlign: 'center', background: 'var(--surface)', border: `1px solid ${border}` }}>
              <Icon size={18} style={{ color, margin: '0 auto 8px' }} />
              <p style={{ fontWeight: '900', fontSize: '15px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color, margin: 0 }}>{value}</p>
              <p style={{ color: 'var(--text-3)', fontSize: '10px', marginTop: '2px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.025em', margin: '2px 0 0' }}>{label}</p>
            </div>
          ))}
        </div>

        
        <div
          style={{ borderRadius: '24px', padding: '20px', marginBottom: '20px', background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)' }}
        >
          <h3 style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '0.875rem', marginBottom: '16px', letterSpacing: '-0.025em', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <Sparkles size={16} style={{ color: 'var(--brand)' }} />
            BalanceIQ Insights
          </h3>
          {(!insights || insights.length === 0) ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px 0' }}>
              <p style={{ color: 'var(--text-3)', fontSize: '0.75rem', textAlign: 'center', margin: 0 }}>Insights will appear here as you log transactions and join groups.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {insights.slice(0, 3).map((ins, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', padding: '12px', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '16px' }}>
                  <div style={{ fontSize: '0.875rem', flexShrink: 0, marginTop: '2px' }}>
                    {ins.title.split(' ')[0]}
                  </div>
                  <div>
                    <h4 style={{ color: 'var(--text-1)', fontWeight: '600', fontSize: '0.75rem', margin: 0 }}>{ins.title.split(' ').slice(1).join(' ')}</h4>
                    <p style={{ color: 'var(--text-3)', fontSize: '11px', marginTop: '2px', lineHeight: '1.625', margin: '2px 0 0' }}>{ins.text}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        
        <div
          style={{ borderRadius: '24px', padding: '20px', marginBottom: '20px', background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)' }}
        >
          <h3 style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '0.875rem', marginBottom: '16px', letterSpacing: '-0.025em', margin: 0 }}>Spending by Category</h3>
          {stats.chartData.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '32px 0' }}>
              <div style={{ fontSize: '2.25rem', marginBottom: '12px' }}>📊</div>
              <p style={{ color: 'var(--text-3)', fontSize: '0.875rem', margin: 0 }}>No spending data yet</p>
            </div>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie
                    data={stats.chartData}
                    cx="50%" cy="50%"
                    innerRadius={50} outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                    strokeWidth={0}
                  >
                    {stats.chartData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
                {stats.chartData.map((entry, i) => (
                  <div key={entry.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ width: '10px', height: '10px', borderRadius: '50%', flexShrink: 0, backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                      <span style={{ color: 'var(--text-3)', fontSize: '0.875rem' }}>{entry.emoji} {entry.name}</span>
                    </div>
                    <span style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '0.875rem' }}>{formatINR(entry.value)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        
        {groups.length > 0 && (
          <div
            style={{ borderRadius: '24px', padding: '20px', marginBottom: '20px', background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)' }}
          >
            <h3 style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '0.875rem', marginBottom: '16px', letterSpacing: '-0.025em', margin: 0 }}>My Groups</h3>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {groups.map((group) => {
                const expenses = allExpenses[group.id] || [];
                const total    = expenses.filter(e => !e.isSettlement).reduce((s, e) => s + e.amount, 0);
                return (
                  <div key={group.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                    <div>
                      <p style={{ color: 'var(--text-1)', fontSize: '0.875rem', fontWeight: '600', margin: 0 }}>{group.name}</p>
                      <p style={{ color: 'var(--text-3)', fontSize: '0.75rem', margin: '2px 0 0' }}>{group.members.length} members · {expenses.filter(e => !e.isSettlement).length} expenses</p>
                    </div>
                    <p style={{ color: 'var(--brand)', fontWeight: '900', fontSize: '0.875rem', margin: 0 }}>{formatINR(total)}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        
        <div
          style={{ borderRadius: '24px', padding: '20px', marginBottom: '20px', background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)' }}
        >
          <h3 style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '0.875rem', marginBottom: '16px', letterSpacing: '-0.025em', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
            <Shield size={16} style={{ color: 'var(--brand)' }} />
            Security & Privacy
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0' }}>
            <div>
              <p style={{ color: 'var(--text-1)', fontSize: '0.875rem', fontWeight: '600', margin: 0 }}>Passcode App Lock</p>
              <p style={{ color: 'var(--text-3)', fontSize: '0.75rem', margin: '2px 0 0' }}>Require 4-digit PIN on app startup</p>
            </div>
            <button
              onClick={handleToggleLock}
              className="btn"
              style={{
                width: 'auto',
                padding: '8px 16px',
                borderRadius: '12px',
                fontSize: '0.75rem',
                fontWeight: 'bold',
                border: '1px solid var(--border)',
                transition: 'all 0.2s',
                background: lockEnabled ? 'var(--negative-bg)' : 'var(--brand-light)',
                color: lockEnabled ? 'var(--negative)' : 'var(--brand-dark)',
                borderColor: lockEnabled ? '#FECACA' : 'transparent',
              }}
            >
              {lockEnabled ? 'Disable Lock' : 'Enable Lock'}
            </button>
          </div>

          {lockEnabled && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0', borderTop: '1px solid var(--border)', marginTop: '8px' }}>
              <div>
                <p style={{ color: 'var(--text-1)', fontSize: '0.875rem', fontWeight: '600', margin: 0 }}>Change PIN</p>
                <p style={{ color: 'var(--text-3)', fontSize: '0.75rem', margin: '2px 0 0' }}>Set a new 4-digit passcode</p>
              </div>
              <button
                onClick={() => { setNewPin(''); setConfirmPin(''); setSetupError(''); setShowPinSetup(true); }}
                className="btn btn-secondary"
                style={{ width: 'auto', padding: '8px 16px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold' }}
              >
                Change
              </button>
            </div>
          )}
        </div>

        
        <button
          onClick={() => exportAllExpenses(groups, allExpenses)}
          className="btn btn-secondary"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '16px', borderRadius: '16px', fontSize: '0.875rem', fontWeight: '600', boxShadow: 'var(--shadow-sm)' }}
        >
          <Download size={16} />
          Export All Expenses (CSV)
        </button>

        
        {showPinSetup && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)' }}>
            <div className="fade-up" style={{ width: '100%', maxWidth: '360px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '24px', padding: '24px', boxShadow: 'var(--shadow-lg)', position: 'relative' }}>
              <button
                onClick={() => setShowPinSetup(false)}
                style={{ position: 'absolute', top: '16px', right: '16px', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: 'var(--surface-3)', color: 'var(--text-3)', border: 'none', cursor: 'pointer' }}
              >
                <X size={15} />
              </button>
              <h3 style={{ color: 'var(--text-1)', fontWeight: '800', fontSize: '1.125rem', letterSpacing: '-0.025em', marginBottom: '8px', margin: 0 }}>Set App Lock PIN 🔒</h3>
              <p style={{ color: 'var(--text-3)', fontSize: '0.75rem', marginBottom: '16px', margin: '4px 0 0' }}>Enter a 4-digit passcode to protect your balances and transactions.</p>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span className="input-label">4-Digit PIN</span>
                  <input
                    type="password"
                    maxLength={4}
                    pattern="\d*"
                    value={newPin}
                    onChange={e => setNewPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter PIN"
                    className="input"
                    style={{ padding: '12px 16px', textAlign: 'center', fontSize: '1.25rem', fontWeight: 'bold', letterSpacing: '0.1em', fontFamily: 'monospace' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span className="input-label">Confirm PIN</span>
                  <input
                    type="password"
                    maxLength={4}
                    pattern="\d*"
                    value={confirmPin}
                    onChange={e => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Confirm PIN"
                    className="input"
                    style={{ padding: '12px 16px', textAlign: 'center', fontSize: '1.25rem', fontWeight: 'bold', letterSpacing: '0.1em', fontFamily: 'monospace' }}
                  />
                </div>

                {setupError && (
                  <p style={{ color: 'var(--negative)', fontSize: '12px', fontWeight: '600', textAlign: 'center', margin: '4px 0 0' }}>{setupError}</p>
                )}

                <button
                  type="button"
                  onClick={handleSavePin}
                  className="btn btn-primary"
                  style={{ padding: '14px', borderRadius: '16px', fontSize: '0.875rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '8px' }}
                >
                  <Check size={16} /> Save Passcode
                </button>
              </div>
            </div>
          </div>
        )}

        <p style={{ textAlign: 'center', color: 'var(--text-3)', opacity: 0.4, fontSize: '0.75rem', marginTop: '20px' }}>
          BALANCEIQ v1.0 · Your data is private & secure
        </p>
      </div>
    </Layout>
  );
}
