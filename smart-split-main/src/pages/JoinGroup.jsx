import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Hash, ArrowRight } from 'lucide-react';
import Layout from '../components/Layout';
import { useApp } from '../context/AppContext';

export default function JoinGroup() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { joinGroup } = useApp();

  const [code,    setCode]    = useState('');
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);

  const autoJoinedRef = useRef(false);

  const handleJoin = async (targetCode) => {
    setError('');
    setLoading(true);
    await new Promise(r => setTimeout(r, 600)); // brief pause to display code slots nicely
    try {
      const group = await joinGroup(targetCode);
      navigate(`/group/${group.id}`);
    } catch (err) {
      setError(err.message || `No group found with code "${targetCode}". Check and try again.`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const queryCode = searchParams.get('code');
    if (queryCode && queryCode.length === 6 && !autoJoinedRef.current) {
      const cleanCode = queryCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (cleanCode.length === 6) {
        autoJoinedRef.current = true;
        setCode(cleanCode);
        handleJoin(cleanCode);
      }
    }
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (trimmed.length !== 6) return setError('Invite code must be exactly 6 characters');
    handleJoin(trimmed);
  };

  return (
    <Layout title="Join Group" showBack>
      <div style={{ padding: '24px 16px' }}>

        
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '32px' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '32px',
              marginBottom: '16px',
              background: 'var(--brand-light)',
              border: '1px solid var(--brand)',
            }}
          >
            🔗
          </div>
          <h2 style={{ fontSize: '20px', fontWeight: '800', color: 'var(--text-1)', letterSpacing: '-0.2px', margin: 0 }}>Got an invite?</h2>
          <p style={{ color: 'var(--text-3)', fontSize: '14px', marginTop: '8px', textAlign: 'center', lineHeight: '1.5', margin: 0 }}>
            Enter the 6-character code shared by your friend to instantly join their group
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label className="input-label" style={{ color: 'var(--text-3)', margin: 0 }}>Invite Code</label>
            <div style={{ position: 'relative' }}>
              <Hash size={17} style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-4)' }} />
              <input
                type="text"
                value={code}
                onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="ABC123"
                maxLength={6}
                autoComplete="off"
                spellCheck={false}
                className="input"
                style={{ paddingLeft: '44px', paddingRight: '56px', fontSize: '22px', fontWeight: '900', fontFamily: 'monospace', letterSpacing: '0.2em', textAlign: 'center' }}
              />
              {code.length > 0 && (
                <span style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', fontSize: '12px', fontWeight: '750', color: code.length === 6 ? 'var(--brand)' : 'var(--text-4)' }}>
                  {code.length}/6
                </span>
              )}
            </div>

            
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '12px' }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i}
                  style={{
                    width: '36px',
                    height: '40px',
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '14px',
                    fontWeight: '800',
                    fontFamily: 'monospace',
                    border: code[i] ? '1.5px solid var(--brand)' : '1.5px solid var(--border)',
                    background: code[i] ? 'var(--brand-light)' : 'var(--surface-3)',
                    color: code[i] ? 'var(--brand-dark)' : 'transparent',
                  }}
                >
                  {code[i] || '·'}
                </div>
              ))}
            </div>
          </div>

          
          {error && (
            <div className="error-box">
              <p style={{ margin: 0 }}>{error}</p>
            </div>
          )}

          
          <button
            type="submit"
            disabled={loading || code.length !== 6}
            className="btn btn-primary"
          >
            {loading ? (
              <div className="spinner" />
            ) : (
              <>Join Group <ArrowRight size={18} /></>
            )}
          </button>
        </form>
      </div>
    </Layout>
  );
}
