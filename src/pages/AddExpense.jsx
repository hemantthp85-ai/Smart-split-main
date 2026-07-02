import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Sparkles, Wand2, RefreshCw, AlertCircle } from 'lucide-react';
import Layout from '../components/Layout';
import SplitInput from '../components/SplitInput';
import { useApp } from '../context/AppContext';
import { CATEGORIES } from '../utils/localStorage';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';
import { suggestSplit } from '../utils/splitSuggestion';
import api from '../utils/api';

const SPLIT_TYPES  = ['equal', 'percentage', 'exact', 'shares'];
const SPLIT_LABELS = { equal: 'Equal', percentage: '%', exact: 'Exact ₹', shares: 'Shares' };

export default function AddExpense() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { currentUser, groups, addExpense, getGroupExpenses, fetchGroupExpenses } = useApp();

  const group = useMemo(() => groups.find(g => g.id === groupId), [groups, groupId]);
  const members = useMemo(() => (group?.members || []).map(m => typeof m === 'string' ? m : m.name), [group]);
  const expenses = useMemo(() => getGroupExpenses(groupId), [getGroupExpenses, groupId]);

  useEffect(() => {
    if (groupId) {
      fetchGroupExpenses(groupId);
    }
  }, [groupId, fetchGroupExpenses]);

  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [paidBy, setPaidBy] = useState(currentUser?.name || '');
  const [splitType, setSplitType] = useState('equal');
  const [splits, setSplits] = useState({});
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [smartAddOpen, setSmartAddOpen] = useState(false);
  const [smartInput, setSmartInput] = useState('');
  const [parsing, setParsing] = useState(false);
  const [smartPreview, setSmartPreview] = useState(null);

  const suggestion = useMemo(() => {
    if (Number(amount) > 0 && category) {
      return suggestSplit(expenses, category, groupId, members);
    }
    return null;
  }, [expenses, category, groupId, members, amount]);

  const handleApplySuggestion = () => {
    if (suggestion) {
      setSplitType(suggestion.split_type);
      if (suggestion.split_type === 'equal') {
        const eqSplits = {};
        members.forEach(m => {
          eqSplits[m] = suggestion.splits.some(s => s.name.toLowerCase() === m.toLowerCase());
        });
        setSplits(eqSplits);
      } else {
        const valMap = {};
        suggestion.splits.forEach(s => {
          valMap[s.name] = s.amount;
        });
        setSplits(valMap);
      }
    }
  };

  const handleSmartParse = async () => {
    if (!smartInput.trim()) return;
    setParsing(true);
    setError('');
    setSmartPreview(null);
    try {
      const res = await api.post('/ai/parse-expense', {
        text: smartInput.trim(),
        group_id: groupId
      });
      setSmartPreview(res.data);
    } catch (err) {
      setError(err.message || 'Failed to parse natural language. Try another sentence.');
    } finally {
      setParsing(false);
    }
  };

  const handleApplySmartAdd = () => {
    if (!smartPreview) return;
    setDescription(smartPreview.description || 'Expense');
    setAmount((smartPreview.amount || 0).toString());
    setCategory(smartPreview.category || 'Other');
    setPaidBy(smartPreview.paid_by?.name || currentUser?.name || '');
    setSplitType(smartPreview.split_type || 'equal');

    const newSplits = {};
    if (smartPreview.split_type === 'equal') {
      members.forEach(m => {
        newSplits[m] = smartPreview.split_members.some(sm => sm.name.toLowerCase() === m.toLowerCase());
      });
    } else {
      const count = smartPreview.split_members.length || 1;
      const share = (smartPreview.amount || 0) / count;
      members.forEach(m => {
        const included = smartPreview.split_members.some(sm => sm.name.toLowerCase() === m.toLowerCase());
        if (smartPreview.split_type === 'percentage') {
          newSplits[m] = included ? Math.round((100 / count) * 100) / 100 : 0;
        } else if (smartPreview.split_type === 'shares') {
          newSplits[m] = included ? 1 : 0;
        } else {
          newSplits[m] = included ? Math.round(share * 100) / 100 : 0;
        }
      });
    }
    setSplits(newSplits);
    setSmartPreview(null);
    setSmartInput('');
    setSmartAddOpen(false);
  };

  const validateSplits = () => {
    const total = Object.values(splits).reduce((s, v) => s + (Number(v) || 0), 0);
    const amt = Number(amount);
    if (splitType === 'percentage' && Math.abs(total - 100) > 0.5) return 'Percentages must add up to 100%';
    if (splitType === 'exact' && Math.abs(total - amt) > 0.5) return `Exact amounts must add up to ₹${amt}`;
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!description.trim()) return setError('Please enter a description');
    if (!amount || Number(amount) <= 0) return setError('Please enter a valid amount');
    if (!paidBy) return setError('Please select who paid');
    const splitError = validateSplits();
    if (splitError) return setError(splitError);
    
    setSaving(true);
    try {
      await addExpense(groupId, {
        description: description.trim(),
        amount: Number(amount),
        category,
        paidBy,
        date,
        splitType,
        splits
      });
      if (Capacitor.isNativePlatform()) {
        try {
          await Haptics.notification({ type: NotificationType.Success });
        } catch (e) {
          console.warn('Haptics failed', e);
        }
      }
      navigate(`/group/${groupId}`);
    } catch (err) {
      setSaving(false);
      setError(err.message || 'Failed to add expense');
    }
  };

  if (!group) return null;  return (
    <Layout title="Add Expense" showBack>
      <div className="page-scroll" style={{ overflowY: 'auto', background: 'var(--bg)', padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        
        <div style={{ background: 'var(--surface)', borderRadius: '16px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)', overflow: 'hidden', transition: 'all 0.2s' }}>
          <button 
            type="button"
            onClick={() => setSmartAddOpen(!smartAddOpen)}
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', fontWeight: 'bold', color: 'var(--text-1)', fontSize: '0.875rem', background: 'rgba(5, 150, 105, 0.04)', border: 'none', cursor: 'pointer', transition: 'all 0.2s' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--brand-dark)' }}>
              <Sparkles size={16} fill="currentColor" />
              ✨ SmartAdd Expense Parser
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--brand)', fontWeight: '600' }}>
              {smartAddOpen ? 'Close' : 'Try NLP'}
            </span>
          </button>

          {smartAddOpen && (
            <div className="fade-in" style={{ padding: '16px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <p style={{ color: 'var(--text-3)', fontSize: '0.75rem', lineHeight: '1.625' }}>
                Type a natural sentence like: <span style={{ fontWeight: '600', color: 'var(--text-2)', fontStyle: 'italic' }}>"Adhithya paid 4000 for diesel split equally between Rahul and Adhithya"</span>
              </p>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input 
                  type="text" value={smartInput} onChange={e => setSmartInput(e.target.value)}
                  placeholder="Rahul paid 500 for coffee split equally..."
                  className="input"
                  style={{ padding: '10px 12px', fontSize: '0.75rem', flex: 1, background: 'var(--surface-2)', borderColor: 'var(--border-2)', color: 'var(--text-1)' }}
                />
                <button
                  type="button" onClick={handleSmartParse} disabled={parsing || !smartInput.trim()}
                  className="btn btn-primary"
                  style={{ width: 'auto', padding: '10px 16px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, boxShadow: 'var(--shadow-sm)' }}
                >
                  {parsing ? <RefreshCw size={12} className="spinner" /> : <Wand2 size={12} />}
                  Parse
                </button>
              </div>

              
              {smartPreview && (
                <div className="fade-in" style={{ background: 'var(--brand-light)', borderRadius: '12px', padding: '16px', border: '1px solid var(--brand)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px solid rgba(5,150,105,0.1)' }}>
                    <span style={{ fontSize: '10px', fontWeight: 'bold', color: 'var(--brand-dark)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>SmartAdd Preview</span>
                    <span style={{ color: 'var(--brand-dark)', fontWeight: '900', fontSize: '0.875rem' }}>₹{smartPreview.amount}</span>
                  </div>
                  
                  <div style={{ fontSize: '0.75rem', color: 'var(--brand-dark)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <p>🎯 Description: <span style={{ fontWeight: 'bold', color: 'var(--text-1)' }}>{smartPreview.description}</span></p>
                    <p>👤 Paid By: <span style={{ fontWeight: 'bold', color: 'var(--text-1)' }}>{smartPreview.paid_by?.name || smartPreview.paid_by_name}</span></p>
                    <p>🍕 Category: <span style={{ fontWeight: 'bold', color: 'var(--text-1)' }}>{smartPreview.category}</span></p>
                    <p>✂️ Split: <span style={{ fontWeight: 'bold', color: 'var(--text-1)' }} className="capitalize">{smartPreview.split_type}</span></p>
                    <p>👥 Members: <span style={{ fontWeight: 'bold', color: 'var(--text-1)' }}>{smartPreview.members.join(', ')}</span></p>
                  </div>

                  <button
                    type="button" onClick={handleApplySmartAdd}
                    className="btn btn-primary"
                    style={{ width: '100%', padding: '8px 16px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 'bold', boxShadow: 'var(--shadow-sm)' }}
                  >
                    Confirm & Apply
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label className="input-label" style={{ margin: 0 }}>Description</label>
            <input 
              type="text" value={description} onChange={e => setDescription(e.target.value)}
              placeholder="e.g. Seafood Lunch, WiFi Bill"
              className="input"
            />
          </div>

          
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label className="input-label" style={{ margin: 0 }}>Amount</label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', fontWeight: '900', color: 'var(--brand)', fontSize: '1.25rem' }}>₹</span>
              <input 
                type="number" value={amount} onChange={e => setAmount(e.target.value)}
                placeholder="0" min={1}
                className="input"
                style={{ paddingLeft: '36px', paddingRight: '16px', fontSize: '1.25rem', fontWeight: '900', textAlign: 'center', background: 'var(--surface-2)' }}
              />
            </div>
          </div>

          
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label className="input-label" style={{ margin: 0 }}>Category</label>
            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '8px', scrollbarWidth: 'none', snapType: 'x mandatory' }}>
              {CATEGORIES.map(cat => (
                <button 
                  key={cat.value} type="button" onClick={() => setCategory(cat.value)}
                  className={`chip ${category === cat.value ? 'active' : ''}`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label className="input-label" style={{ margin: 0 }}>Paid By</label>
            <select 
              value={paidBy} onChange={e => setPaidBy(e.target.value)}
              className="input"
              style={{ cursor: 'pointer' }}
            >
              {members.map(m => (
                <option key={m} value={m}>
                  {m} {m === currentUser?.name ? '(you)' : ''}
                </option>
              ))}
            </select>
          </div>

          
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label className="input-label" style={{ margin: 0 }}>Date</label>
            <input 
              type="date" value={date} onChange={e => setDate(e.target.value)}
              className="input"
            />
          </div>

          
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label className="input-label" style={{ margin: 0 }}>Split Type</label>
            
            <div style={{ display: 'flex', padding: '2px', borderRadius: '12px', background: 'var(--surface-3)' }}>
              {SPLIT_TYPES.map(type => (
                <button 
                  key={type} type="button" onClick={() => setSplitType(type)}
                  style={{ flex: 1, padding: '8px 0', border: 'none', cursor: 'pointer', borderRadius: '10px', fontSize: '0.75rem', fontWeight: 'bold', transition: 'all 0.2s', background: splitType === type ? 'var(--brand)' : 'transparent', color: splitType === type ? 'white' : 'var(--text-3)', boxShadow: splitType === type ? 'var(--shadow-sm)' : 'none' }}
                >
                  {SPLIT_LABELS[type]}
                </button>
              ))}
            </div>

            
            {suggestion && (
              <button
                type="button" onClick={handleApplySuggestion}
                style={{ width: '100%', textAlign: 'left', background: 'var(--brand-light)', border: '1px solid var(--brand)', padding: '10px', borderRadius: '12px', fontSize: '0.75rem', color: 'var(--brand-dark)', fontWeight: '600', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderStyle: 'solid', cursor: 'pointer', marginTop: '8px' }}
              >
                <span>{suggestion.message}</span>
                <span style={{ fontSize: '10px', background: 'var(--brand)', color: 'white', fontWeight: '800', padding: '2px 8px', borderRadius: '6px' }}>Apply</span>
              </button>
            )}

            {Number(amount) > 0 && members.length > 0 ? (
              <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                <SplitInput
                  splitType={splitType} members={members}
                  totalAmount={Number(amount)} value={splits} onChange={setSplits}
                />
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '16px 0', color: 'var(--text-4)', fontSize: '0.75rem', fontWeight: '500' }}>
                Enter an amount above to configure the split
              </div>
            )}
          </div>

          
          {error && (
            <div className="error-box" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.75rem' }}>
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          )}

          
          <button
            type="submit" disabled={saving}
            className="btn btn-primary"
            style={{ padding: '16px', borderRadius: '16px', fontSize: '16px', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', boxShadow: '0 4px 14px var(--brand-glow)' }}
          >
            {saving ? (
              <div className="spinner" />
            ) : (
              <><Check size={20} /> Save Expense</>
            )}
          </button>
        </form>
      </div>
    </Layout>
  );
}
