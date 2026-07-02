import React, { useState, useEffect } from 'react';

export default function SplitInput({ splitType, members, totalAmount, value, onChange }) {
  const [splits, setSplits] = useState(value || {});

  useEffect(() => {
    if (splitType === 'equal') {
      const equal = {};
      members.forEach((m) => { equal[m] = true; }); // true = included
      setSplits(equal);
      onChange(computeEqual(equal, members, totalAmount));
    } else if (splitType === 'percentage') {
      const pct = {};
      const share = members.length > 0 ? Math.floor(100 / members.length) : 0;
      members.forEach((m, i) => {
        pct[m] = i < members.length - 1 ? share : 100 - share * (members.length - 1);
      });
      setSplits(pct);
      onChange(computePercentage(pct, totalAmount));
    } else if (splitType === 'exact') {
      const ex = {};
      members.forEach((m) => { ex[m] = 0; });
      setSplits(ex);
      onChange(ex);
    } else if (splitType === 'shares') {
      const sh = {};
      members.forEach((m) => { sh[m] = 1; });
      setSplits(sh);
      onChange(computeShares(sh, totalAmount));
    }
  }, [splitType, members.join(','), totalAmount]);

  function computeEqual(included, members, total) {
    const included_members = members.filter((m) => included[m]);
    if (included_members.length === 0) return {};
    const share = total / included_members.length;
    const result = {};
    members.forEach((m) => { result[m] = included[m] ? share : 0; });
    return result;
  }

  function computePercentage(pcts, total) {
    const result = {};
    Object.entries(pcts).forEach(([m, pct]) => {
      result[m] = (pct / 100) * total;
    });
    return result;
  }

  function computeShares(shareMap, total) {
    const totalShares = Object.values(shareMap).reduce((a, b) => a + (Number(b) || 0), 0);
    const result = {};
    Object.entries(shareMap).forEach(([m, s]) => {
      result[m] = totalShares > 0 ? ((Number(s) || 0) / totalShares) * total : 0;
    });
    return result;
  }

  if (splitType === 'equal') {
    const included = splits;
    const includedCount = members.filter((m) => included[m]).length;
    const share = includedCount > 0 ? totalAmount / includedCount : 0;

    const toggle = (member) => {
      const next = { ...included, [member]: !included[member] };
      setSplits(next);
      onChange(computeEqual(next, members, totalAmount));
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <p style={{ fontSize: '12px', color: 'var(--text-3)', marginBottom: '8px', margin: 0 }}>Select who's included in the split</p>
        {members.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => toggle(m)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              borderRadius: '12px',
              border: '1.5px solid var(--border)',
              transition: 'all 0.15s',
              cursor: 'pointer',
              ...(included[m]
                ? { background: 'var(--brand-light)', borderColor: 'var(--brand)', color: 'var(--brand-dark)' }
                : { background: 'var(--surface-2)', color: 'var(--text-3)', borderColor: 'var(--border)' }
              )
            }}
          >
            <span style={{ fontWeight: '500', fontSize: '14px' }}>{m}</span>
            <span style={{ fontSize: '14px', fontWeight: '600', color: included[m] ? 'var(--brand)' : 'var(--text-3)' }}>
              {included[m] ? `₹${share.toFixed(2)}` : 'excluded'}
            </span>
          </button>
        ))}
      </div>
    );
  }

  if (splitType === 'percentage') {
    const total = Object.values(splits).reduce((a, b) => a + (Number(b) || 0), 0);
    const isValid = Math.abs(total - 100) < 0.01;

    const update = (member, val) => {
      const next = { ...splits, [member]: Number(val) || 0 };
      setSplits(next);
      onChange(computePercentage(next, totalAmount));
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <p style={{ fontSize: '12px', color: 'var(--text-3)', margin: 0 }}>Set percentage for each person</p>
          <span
            className="badge"
            style={{
              fontSize: '12px',
              background: isValid ? 'var(--positive-bg)' : 'var(--negative-bg)',
              color: isValid ? 'var(--positive)' : 'var(--negative)',
              padding: '2px 8px',
              borderRadius: '999px',
              fontWeight: '600'
            }}
          >
            {total.toFixed(0)}% {isValid ? '✓' : '≠ 100%'}
          </span>
        </div>
        {members.map((m) => (
          <div key={m} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: '12px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            <span style={{ color: 'var(--text-1)', fontWeight: '500', fontSize: '14px', flex: 1 }}>{m}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="number"
                value={splits[m] ?? 0}
                onChange={(e) => update(m, e.target.value)}
                min={0}
                max={100}
                className="input"
                style={{ width: '64px', padding: '6px 8px', fontSize: '14px', textAlign: 'right' }}
              />
              <span style={{ color: 'var(--text-3)', fontSize: '14px' }}>%</span>
            </div>
            <span style={{ color: 'var(--brand)', fontSize: '14px', fontWeight: '600', width: '80px', textAlign: 'right' }}>
              ₹{((splits[m] || 0) / 100 * totalAmount).toFixed(2)}
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (splitType === 'exact') {
    const total = Object.values(splits).reduce((a, b) => a + (Number(b) || 0), 0);
    const isValid = Math.abs(total - totalAmount) < 0.01;

    const update = (member, val) => {
      const next = { ...splits, [member]: Number(val) || 0 };
      setSplits(next);
      onChange(next);
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <p style={{ fontSize: '12px', color: 'var(--text-3)', margin: 0 }}>Enter exact amount for each person</p>
          <span
            className="badge"
            style={{
              fontSize: '12px',
              background: isValid ? 'var(--positive-bg)' : 'var(--negative-bg)',
              color: isValid ? 'var(--positive)' : 'var(--negative)',
              padding: '2px 8px',
              borderRadius: '999px',
              fontWeight: '600'
            }}
          >
            ₹{total.toFixed(0)} {isValid ? '✓' : `≠ ₹${totalAmount}`}
          </span>
        </div>
        {members.map((m) => (
          <div key={m} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: '12px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            <span style={{ color: 'var(--text-1)', fontWeight: '500', fontSize: '14px', flex: 1 }}>{m}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ color: 'var(--text-3)', fontSize: '14px' }}>₹</span>
              <input
                type="number"
                value={splits[m] ?? 0}
                onChange={(e) => update(m, e.target.value)}
                min={0}
                className="input"
                style={{ width: '96px', padding: '6px 8px', fontSize: '14px', textAlign: 'right' }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (splitType === 'shares') {
    const totalShares = Object.values(splits).reduce((a, b) => a + (Number(b) || 0), 0);

    const update = (member, val) => {
      const next = { ...splits, [member]: Math.max(0, Number(val) || 0) };
      setSplits(next);
      onChange(computeShares(next, totalAmount));
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <p style={{ fontSize: '12px', color: 'var(--text-3)', marginBottom: '8px', margin: 0 }}>Set share count (e.g. 1 share, 2 shares)</p>
        {members.map((m) => {
          const share = totalShares > 0 ? ((splits[m] || 0) / totalShares) * totalAmount : 0;
          return (
            <div key={m} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: '12px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <span style={{ color: 'var(--text-1)', fontWeight: '500', fontSize: '14px', flex: 1 }}>{m}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => update(m, (splits[m] || 1) - 1)}
                  style={{ width: '28px', height: '28px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: '750', border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--text-1)', cursor: 'pointer', padding: 0 }}
                >−</button>
                <span style={{ color: 'var(--text-1)', fontWeight: '700', width: '24px', textAlign: 'center' }}>{splits[m] || 0}</span>
                <button
                  type="button"
                  onClick={() => update(m, (splits[m] || 0) + 1)}
                  style={{ width: '28px', height: '28px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', fontWeight: '750', border: 'none', background: 'var(--brand)', color: 'white', cursor: 'pointer', padding: 0 }}
                >+</button>
              </div>
              <span style={{ color: 'var(--brand)', fontSize: '14px', fontWeight: '600', width: '80px', textAlign: 'right' }}>
                ₹{share.toFixed(2)}
              </span>
            </div>
          );
        })}
        <p style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-3)', marginTop: '8px', margin: 0 }}>Total: {totalShares} shares</p>
      </div>
    );
  }

  return null;
}
