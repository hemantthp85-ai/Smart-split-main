import React, { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Search, Download, SlidersHorizontal, X, Calendar, Filter, ChevronDown, ChevronUp, FileText } from 'lucide-react';
import Layout from '../components/Layout';
import ExpenseItem from '../components/ExpenseItem';
import { useApp } from '../context/AppContext';
import { exportGroupExpenses } from '../utils/csvExport';
import { CATEGORIES, formatINR } from '../utils/localStorage';
import { expensesAPI } from '../utils/api';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

export default function History() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { currentUser, groups } = useApp();

  const group = useMemo(() => groups.find(g => g.id === groupId), [groups, groupId]);
  const members = useMemo(() => group?.members || [], [group]);

  const [q, setQ] = useState('');
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedPayer, setSelectedPayer] = useState('');
  const [selectedMember, setSelectedMember] = useState('');
  const [selectedSplitType, setSelectedSplitType] = useState('');
  const [dateRangeType, setDateRangeType] = useState('all'); // 'all', 'today', 'month', 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(false);
  const [expenses, setExpenses] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);

  useEffect(() => {
    setPage(1);
  }, [q, selectedCategories, selectedPayer, selectedMember, selectedSplitType, dateRangeType, startDate, endDate, minAmount, maxAmount]);

  useEffect(() => {
    let active = true;

    async function fetchSearch() {
      if (!groupId) return;
      setLoading(true);
      try {
        const params = {
          group_id: groupId,
          page: page,
          per_page: 20,
        };
        if (q.trim()) params.q = q.trim();
        if (selectedCategories.length > 0) params.category = selectedCategories.join(',');
        if (selectedPayer) params.paid_by = selectedPayer;
        if (selectedMember) params.member = selectedMember;
        if (selectedSplitType) params.split_type = selectedSplitType;

        if (dateRangeType === 'today') {
          const todayStr = new Date().toISOString().split('T')[0];
          params.start_date = todayStr;
          params.end_date = todayStr;
        } else if (dateRangeType === 'month') {
          const firstDay = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
          const lastDay = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().split('T')[0];
          params.start_date = firstDay;
          params.end_date = lastDay;
        } else if (dateRangeType === 'custom') {
          if (startDate) params.start_date = startDate;
          if (endDate) params.end_date = endDate;
        }

        if (minAmount) params.min_amount = Number(minAmount);
        if (maxAmount) params.max_amount = Number(maxAmount);

        const res = await expensesAPI.search(params);
        if (active) {
          if (page === 1) {
            setExpenses(res.data.expenses);
          } else {
            setExpenses(prev => [...prev, ...res.data.expenses]);
          }
          setHasMore(res.data.has_more);
          setTotalCount(res.data.total_count);
          setTotalAmount(res.data.total_amount);
        }
      } catch (err) {
        console.error("Search failed", err);
      } finally {
        if (active) setLoading(false);
      }
    }

    const timer = setTimeout(() => {
      fetchSearch();
    }, q ? 300 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [groupId, page, q, selectedCategories, selectedPayer, selectedMember, selectedSplitType, dateRangeType, startDate, endDate, minAmount, maxAmount]);

  const loadMore = () => {
    if (hasMore && !loading) {
      setPage(prev => prev + 1);
    }
  };

  const handleToggleCategory = (catVal) => {
    setSelectedCategories(prev =>
      prev.includes(catVal) ? prev.filter(c => c !== catVal) : [...prev, catVal]
    );
  };

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedCategories.length > 0) count++;
    if (selectedPayer) count++;
    if (selectedMember) count++;
    if (selectedSplitType) count++;
    if (dateRangeType !== 'all') count++;
    if (minAmount || maxAmount) count++;
    return count;
  }, [selectedCategories, selectedPayer, selectedMember, selectedSplitType, dateRangeType, minAmount, maxAmount]);

  const clearFilters = () => {
    setQ('');
    setSelectedCategories([]);
    setSelectedPayer('');
    setSelectedMember('');
    setSelectedSplitType('');
    setDateRangeType('all');
    setStartDate('');
    setEndDate('');
    setMinAmount('');
    setMaxAmount('');
    setPage(1);
  };

  const groupedExpenses = useMemo(() => {
    const groupsMap = {};
    expenses.forEach(e => {
      const dateStr = e.date ? new Date(e.date).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : 'Unknown Date';
      if (!groupsMap[dateStr]) groupsMap[dateStr] = [];
      groupsMap[dateStr].push(e);
    });
    return Object.entries(groupsMap);
  }, [expenses]);

  const handleExportCSV = () => {
    if (!group) return;
    const exportable = expenses.map(e => ({
      ...e,
      paidBy: e.paid_by?.name || e.paidBy,
    }));
    exportGroupExpenses(group, exportable);
  };

  const handleExportPDF = () => {
    if (!group || expenses.length === 0) return;
    const doc = new jsPDF();
    const dateStr = new Date().toLocaleDateString();

    doc.setFillColor(5, 150, 105);
    doc.rect(0, 0, 220, 45, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text('BALANCEIQ', 14, 20);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(209, 250, 229);
    doc.text(`Expense History Report - ${group.name}`, 14, 27);

    doc.setFontSize(9);
    doc.setTextColor(200, 200, 200);
    doc.text(`Generated on ${dateStr} · Filters Active: ${activeFiltersCount}`, 14, 34);

    doc.setTextColor(50, 50, 50);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(`Transactions (${totalCount} found, Total: INR ${totalAmount.toFixed(2)})`, 14, 55);

    const tableHeaders = [['Description', 'Date', 'Category', 'Paid By', 'Split Type', 'Amount (INR)']];
    const tableData = expenses.map(e => [
      e.description,
      e.date ? new Date(e.date).toLocaleDateString() : '',
      e.category || 'Other',
      e.paid_by?.name || e.paidBy || '',
      e.split_type || 'equal',
      e.amount.toFixed(2)
    ]);

    doc.autoTable({
      startY: 60,
      head: tableHeaders,
      body: tableData,
      theme: 'striped',
      headStyles: { fillColor: [5, 150, 105] },
      styles: { fontSize: 8 }
    });

    const pages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(180, 180, 180);
      doc.text(`Page ${i} of ${pages}`, 180, 285);
      doc.text('BALANCEIQ Expense Report', 14, 285);
    }

    doc.save(`balanceiq_${group.name.toLowerCase().replace(/\s+/g, '_')}_history.pdf`);
  };

  return (
    <Layout title="Expense History" showBack>
      <div className="fade-up" style={{ padding: '16px' }}>

        
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={15} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)' }} />
            <input
              type="text" value={q} onChange={e => setQ(e.target.value)}
              placeholder="Search by description, amount, payer..."
              className="input"
              style={{ paddingLeft: '40px' }}
            />
            {q && (
              <button onClick={() => setQ('')} style={{ position: 'absolute', right: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-4)', background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={14} />
              </button>
            )}
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="btn"
            style={{
              width: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '10px 14px',
              borderRadius: '16px',
              fontSize: '0.875rem',
              fontWeight: 'bold',
              border: '1px solid var(--border)',
              transition: 'all 0.2s',
              background: (showFilters || activeFiltersCount > 0) ? 'var(--brand-light)' : 'var(--surface)',
              color: (showFilters || activeFiltersCount > 0) ? 'var(--brand-dark)' : 'var(--text-1)',
              borderColor: (showFilters || activeFiltersCount > 0) ? 'transparent' : 'var(--border)',
            }}
          >
            <SlidersHorizontal size={14} />
            {activeFiltersCount > 0 ? `(${activeFiltersCount})` : 'Filters'}
          </button>
        </div>

        
        {showFilters && (
          <div className="fade-in" style={{ borderRadius: '16px', padding: '16px', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '16px', background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)' }}>
            
            
            <div>
              <label className="input-label" style={{ margin: 0, marginBottom: '8px' }}>Categories</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '96px', overflowY: 'auto', paddingRight: '4px' }}>
                {CATEGORIES.map(c => {
                  const isSelected = selectedCategories.includes(c.value);
                  return (
                    <button
                      key={c.value}
                      onClick={() => handleToggleCategory(c.value)}
                      className={`chip ${isSelected ? 'active' : ''}`}
                    >
                      {c.emoji} {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label className="input-label" style={{ margin: 0, marginBottom: '8px' }}>Paid By</label>
                <select
                  value={selectedPayer}
                  onChange={e => setSelectedPayer(e.target.value)}
                  className="input"
                  style={{ fontSize: '0.75rem', padding: '10px 12px', borderRadius: '12px' }}
                >
                  <option value="">Anyone</option>
                  {members.map(m => {
                    const name = typeof m === 'string' ? m : m.name;
                    return <option key={name} value={name}>{name}</option>;
                  })}
                </select>
              </div>
              <div>
                <label className="input-label" style={{ margin: 0, marginBottom: '8px' }}>Involves Member</label>
                <select
                  value={selectedMember}
                  onChange={e => setSelectedMember(e.target.value)}
                  className="input"
                  style={{ fontSize: '0.75rem', padding: '10px 12px', borderRadius: '12px' }}
                >
                  <option value="">Anyone</option>
                  {members.map(m => {
                    const name = typeof m === 'string' ? m : m.name;
                    return <option key={name} value={name}>{name}</option>;
                  })}
                </select>
              </div>
            </div>

            
            <div>
              <label className="input-label" style={{ margin: 0, marginBottom: '8px' }}>Timeline</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '6px', marginBottom: '8px' }}>
                {[
                  { id: 'all', label: 'All Time' },
                  { id: 'today', label: 'Today' },
                  { id: 'month', label: 'This Month' },
                  { id: 'custom', label: 'Custom' },
                ].map(chip => (
                  <button
                    key={chip.id}
                    onClick={() => setDateRangeType(chip.id)}
                    className={`chip ${dateRangeType === chip.id ? 'active' : ''}`}
                    style={{ flex: 1, textAlign: 'center', justifyContent: 'center' }}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
              {dateRangeType === 'custom' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '8px' }} className="fade-in">
                  <div>
                    <span style={{ fontSize: '9px', color: 'var(--text-3)', fontWeight: '600', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>From Date</span>
                    <input
                      type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
                      className="input"
                      style={{ fontSize: '0.75rem', padding: '8px 12px' }}
                    />
                  </div>
                  <div>
                    <span style={{ fontSize: '9px', color: 'var(--text-3)', fontWeight: '600', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>To Date</span>
                    <input
                      type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                      className="input"
                      style={{ fontSize: '0.75rem', padding: '8px 12px' }}
                    />
                  </div>
                </div>
              )}
            </div>

            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label className="input-label" style={{ margin: 0, marginBottom: '8px' }}>Min Amount</label>
                <input
                  type="number" value={minAmount} onChange={e => setMinAmount(e.target.value)}
                  placeholder="Min ₹"
                  className="input"
                  style={{ padding: '8px 12px', fontSize: '0.75rem', fontFamily: 'monospace' }}
                />
              </div>
              <div>
                <label className="input-label" style={{ margin: 0, marginBottom: '8px' }}>Max Amount</label>
                <input
                  type="number" value={maxAmount} onChange={e => setMaxAmount(e.target.value)}
                  placeholder="Max ₹"
                  className="input"
                  style={{ padding: '8px 12px', fontSize: '0.75rem', fontFamily: 'monospace' }}
                />
              </div>
            </div>

            
            <div>
              <label className="input-label" style={{ margin: 0, marginBottom: '8px' }}>Split Type</label>
              <select
                value={selectedSplitType}
                onChange={e => setSelectedSplitType(e.target.value)}
                className="input"
                style={{ fontSize: '0.75rem', padding: '10px 12px', borderRadius: '12px' }}
              >
                <option value="">All Split Types</option>
                <option value="equal">Equal splits</option>
                <option value="percentage">Percentage splits</option>
                <option value="exact">Exact Amount splits</option>
                <option value="shares">Share splits</option>
              </select>
            </div>

            
            {activeFiltersCount > 0 && (
              <button
                onClick={clearFilters}
                style={{ color: 'var(--negative)', background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: '600', padding: '4px 0', textAlign: 'left' }}
              >
                Clear all filters ×
              </button>
            )}
          </div>
        )}

        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', padding: '0 4px' }}>
          <p style={{ color: 'var(--text-3)', fontSize: '0.75rem', fontWeight: '500' }}>
            Showing {totalCount} transactions
          </p>
          <p style={{ color: 'var(--brand)', fontSize: '0.75rem', fontWeight: '900' }}>
            Total: {formatINR(totalAmount)}
          </p>
        </div>

        
        {loading && page === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '80px 0' }}>
            <div className="spinner" style={{ width: '32px', height: '32px', borderWidth: '4px', borderTopColor: 'var(--brand)', marginBottom: '12px' }} />
            <p style={{ color: 'var(--text-3)', fontSize: '0.75rem', fontWeight: '600' }}>Filtering history...</p>
          </div>
        )}

        
        {expenses.length === 0 && !loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '64px 0' }}>
            <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🔍</div>
            <p style={{ color: 'var(--text-1)', fontWeight: 'bold', fontSize: '1.125rem', marginBottom: '8px' }}>No results</p>
            <p style={{ color: 'var(--text-3)', fontSize: '0.875rem', marginBottom: '16px' }}>Try adjusting your query or filters</p>
            {activeFiltersCount > 0 && (
              <button onClick={clearFilters} style={{ color: 'var(--brand)', fontSize: '0.875rem', fontWeight: '600', border: 'none', background: 'none', cursor: 'pointer' }}>Clear filters</button>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {groupedExpenses.map(([dateString, items]) => (
              <div key={dateString} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <h4 style={{ color: 'var(--text-3)', fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.05em', paddingLeft: '4px', marginBottom: '8px' }}>
                  {dateString}
                </h4>
                <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '24px', padding: '6px 16px', boxShadow: 'var(--shadow-sm)' }}>
                  {items.map((expense, idx) => (
                    <div key={expense.id} style={{ borderBottom: idx < items.length - 1 ? '1px solid var(--border)' : 'none' }}>
                      <ExpenseItem
                        expense={{
                          ...expense,
                          paidBy: expense.paid_by?.name || expense.paidBy
                        }}
                        currentUser={currentUser?.name}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}

            
            {hasMore && (
              <button
                onClick={loadMore}
                disabled={loading}
                className="btn btn-secondary"
                style={{ padding: '14px', borderRadius: '16px', fontSize: '0.75rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', boxShadow: 'var(--shadow-sm)' }}
              >
                {loading ? (
                  <div className="spinner" style={{ width: '16px', height: '16px', borderWidth: '2px', borderTopColor: 'var(--brand)' }} />
                ) : 'Load More Transactions'}
              </button>
            )}
          </div>
        )}

        
        {expenses.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', paddingTop: '24px', marginTop: '24px', borderTop: '1px solid var(--border)' }}>
            <button
              onClick={handleExportPDF}
              className="btn btn-secondary"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px', borderRadius: '16px', fontSize: '0.75rem', fontWeight: 'bold', boxShadow: 'var(--shadow-sm)' }}
            >
              <Download size={14} style={{ color: 'var(--negative)' }} />
              Export PDF
            </button>
            <button
              onClick={handleExportCSV}
              className="btn btn-secondary"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '12px', borderRadius: '16px', fontSize: '0.75rem', fontWeight: 'bold', boxShadow: 'var(--shadow-sm)' }}
            >
              <Download size={14} style={{ color: 'var(--brand)' }} />
              Export CSV
            </button>
          </div>
        )}

      </div>
    </Layout>
  );
}
