import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, CheckCircle2, ChevronDown, ChevronUp, Zap, Sparkles, Award, FileText, Share2 } from 'lucide-react';
import Layout from '../components/Layout';
import { useApp } from '../context/AppContext';
import { formatINR, getAvatarColor, getCategoryEmoji } from '../utils/localStorage';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { groupsAPI, settlementsAPI } from '../utils/api';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
import { generateUPILink } from '../utils/upiHelper';

export default function GroupSummary() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { currentUser, groups } = useApp();

  const group = useMemo(() => groups.find(g => g.id === groupId), [groups, groupId]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summaryData, setSummaryData] = useState(null);

  const [settledSteps, setSettledSteps] = useState({}); // stepIndex -> boolean
  const [localBalances, setLocalBalances] = useState([]); // Array of member balances modified locally
  const [localSteps, setLocalSteps] = useState([]); // Copy of settlement steps from backend
  const [expandedExpenses, setExpandedExpenses] = useState({}); // expenseId -> boolean
  const [showAllExpenses, setShowAllExpenses] = useState(false);
  const [rawExpenses, setRawExpenses] = useState([]);

  useEffect(() => {
    async function loadSummary() {
      if (!groupId) return;
      try {
        setLoading(true);
        setError('');
        const res = await groupsAPI.summary(groupId);
        setSummaryData(res.data);
        setLocalBalances(res.data.member_balances || []);
        setLocalSteps(res.data.settlement_steps || []);
        
        const expRes = await groupsAPI.get(groupId); // includes raw expenses
        setRawExpenses(expRes.data.expenses || []);
      } catch (err) {
        console.error('Failed to load summary', err);
        setError(err.message || 'Failed to load group summary');
      } finally {
        setLoading(false);
      }
    }
    loadSummary();
  }, [groupId]);

  const handleToggleSettlementStep = (index) => {
    const isSettled = !settledSteps[index];
    const newSettledSteps = { ...settledSteps, [index]: isSettled };
    setSettledSteps(newSettledSteps);

    let updatedBalances = [...summaryData.member_balances];
    
    const localSettlementAdjustments = {};
    updatedBalances.forEach(b => {
      localSettlementAdjustments[b.userId] = 0;
    });

    Object.entries(newSettledSteps).forEach(([idx, val]) => {
      if (val) {
        const sStep = localSteps[idx];
        localSettlementAdjustments[sStep.from_user.userId] += sStep.amount;
        localSettlementAdjustments[sStep.to_user.userId] -= sStep.amount;
      }
    });

    const finalBalances = updatedBalances.map(b => {
      const adjustment = localSettlementAdjustments[b.userId] || 0;
      const newPaid = b.total_paid + adjustment;
      const newBalance = newPaid - b.total_owed;
      return {
        ...b,
        total_paid: Math.round(newPaid * 100) / 100,
        balance: Math.round(newBalance * 100) / 100,
        status: newBalance > 0.5 ? 'receives' : newBalance < -0.5 ? 'owes' : 'settled'
      };
    });

    setLocalBalances(finalBalances);
  };

  const isAllCleared = useMemo(() => {
    if (localSteps.length === 0) return true;
    return localSteps.every((_, idx) => settledSteps[idx] === true);
  }, [localSteps, settledSteps]);

  const toggleExpenseExpand = (id) => {
    setExpandedExpenses(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const chartData = useMemo(() => {
    if (!summaryData?.category_totals) return [];
    return Object.entries(summaryData.category_totals)
      .map(([name, amount]) => ({ name, amount: Math.round(amount) }))
      .sort((a, b) => b.amount - a.amount);
  }, [summaryData]);

  const handleExportCSV = () => {
    if (!summaryData || !localBalances) return;

    const headers = ['Member Name', 'Total Paid (INR)', 'Total Owed (INR)', 'Net Balance (INR)', 'Status'];
    const rows = localBalances.map(m => [
      `"${m.name}"`,
      m.total_paid.toFixed(2),
      m.total_owed.toFixed(2),
      m.balance.toFixed(2),
      m.status
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `balanceiq_${group?.name?.toLowerCase().replace(/\s+/g, '_')}_summary.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPDF = () => {
    if (!summaryData || !localBalances) return;

    const doc = new jsPDF();
    const dateStr = new Date().toLocaleDateString();

    doc.setFillColor(5, 150, 105); // Emerald Green primary block header
    doc.rect(0, 0, 220, 45, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text('BALANCEIQ', 14, 20);
    
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(209, 250, 229); // emerald-light text
    doc.text('Group Spending & Settlement Summary', 14, 27);
    
    doc.setFontSize(9);
    doc.setTextColor(200, 200, 200);
    doc.text(`Generated on ${dateStr}`, 14, 34);

    doc.setTextColor(50, 50, 50);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Overview', 14, 55);

    const overviewHeaders = [['Property', 'Value']];
    const overviewData = [
      ['Group Name', summaryData.group_name],
      ['Total Spent', `INR ${summaryData.grand_total.toFixed(2)}`],
      ['Total Transactions', `${summaryData.expense_count}`],
      ['Group Members', `${summaryData.member_count}`],
      ['Date Range', summaryData.date_range ? `${summaryData.date_range.start} to ${summaryData.date_range.end}` : 'N/A']
    ];

    doc.autoTable({
      startY: 59,
      head: overviewHeaders,
      body: overviewData,
      theme: 'grid',
      headStyles: { fillColor: [5, 150, 105] }, // Emerald primary
      styles: { fontSize: 9 }
    });

    doc.text('Member Dues Breakdown', 14, doc.lastAutoTable.finalY + 12);
    const balanceHeaders = [['Member', 'Total Paid (INR)', 'Your Share (INR)', 'Net Balance (INR)', 'Status']];
    const balanceData = localBalances.map(m => [
      m.name,
      m.total_paid.toFixed(2),
      m.total_owed.toFixed(2),
      m.balance.toFixed(2),
      m.status.toUpperCase()
    ]);

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 16,
      head: balanceHeaders,
      body: balanceData,
      theme: 'striped',
      headStyles: { fillColor: [4, 120, 87] }, // Dark Emerald
      styles: { fontSize: 9 }
    });

    doc.addPage();
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('All Expenses & Share Breakdowns', 14, 15);

    const memberNames = localBalances.map(m => m.name);
    const expenseHeaders = [['Description', 'Category', 'Total (INR)', 'Paid By', 'Split Type', ...memberNames]];
    
    const expenseDataList = rawExpenses.map(e => {
      const desc = e.description || '';
      const cat = e.category || 'Other';
      const amt = e.amount || 0;
      const paidBy = e.paid_by?.name || e.paidBy || '';
      const splitType = e.split_type || 'equal';

      const memberShares = localBalances.map(m => {
        const split = e.splits?.find(sp => sp.userId === m.userId);
        return split ? split.amount.toFixed(2) : '0.00';
      });

      return [
        desc,
        cat,
        amt.toFixed(2),
        paidBy,
        splitType,
        ...memberShares
      ];
    });

    doc.autoTable({
      startY: 19,
      head: expenseHeaders,
      body: expenseDataList,
      theme: 'grid',
      headStyles: { fillColor: [5, 150, 105] }, // Emerald
      styles: { fontSize: 8 }
    });

    doc.addPage();
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Simplified Settlement Plan', 14, 15);

    const stepHeaders = [['Step', 'From Member', 'To Member', 'Amount (INR)', 'Receiver UPI ID']];
    const stepData = localSteps.map((s, idx) => [
      `Step ${idx + 1}`,
      s.from_user.name,
      s.to_user.name,
      s.amount.toFixed(2),
      s.to_user.upi_id || 'N/A'
    ]);

    doc.autoTable({
      startY: 19,
      head: stepHeaders,
      body: stepData,
      theme: 'grid',
      headStyles: { fillColor: [16, 185, 129] }, // Emerald-light
      styles: { fontSize: 9 }
    });

    const pages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(180, 180, 180);
      doc.text(`Page ${i} of ${pages}`, 180, 285);
      doc.text('Generated by BALANCEIQ · Settle debts instantly via UPI', 14, 285);
    }

    doc.save(`balanceiq_${group?.name?.toLowerCase().replace(/\s+/g, '_')}_summary.pdf`);
  };

  const handleShareSummary = async () => {
    if (!summaryData) return;
    const pendingDues = localSteps.filter((_, idx) => !settledSteps[idx]);
    
    let text = `📊 *${group?.name}* - BALANCEIQ Summary\n`;
    text += `Total Spending: ₹${summaryData.grand_total}\n\n`;
    text += `*Net Balances:*\n`;
    localBalances.forEach(b => {
      const sign = b.balance > 0 ? '+' : '';
      text += `• ${b.name}: ${sign}₹${b.balance} (${b.status})\n`;
    });
    
    text += `\n*Settlement Plan:*\n`;
    if (pendingDues.length === 0) {
      text += `🎉 All settled up! No dues remaining.\n`;
    } else {
      pendingDues.forEach((s, i) => {
        text += `${i + 1}. ${s.from_user.name} ──₹${s.amount}──▶ ${s.to_user.name}\n`;
      });
    }

    text += `\nShared via BALANCEIQ 🚀`;

    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share({
          title: `${group?.name} Summary`,
          text: text,
          dialogTitle: 'Share Summary'
        });
      } catch (e) {
        console.warn('Native share failed', e);
      }
    } else if (navigator.share) {
      try {
        await navigator.share({
          title: `${group?.name} Summary`,
          text: text,
        });
      } catch (e) {
        console.warn('Web share failed', e);
      }
    } else {
      navigator.clipboard.writeText(text);
      alert('Summary copied to clipboard!');
    }
  };

  const hasIncompleteSplits = useMemo(() => {
    return rawExpenses.some(e => {
      if (e.split_type === 'percentage') {
        const total = e.splits?.reduce((s, sp) => s + (Number(sp.amount) || 0), 0) || 0;
        return Math.abs(total - e.amount) > 1.5; // tolerance
      }
      return false;
    });
  }, [rawExpenses]);

  if (loading) {
    return (
      <Layout title="Summary" showBack>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '128px 0' }}>
          <div className="spinner" style={{ width: '40px', height: '40px', border: '4px solid var(--border-medium)', borderTopColor: 'var(--brand-primary)', borderRadius: '50%', marginBottom: '16px' }} />
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Calculating summary...</p>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Summary" showBack>
        <div style={{ padding: '40px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>⚠️</div>
          <p style={{ color: 'var(--negative)', fontWeight: 'bold', marginBottom: '16px' }}>{error}</p>
          <button onClick={() => navigate(-1)} style={{ padding: '8px 16px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-light)', borderRadius: '12px', color: 'var(--text-primary)', fontSize: '14px', fontWeight: 'bold', boxShadow: 'var(--shadow-sm)', cursor: 'pointer' }}>
            Go Back
          </button>
        </div>
      </Layout>
    );
  }

  if (!summaryData) return null;

  return (
    <Layout title={`${summaryData.group_name} Summary`} showBack>
      
      {/* Celebration overlay when all cleared */}
      {isAllCleared && localSteps.length > 0 && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)' }}>
          <div style={{ width: '100%', maxWidth: '370px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-light)', borderRadius: '32px', padding: '24px', textAlign: 'center', boxShadow: 'var(--shadow-lg)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ width: '64px', height: '64px', backgroundColor: 'var(--brand-light)', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '20px' }}>
              <Award size={32} style={{ color: 'var(--brand-dark)' }} />
            </div>
            <h2 style={{ color: 'var(--text-primary)', fontWeight: 900, fontSize: '24px', letterSpacing: '-0.025em', marginBottom: '8px' }}>🎉 All Cleared!</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '24px', lineHeight: 1.625 }}>
              Every member has paid their fair share. No pending dues in this group.
            </p>

            <button
              onClick={handleShareSummary}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '14px 0', borderRadius: '16px', backgroundColor: '#F9FAFB', border: '1px solid #F3F4F6', color: 'var(--text-primary)', fontWeight: 'bold', fontSize: '14px', marginBottom: '12px', cursor: 'pointer', transition: 'all 0.15s' }}
            >
              <Share2 size={16} />
              Share Summary
            </button>
            <button
              onClick={() => navigate(`/group/${groupId}`)}
              className="btn btn-primary"
              style={{ padding: '14px 0', borderRadius: '16px', fontWeight: 800, fontSize: '14px' }}
            >
              Back to Group
            </button>
          </div>
        </div>
      )}

      <div className="animate-fade-up" style={{ padding: '20px 16px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        {/* Warning Banner */}
        {hasIncompleteSplits && (
          <div style={{ borderRadius: '16px', padding: '16px', display: 'flex', alignItems: 'flex-start', gap: '12px', backgroundColor: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E' }}>
            <span style={{ fontSize: '16px', marginTop: '2px' }}>⚠️</span>
            <p style={{ fontSize: '12px', lineHeight: 1.625, fontWeight: 600 }}>
              Some expenses have incomplete splits — calculations and totals may be slightly inaccurate.
            </p>
          </div>
        )}

        {/* ── SECTION 1: OVERVIEW CARD ── */}
        <div
          style={{ borderRadius: '24px', padding: '20px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-light)', boxShadow: 'var(--shadow-sm)', position: 'relative', overflow: 'hidden' }}
        >
          <div style={{ position: 'absolute', top: 0, right: 0, width: '96px', height: '96px', backgroundColor: 'var(--brand-light)', borderRadius: '50%', filter: 'blur(24px)', pointerEvents: 'none' }} />
          <h3 style={{ color: 'var(--text-secondary)', fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '6px' }}>Overview</h3>
          <h2 style={{ color: 'var(--text-primary)', fontWeight: 900, fontSize: '20px', letterSpacing: '-0.025em', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            🏠 {summaryData.group_name}
          </h2>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px' }}>
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Spent</p>
              <p style={{ color: 'var(--brand-primary)', fontWeight: 900, fontSize: '18px', letterSpacing: '-0.025em', marginTop: '2px' }}>
                {formatINR(summaryData.grand_total)}
              </p>
            </div>
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Expenses</p>
              <p style={{ color: 'var(--text-primary)', fontWeight: 900, fontSize: '18px', letterSpacing: '-0.025em', marginTop: '2px' }}>
                {summaryData.expense_count} txns
              </p>
            </div>
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Members</p>
              <p style={{ color: 'var(--text-primary)', fontWeight: 900, fontSize: '18px', letterSpacing: '-0.025em', marginTop: '2px' }}>
                {summaryData.member_count} people
              </p>
            </div>
            <div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Active Range</p>
              <p style={{ color: 'var(--text-primary)', fontWeight: 'bold', fontSize: '12px', letterSpacing: '-0.025em', marginTop: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {summaryData.date_range ? `${summaryData.date_range.start} - ${summaryData.date_range.end}` : 'No date range'}
              </p>
            </div>
          </div>
        </div>

        {/* ── SECTION 2: SPENDING BY CATEGORY ── */}
        {chartData.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ color: 'var(--text-secondary)', fontSize: '11px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'block', paddingLeft: '4px' }}>
              Category Breakdown
            </label>
            <div
              style={{ borderRadius: '16px', padding: '16px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-light)', boxShadow: 'var(--shadow-sm)' }}
            >
              <ResponsiveContainer width="100%" height={chartData.length * 40 + 20}>
                <BarChart
                  data={chartData}
                  layout="vertical"
                  margin={{ top: 5, right: 10, left: -20, bottom: 5 }}
                >
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--text-secondary)', fontSize: 11, fontWeight: 'bold' }}
                    width={80}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--bg-hover)' }}
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div style={{ backgroundColor: '#FFFFFF', border: '1px solid var(--border-light)', padding: '6px 12px', borderRadius: '12px', boxShadow: 'var(--shadow-md)' }}>
                            <p style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '12px' }}>{payload[0].name}</p>
                            <p style={{ color: 'var(--brand-primary)', fontWeight: 800, fontSize: '14px' }}>{formatINR(payload[0].value)}</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="amount" radius={[0, 8, 8, 0]} barSize={12}>
                    {chartData.map((_, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          index === 0
                            ? 'url(#brandGradient1)'
                            : index === 1
                            ? 'url(#brandGradient2)'
                            : 'url(#brandGradient3)'
                        }
                      />
                    ))}
                  </Bar>
                  {/* SVG gradients for recharts cells */}
                  <defs>
                    <linearGradient id="brandGradient1" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#059669" />
                      <stop offset="100%" stopColor="#047857" />
                    </linearGradient>
                    <linearGradient id="brandGradient2" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#10b981" />
                      <stop offset="100%" stopColor="#059669" />
                    </linearGradient>
                    <linearGradient id="brandGradient3" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#34d399" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                  </defs>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ── SECTION 3: MEMBER BALANCE CARDS ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <label style={{ color: 'var(--text-secondary)', fontSize: '11px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'block', paddingLeft: '4px' }}>
            Member Shares
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {localBalances.map((m) => {
              const colors = getAvatarColor(m.name);
              const isReceiving = m.balance > 0.01;
              const isOving = m.balance < -0.01;
              
              return (
                <div
                  key={m.userId}
                  style={{ borderRadius: '16px', padding: '16px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-light)', boxShadow: 'var(--shadow-sm)', display: 'flex', flexDirection: 'column', gap: '12px' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div
                        className="avatar avatar-sm"
                        style={{ backgroundColor: colors.bg, color: colors.text }}
                      >
                        {m.name.charAt(0)}
                      </div>
                      <div>
                        <h4 style={{ color: 'var(--text-primary)', fontWeight: 'bold', fontSize: '14px', lineHeight: 1 }}>{m.name}</h4>
                        <span style={{ fontSize: '9px', color: 'var(--text-secondary)', fontFamily: 'monospace', marginTop: '2px', display: 'block' }}>{m.upi_id || 'No UPI ID'}</span>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <div
                      style={{
                        padding: '4px 12px',
                        borderRadius: '9999px',
                        fontSize: '12px',
                        fontWeight: 900,
                        letterSpacing: '-0.025em',
                        ...isReceiving
                          ? { backgroundColor: 'var(--brand-light)', color: 'var(--brand-dark)' }
                          : isOving
                          ? { backgroundColor: '#FFF1F2', color: '#E11D48', border: '1px solid #FFE4E6' }
                          : { backgroundColor: '#F3F4F6', color: '#9CA3AF', border: '1px solid #E5E7EB' }
                      }}
                    >
                      {isReceiving
                        ? `Gets Back ₹${m.balance.toFixed(2)}`
                        : isOving
                        ? `Owes ₹${Math.abs(m.balance).toFixed(2)}`
                        : 'All Settled ✅'}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px', paddingTop: '8px', borderTop: '1px solid var(--border-light)', textAlign: 'center' }}>
                    <div>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase' }}>Total Paid</p>
                      <p style={{ color: 'var(--text-primary)', fontWeight: 800, fontSize: '12px', marginTop: '2px' }}>₹{m.total_paid.toFixed(2)}</p>
                    </div>
                    <div>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase' }}>Their Share</p>
                      <p style={{ color: 'var(--text-primary)', fontWeight: 800, fontSize: '12px', marginTop: '2px' }}>₹{m.total_owed.toFixed(2)}</p>
                    </div>
                    <div>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase' }}>Balance</p>
                      <p style={{ fontWeight: 800, fontSize: '12px', marginTop: '2px', color: m.balance > 0 ? 'var(--color-receive)' : m.balance < 0 ? 'var(--color-owe)' : '#9CA3AF' }}>
                        {m.balance > 0 ? '+' : ''}₹{m.balance.toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {/* Expenses paid list */}
                  <div style={{ paddingTop: '8px', borderTop: '1px solid var(--border-light)' }}>
                    <p style={{ fontSize: '10px', color: 'var(--text-secondary)', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>Expenses Paid:</p>
                    {m.expenses_paid && m.expenses_paid.length > 0 ? (
                      <ul style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {m.expenses_paid.map((e, idx) => (
                          <li key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                            <span style={{ color: 'var(--text-secondary)' }}>• {e.description}</span>
                            <span style={{ color: 'var(--text-primary)', fontFamily: 'monospace' }}>₹{e.amount}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p style={{ color: 'var(--text-secondary)', fontSize: '12px', fontStyle: 'italic' }}>No expenses paid</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── SECTION 4: SETTLEMENT PLAN (CHECKLIST) ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ paddingLeft: '4px' }}>
            <label style={{ color: 'var(--text-secondary)', fontSize: '11px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'block' }}>
              How to Settle Up
            </label>
            <span style={{ fontSize: '10px', color: 'var(--text-secondary)', display: 'block', marginTop: '2px' }}>
              Fewest possible transactions to clear all debts
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {localSteps.length === 0 ? (
              <div style={{ borderRadius: '16px', padding: '24px', border: '1px solid var(--border-light)', textAlign: 'center', backgroundColor: 'var(--bg-primary)', boxShadow: 'var(--shadow-sm)' }}>
                <div style={{ fontSize: '30px', marginBottom: '8px' }}>🎉</div>
                <p style={{ color: 'var(--text-primary)', fontWeight: 'bold', fontSize: '14px' }}>No dues remaining!</p>
                <p style={{ color: 'var(--text-secondary)', fontSize: '12px', marginTop: '4px' }}>This group is fully balanced.</p>
              </div>
            ) : (
              localSteps.map((s, idx) => {
                const isSettled = settledSteps[idx];
                const fallbackUpiId = s.to_user.upi_id || `${s.to_user.name.toLowerCase().replace(/\s+/g, '.')}@upi`;
                const cleanUpiLink = s.upi_link || generateUPILink(fallbackUpiId, s.to_user.name, s.amount);
                
                return (
                  <div
                    key={idx}
                    style={{
                      borderRadius: '16px',
                      border: '1px solid',
                      padding: '16px',
                      transition: 'all 0.3s',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                      ...isSettled
                        ? { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', opacity: 0.8 }
                        : { backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border-light)', boxShadow: 'var(--shadow-sm)' }
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '10px', color: 'var(--text-secondary)', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        STEP {idx + 1}
                      </span>
                      {isSettled && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: 'bold', color: '#059669', backgroundColor: '#D1FAE5', padding: '2px 8px', borderRadius: '4px' }}>
                          ✅ SETTLED
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ color: 'var(--text-primary)', fontWeight: 'bold', fontSize: '14px' }}>{s.from_user.name}</span>
                        <span style={{ fontSize: '9px', color: 'var(--text-secondary)', fontWeight: 600 }}>Payee</span>
                      </div>
                      
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, padding: '0 16px' }}>
                        <span style={{ fontWeight: 900, fontSize: '16px', letterSpacing: '-0.025em', color: isSettled ? 'var(--brand-primary)' : '#047857' }}>
                          ₹{s.amount}
                        </span>
                        <div style={{ width: '100%', height: '1px', backgroundColor: 'var(--border-medium)', position: 'relative', margin: '4px 0' }}>
                          <div style={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', borderLeft: '6px solid var(--text-secondary)' }} />
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                        <span style={{ color: 'var(--text-primary)', fontWeight: 'bold', fontSize: '14px' }}>{s.to_user.name}</span>
                        <span style={{ fontSize: '9px', color: 'var(--text-secondary)', fontWeight: 600 }}>Receiver</span>
                      </div>
                    </div>

                    <div style={{ fontSize: '10px', color: 'var(--text-secondary)', borderTop: '1px solid var(--border-light)', paddingTop: '8px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      UPI VPA: <span style={{ fontFamily: 'monospace', color: 'var(--text-primary)', fontWeight: 'bold' }}>{s.to_user.upi_id || 'N/A'}</span>
                    </div>

                    {/* Step Actions */}
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {!isSettled && (
                        <button
                          onClick={() => { window.location.href = cleanUpiLink; }}
                          className="btn btn-primary"
                          style={{ flex: 1, padding: '8px 0', borderRadius: '12px', fontSize: '12px', fontWeight: 900 }}
                        >
                          <Zap size={11} fill="white" />
                          Pay via UPI
                        </button>
                      )}
                      <button
                        onClick={() => handleToggleSettlementStep(idx)}
                        style={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          padding: '8px 0',
                          borderRadius: '12px',
                          fontSize: '12px',
                          fontWeight: 'bold',
                          transition: 'all 0.15s',
                          border: '1px solid',
                          ...isSettled
                            ? { backgroundColor: 'transparent', borderColor: 'var(--border-light)', color: 'var(--text-secondary)' }
                            : { backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-medium)', color: 'var(--text-primary)' }
                        }}
                      >
                        <CheckCircle2 size={12} className={isSettled ? 'text-[var(--brand-primary)]' : 'text-gray-400'} />
                        {isSettled ? 'Mark Pending' : 'Mark Settled'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* ── SECTION 5: COLLAPSIBLE EXPENSE DETAIL TABLE ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <button
            onClick={() => setShowAllExpenses(!showAllExpenses)}
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', borderRadius: '16px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-light)', color: 'var(--text-primary)', fontWeight: 800, fontSize: '14px', boxShadow: 'var(--shadow-sm)', transition: 'all 0.15s', cursor: 'pointer' }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={16} style={{ color: 'var(--brand-primary)' }} />
              View All Expenses
            </span>
            {showAllExpenses ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          {showAllExpenses && (
            <div style={{ borderRadius: '16px', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-primary)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-light)', backgroundColor: '#F9FAFB', color: 'var(--text-secondary)', fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      <th style={{ padding: '12px' }}>Description</th>
                      <th style={{ padding: '12px', textAlign: 'right' }}>Amount</th>
                      <th style={{ padding: '12px' }}>Paid By</th>
                      <th style={{ padding: '12px' }}>Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rawExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ padding: '16px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '12px', fontStyle: 'italic' }}>
                          No expenses recorded
                        </td>
                      </tr>
                    ) : (
                      rawExpenses.map((e) => {
                        const isExpanded = expandedExpenses[e.id];
                        const dateText = e.date ? new Date(e.date).toLocaleDateString() : '';
                        
                        return (
                          <React.Fragment key={e.id}>
                            <tr
                              onClick={() => toggleExpenseExpand(e.id)}
                              style={{ borderBottom: '1px solid var(--border-light)', fontSize: '12px', cursor: 'pointer', transition: 'background-color 0.15s' }}
                            >
                              <td style={{ padding: '12px' }}>
                                <p style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{e.description}</p>
                                <span style={{ fontSize: '9px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>{dateText}</span>
                              </td>
                              <td style={{ padding: '12px', textAlign: 'right', fontWeight: 'bold', color: 'var(--text-primary)' }}>
                                {formatINR(e.amount)}
                              </td>
                              <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>{e.paid_by?.name || e.paidBy}</td>
                              <td style={{ padding: '12px', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>{e.split_type || 'equal'}</td>
                            </tr>
                            
                            {/* Expandable splits row */}
                            {isExpanded && (
                              <tr style={{ backgroundColor: '#F9FAFB', borderBottom: '1px solid var(--border-light)' }}>
                                <td colSpan={4} style={{ padding: '12px' }}>
                                  <div style={{ backgroundColor: '#FFFFFF', borderRadius: '12px', padding: '12px', border: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: '6px', boxShadow: 'var(--shadow-sm)' }}>
                                    <p style={{ fontSize: '10px', color: 'var(--text-secondary)', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                                      Split Details:
                                    </p>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                                      {e.splits?.map((s, idx) => (
                                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                                          <span style={{ color: 'var(--text-secondary)' }}>{s.name}</span>
                                          <span style={{ color: 'var(--text-primary)', fontFamily: 'monospace' }}>₹{s.amount.toFixed(2)}</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* ── SECTION 6: EXPORT OPTIONS ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px', paddingTop: '16px', borderTop: '1px solid var(--border-light)' }}>
          <button
            onClick={handleExportPDF}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px 0', borderRadius: '16px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontWeight: 'bold', fontSize: '12px', boxShadow: 'var(--shadow-sm)', transition: 'all 0.15s', cursor: 'pointer' }}
          >
            <Download size={14} style={{ color: '#EF4444' }} />
            Export PDF
          </button>
          <button
            onClick={handleExportCSV}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px 0', borderRadius: '16px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-medium)', color: 'var(--text-primary)', fontWeight: 'bold', fontSize: '12px', boxShadow: 'var(--shadow-sm)', transition: 'all 0.15s', cursor: 'pointer' }}
          >
            <Download size={14} style={{ color: 'var(--brand-primary)' }} />
            Export CSV
          </button>
        </div>

        {/* Share Plan shortcut */}
        <button
          onClick={handleShareSummary}
          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '14px 0', borderRadius: '16px', backgroundColor: 'var(--brand-light)', border: '1px solid transparent', color: 'var(--brand-dark)', fontWeight: 'bold', fontSize: '12px', transition: 'all 0.15s', cursor: 'pointer' }}
        >
          <Share2 size={13} />
          Share Summary Plan
        </button>

      </div>
    </Layout>
  );
}
