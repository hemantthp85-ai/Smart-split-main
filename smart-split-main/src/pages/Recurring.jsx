import { useState, useMemo, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { 
  Plus, RefreshCw, Calendar, Play, Pause, Trash2, Edit2, 
  AlertTriangle, CheckCircle2, X
} from 'lucide-react';
import Layout from '../components/Layout';
import SplitInput from '../components/SplitInput';
import { useApp } from '../context/AppContext';
import { CATEGORIES, formatINR, formatDate } from '../utils/localStorage';
import { recurringAPI } from '../utils/api';

const FREQUENCIES = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom', label: 'Custom (N days)' },
];

export default function Recurring() {
  const { groupId } = useParams();
  const { 
    groups, addRecurring, getRecurring, fetchRecurring, 
    getGroupExpenses, fetchGroupExpenses 
  } = useApp();

  const group = useMemo(() => groups.find(g => g.id === groupId), [groups, groupId]);
  const templates = useMemo(() => getRecurring(groupId) ?? [], [getRecurring, groupId]);
  const expenses = useMemo(() => getGroupExpenses(groupId) ?? [], [getGroupExpenses, groupId]);
  const membersList = useMemo(() => group?.members || [], [group]);
  const memberNames = useMemo(() => membersList.map(m => m.name), [membersList]);

  const [loadingData, setLoadingData] = useState(false);

  useEffect(() => {
    if (groupId) {
      Promise.resolve().then(() => {
        setLoadingData(true);
      });
      Promise.all([
        fetchRecurring(groupId).catch(() => {}),
        fetchGroupExpenses(groupId).catch(() => {}),
      ]).finally(() => {
        Promise.resolve().then(() => {
          setLoadingData(false);
        });
      });
    }
  }, [groupId, fetchRecurring, fetchGroupExpenses]);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Utilities');
  const [paidBy, setPaidBy] = useState('');
  const [frequency, setFrequency] = useState('monthly');
  const [customDays, setCustomDays] = useState('3');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState('');
  const [splitType, setSplitType] = useState('equal');
  const [splitValues, setSplitValues] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [triggering, setTriggering] = useState({});

  useEffect(() => {
    if (membersList.length > 0 && !paidBy) {
      Promise.resolve().then(() => {
        setPaidBy(membersList[0].name);
      });
    }
  }, [membersList, paidBy]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    
    if (!description.trim()) return setError('Please enter a description');
    if (!amount || Number(amount) <= 0) return setError('Please enter a valid amount');
    if (!paidBy) return setError('Please select a payer');
    if (frequency === 'custom' && (!customDays || Number(customDays) <= 0)) {
      return setError('Please enter a valid number of days');
    }

    setSubmitting(true);
    try {
      const groupMembersMap = {};
      membersList.forEach(m => { groupMembersMap[m.name] = m; });

      const finalSplits = Object.entries(splitValues).map(([name, val]) => {
        const m = groupMembersMap[name] || {};
        return {
          userId: m.userId || `local-${name}`,
          name: name,
          amount: Number(val) || 0
        };
      });

      const data = {
        description: description.trim(),
        amount: Number(amount),
        category,
        paidBy,
        frequency,
        custom_days: frequency === 'custom' ? Number(customDays) : null,
        start_date: new Date(startDate).toISOString(),
        end_date: endDate ? new Date(endDate).toISOString() : null,
        split_type: splitType,
        splits: finalSplits,
        status: 'active'
      };

      if (editingId) {
        await recurringAPI.update(editingId, {
          description: data.description,
          amount: data.amount,
          category: data.category,
          paid_by: membersList.find(m => m.name === paidBy),
          split_type: splitType,
          splits: finalSplits,
          frequency: frequency,
          custom_days: data.custom_days,
          end_date: data.end_date,
        });
        setEditingId(null);
      } else {
        await addRecurring(groupId, data);
      }

      setDescription('');
      setAmount('');
      setFrequency('monthly');
      setSplitType('equal');
      setShowForm(false);
      fetchRecurring(groupId);
    } catch (err) {
      setError(err.message || 'Failed to save recurring template');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete this recurring expense template?')) {
      try {
        await recurringAPI.delete(id);
        fetchRecurring(groupId);
      } catch (err) {
        alert(err.message || 'Failed to delete template');
      }
    }
  };

  const handleToggleStatus = async (item) => {
    const newStatus = item.status === 'active' ? 'paused' : 'active';
    try {
      await recurringAPI.update(item.id, { status: newStatus });
      fetchRecurring(groupId);
    } catch (err) {
      alert(err.message || 'Failed to update template status');
    }
  };

  const handleTriggerNow = async (id) => {
    if (triggering[id]) return;
    setTriggering(prev => ({ ...prev, [id]: true }));
    try {
      await recurringAPI.trigger(id);
      alert('Logged expense successfully!');
      fetchRecurring(groupId);
      fetchGroupExpenses(groupId);
    } catch (err) {
      alert(err.message || 'Failed to trigger recurring expense');
    } finally {
      setTriggering(prev => ({ ...prev, [id]: false }));
    }
  };

  const handleEditClick = (item) => {
    setEditingId(item.id);
    setDescription(item.description);
    setAmount(item.amount.toString());
    setCategory(item.category);
    setPaidBy(item.paid_by?.name || '');
    setFrequency(item.frequency);
    setCustomDays(item.custom_days?.toString() || '3');
    setStartDate(new Date(item.next_due || item.start_date || new Date()).toISOString().split('T')[0]);
    setEndDate(item.end_date ? new Date(item.end_date).toISOString().split('T')[0] : '');
    setSplitType(item.split_type);
    
    const splitMap = {};
    (item.splits || []).forEach(s => {
      splitMap[s.name] = s.amount;
    });
    setSplitValues(splitMap);
    setShowForm(true);
  };

  const getTemplateStatus = (item) => {
    if (item.status === 'paused') {
      return { label: 'PAUSED', style: { background: 'var(--warning-bg)', color: '#92400E', borderColor: '#FDE68A' } };
    }
    const nextDue = new Date(item.next_due);
    nextDue.setHours(0,0,0,0);
    const today = new Date();
    today.setHours(0,0,0,0);
    
    if (nextDue <= today) {
      return { label: 'OVERDUE', style: { background: 'var(--negative-bg)', color: '#991B1B', borderColor: '#FECACA' } };
    }
    return { label: 'ACTIVE', style: { background: 'var(--positive-bg)', color: '#065F46', borderColor: '#A7F3D0' } };
  };

  const timelineEvents = useMemo(() => {
    const events = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const limit = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

    templates.forEach(rec => {
      if (rec.status !== 'active' || !rec.next_due) return;
      
      let nextDue = new Date(rec.next_due);
      nextDue.setHours(0,0,0,0);

      let count = 0;
      while (nextDue <= limit && count < 10) {
        events.push({
          date: new Date(nextDue),
          description: rec.description,
          amount: rec.amount,
          id: rec.id,
          category: rec.category,
        });

        const next = new Date(nextDue);
        if (rec.frequency === 'daily') next.setDate(next.getDate() + 1);
        else if (rec.frequency === 'weekly') next.setDate(next.getDate() + 7);
        else if (rec.frequency === 'monthly') next.setMonth(next.getMonth() + 1);
        else if (rec.frequency === 'custom' && rec.custom_days) next.setDate(next.getDate() + rec.custom_days);
        else break; // safety
        
        nextDue = next;
        nextDue.setHours(0,0,0,0);
        count++;
      }
    });

    events.sort((a, b) => a.date - b.date);
    return events;
  }, [templates]);

  const historyLog = useMemo(() => {
    return expenses.filter(e => e.from_recurring || e.is_recurring);
  }, [expenses]);

  return (
    <Layout title="Recurring Bills" showBack>
      <div className="page-scroll" style={{ overflowY: 'auto', background: 'var(--bg)', padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: '24px' }}>

        {loadingData && templates.length === 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px 0', gap: '12px', color: 'var(--text-4)' }}>
            <RefreshCw size={18} className="spinner" />
            <span style={{ fontSize: '0.875rem' }}>Loading templates...</span>
          </div>
        )}
        
        
        <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '20px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'var(--brand-light)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <RefreshCw size={20} style={{ animation: 'spin 4s linear infinite' }} />
          </div>
          <div>
            <h4 style={{ fontWeight: 'bold', color: 'var(--text-1)', fontSize: '15px', marginBottom: '4px' }}>Set & Forget</h4>
            <p style={{ color: 'var(--text-3)', fontSize: '0.75rem', lineHeight: '1.625' }}>
              Auto-logs subscription costs, rents, and utility bills. Oversee active cycles and manually trigger bills early.
            </p>
          </div>
        </div>

        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontWeight: 'bold', color: 'var(--text-1)', fontSize: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Templates</h3>
          <button 
            onClick={() => { setShowForm(!showForm); setEditingId(null); }}
            className="btn btn-primary"
            style={{ width: 'auto', display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold', boxShadow: 'var(--shadow-sm)' }}
          >
            {showForm ? <X size={14} /> : <Plus size={14} />}
            {showForm ? 'Cancel' : 'New Template'}
          </button>
        </div>

        
        {showForm && (
          <div className="fade-in" style={{ background: 'var(--surface)', borderRadius: '16px', padding: '20px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-md)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h4 style={{ fontWeight: 'bold', color: 'var(--text-1)', fontSize: '0.875rem' }}>
              {editingId ? 'Edit Recurring Expense' : 'Create Recurring Expense'}
            </h4>
            
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label className="input-label" style={{ margin: 0 }}>Description</label>
                <input 
                  type="text" value={description} onChange={e => setDescription(e.target.value)}
                  placeholder="e.g. Apartment Rent, WiFi Bill"
                  className="input"
                />
              </div>

              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label className="input-label" style={{ margin: 0 }}>Amount</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-4)', fontWeight: 'bold', fontSize: '0.875rem' }}>₹</span>
                    <input 
                      type="number" value={amount} onChange={e => setAmount(e.target.value)}
                      placeholder="8,000"
                      className="input"
                      style={{ paddingLeft: '32px' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label className="input-label" style={{ margin: 0 }}>Frequency</label>
                  <select 
                    value={frequency} onChange={e => setFrequency(e.target.value)}
                    className="input"
                    style={{ cursor: 'pointer' }}
                  >
                    {FREQUENCIES.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
              </div>

              
              {frequency === 'custom' && (
                <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label className="input-label" style={{ margin: 0 }}>Trigger Every (Days)</label>
                  <input 
                    type="number" value={customDays} onChange={e => setCustomDays(e.target.value)}
                    placeholder="e.g. 3, 10"
                    className="input"
                  />
                </div>
              )}

              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label className="input-label" style={{ margin: 0 }}>Paid By</label>
                <select 
                  value={paidBy} onChange={e => setPaidBy(e.target.value)}
                  className="input"
                  style={{ cursor: 'pointer' }}
                >
                  {membersList.map(m => (
                    <option key={m.userId} value={m.name}>{m.name}</option>
                  ))}
                </select>
              </div>

              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label className="input-label" style={{ margin: 0 }}>Start Date</label>
                  <input 
                    type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
                    className="input"
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label className="input-label" style={{ margin: 0 }}>End Date (Opt)</label>
                  <input 
                    type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                    className="input"
                  />
                </div>
              </div>

              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label className="input-label" style={{ margin: 0 }}>Category</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {CATEGORIES.map(cat => (
                    <button 
                      key={cat.value} type="button" onClick={() => setCategory(cat.value)}
                      className={`chip ${category === cat.value ? 'active' : ''}`}
                    >
                      {cat.emoji} {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                <label className="input-label" style={{ margin: 0 }}>Split Configuration</label>
                
                <div style={{ display: 'flex', padding: '2px', borderRadius: '12px', background: 'var(--surface-3)', marginBottom: '12px' }}>
                  {['equal', 'percentage', 'exact', 'shares'].map(type => (
                    <button
                      key={type} type="button" onClick={() => setSplitType(type)}
                      style={{ flex: 1, padding: '6px 0', border: 'none', cursor: 'pointer', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 'bold', transition: 'all 0.2s', background: splitType === type ? 'var(--surface)' : 'transparent', color: splitType === type ? 'var(--text-1)' : 'var(--text-3)', boxShadow: splitType === type ? 'var(--shadow-sm)' : 'none' }}
                    >
                      {type}
                    </button>
                  ))}
                </div>

                <div style={{ background: 'var(--surface-2)', padding: '12px', borderRadius: '16px', border: '1px solid var(--border)' }}>
                  <SplitInput 
                    splitType={splitType}
                    members={memberNames}
                    totalAmount={Number(amount) || 0}
                    value={splitValues}
                    onChange={setSplitValues}
                  />
                </div>
              </div>

              
              {error && (
                <div className="error-box" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.75rem' }}>
                  <AlertTriangle size={14} />
                  <span>{error}</span>
                </div>
              )}

              
              <button 
                type="submit" disabled={submitting}
                className="btn btn-primary"
                style={{ borderRadius: '12px', padding: '14px', fontSize: '0.875rem', fontWeight: 'bold', boxShadow: 'var(--shadow-sm)' }}
              >
                {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Create Template'}
              </button>
            </form>
          </div>
        )}

        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {templates.length === 0 ? (
            <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '32px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', textAlign: 'center' }}>
              <Calendar style={{ margin: '0 auto 12px', color: 'var(--text-4)' }} size={32} />
              <p style={{ color: 'var(--text-2)', fontWeight: 'bold', fontSize: '0.875rem', marginBottom: '4px' }}>No templates found</p>
              <p style={{ color: 'var(--text-3)', fontSize: '0.75rem' }}>Create your first recurring template to auto-log dues.</p>
            </div>
          ) : (
            templates.map(item => {
              const status = getTemplateStatus(item);
              return (
                <div key={item.id} style={{ background: 'var(--surface)', borderRadius: '16px', padding: '20px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <h4 style={{ fontWeight: 'bold', color: 'var(--text-1)', fontSize: '1rem' }}>{item.description}</h4>
                      <p style={{ color: 'var(--brand)', fontWeight: '800', fontSize: '0.875rem', marginTop: '2px' }}>
                        {formatINR(item.amount)} · <span className="capitalize">{item.frequency}</span>
                      </p>
                    </div>
                    <span style={{
                      textTransform: 'uppercase',
                      fontSize: '10px',
                      fontWeight: '800',
                      padding: '2px 10px',
                      borderRadius: '999px',
                      border: '1px solid',
                      ...status.style
                    }}>
                      {status.label}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <p>Paid by: <span style={{ fontWeight: '600', color: 'var(--text-2)' }}>{item.paid_by?.name}</span> · Split: <span className="capitalize">{item.split_type}</span></p>
                    {item.last_triggered && <p>Last logged: <span style={{ fontWeight: '600', color: 'var(--text-2)' }}>{formatDate(item.last_triggered)}</span></p>}
                    {item.next_due && <p>Next due: <span style={{ fontWeight: '600', color: 'var(--text-2)' }}>{formatDate(item.next_due)}</span></p>}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                    <button 
                      onClick={() => handleToggleStatus(item)}
                      className="btn btn-secondary"
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: '600', background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                    >
                      {item.status === 'active' ? <Pause size={12} /> : <Play size={12} />}
                      {item.status === 'active' ? 'Pause' : 'Resume'}
                    </button>
                    
                    <button 
                      onClick={() => handleEditClick(item)}
                      className="btn btn-secondary"
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: '600', background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                    >
                      <Edit2 size={12} />
                      Edit
                    </button>

                    <button 
                      onClick={() => handleDelete(item.id)}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '36px', height: '36px', borderRadius: '12px', background: 'var(--negative-bg)', border: '1px solid #FECACA', color: 'var(--negative)', cursor: 'pointer', transition: 'all 0.2s' }}
                    >
                      <Trash2 size={13} />
                    </button>

                    <button 
                      onClick={() => handleTriggerNow(item.id)}
                      disabled={!!triggering[item.id] || !!item.triggered_today}
                      className="btn btn-primary"
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: '600', boxShadow: 'var(--shadow-sm)' }}
                    >
                      <Play size={12} fill="currentColor" />
                      {triggering[item.id] ? 'Adding...' : 'Trigger Now'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        
        {timelineEvents.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontWeight: 'bold', color: 'var(--text-1)', fontSize: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>30-Day Timeline</h3>
            <div style={{ background: 'var(--surface)', borderRadius: '16px', padding: '20px 20px 20px 32px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', position: 'relative', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              <div style={{ position: 'absolute', left: '16px', top: '24px', bottom: '24px', width: '2px', background: 'var(--border)' }} />

              {timelineEvents.map((ev, i) => {
                const isToday = new Date(ev.date).toDateString() === new Date().toDateString();
                return (
                  <div key={`${ev.id}-${i}`} style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    
                    <div style={{ position: 'absolute', left: '-22px', top: '6px', width: '10px', height: '10px', borderRadius: '50%', border: '2px solid var(--surface)', background: isToday ? 'var(--positive)' : 'var(--border-2)' }} />
                    
                    <div>
                      <p style={{ fontWeight: 'bold', color: 'var(--text-2)', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                        {isToday ? 'TODAY' : ev.date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                      </p>
                      <p style={{ color: 'var(--text-1)', fontSize: '0.875rem', fontWeight: '600', marginTop: '2px' }}>{ev.description}</p>
                    </div>

                    <span style={{ fontWeight: 'bold', color: 'var(--text-1)', fontSize: '0.875rem', background: 'var(--surface-2)', padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                      {formatINR(ev.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        
        {historyLog.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h3 style={{ fontWeight: 'bold', color: 'var(--text-1)', fontSize: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>History Log</h3>
            <div style={{ background: 'var(--surface)', borderRadius: '16px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)' }}>
              {historyLog.map((e, idx) => (
                <div key={e.id} style={{ padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: idx < historyLog.length - 1 ? '1px solid var(--border)' : 'none' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--brand-light)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <CheckCircle2 size={14} />
                    </div>
                    <div>
                      <p style={{ fontWeight: '600', color: 'var(--text-2)', fontSize: '0.875rem' }}>{e.description}</p>
                      <p style={{ color: 'var(--text-3)', fontSize: '10px' }}>Logged automatically on {formatDate(e.date)}</p>
                    </div>
                  </div>
                  <span style={{ fontWeight: 'bold', color: 'var(--text-1)', fontSize: '0.875rem' }}>
                    {formatINR(e.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </Layout>
  );
}
