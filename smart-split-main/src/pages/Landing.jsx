import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Zap, User, Phone, ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { validateAndCorrectUPIId } from '../utils/upiHelper';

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

export default function Landing() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { login } = useApp();

  const [mode, setMode] = useState(() => {
    const action = params.get('action');
    if (action === 'register' || action === 'create' || action === 'join') return 'register';
    return 'signin';
  });
  const isRegister = mode === 'register';

  const [name,   setName]   = useState('');
  const [phone,  setPhone]  = useState('');
  const [upiId,  setUpiId]  = useState('');
  const [error,  setError]  = useState('');
  const [loading,setLoading]= useState(false);
  const [showColdStartWarning, setShowColdStartWarning] = useState(false);

  useEffect(() => {
    let t;
    if (loading) {
      t = setTimeout(() => {
        setShowColdStartWarning(true);
      }, 4000);
    } else {
      setShowColdStartWarning(false);
    }
    return () => clearTimeout(t);
  }, [loading]);

  const isUpiValid= validateAndCorrectUPIId(upiId).valid;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setError('');
    if (!name.trim())  return setError('Please enter your name');
    if (!phone.trim() || phone.replace(/\D/g,'').length < 10)
      return setError('Please enter a valid 10-digit phone number');
    if (isRegister) {
      if (!upiId.trim())  return setError('Please enter your UPI ID');
      if (!validateAndCorrectUPIId(upiId.trim()).valid)    return setError('Invalid UPI ID. Use format: name@handle');
    }
    setLoading(true);
    try {
      if (isRegister) await login(name.trim(), phone.trim(), upiId.trim());
      else             await login(name.trim(), phone.trim());
      const action = params.get('action');
      if (action === 'create')  navigate('/create-group');
      else if (action === 'join') navigate('/join-group');
      else                      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: '#F0FAF4',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      gap: '0px',
    }}>
      
      
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        marginBottom: '40px',
        gap: '12px',
      }}>
        <div style={{
          width: '80px',
          height: '80px',
          background: 'linear-gradient(135deg, #059669, #047857)',
          borderRadius: '22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 8px 24px rgba(5,150,105,0.3)',
        }}>
          <span style={{ fontSize: '36px' }}>⚡</span>
        </div>
        
        <div style={{ textAlign: 'center' }}>
          <h1 style={{
            fontSize: '32px',
            fontWeight: '800',
            margin: '0',
            letterSpacing: '-1px',
            color: '#111827',
          }}>
            Balance<span style={{ color: '#059669' }}>IQ</span>
          </h1>
          <p style={{
            fontSize: '11px',
            letterSpacing: '2px',
            color: '#9CA3AF',
            margin: '6px 0 0',
            fontWeight: '600',
          }}>
            BALANCE SMARTER · SETTLE FASTER
          </p>
        </div>
      </div>

      
      <div style={{
        width: '100%',
        maxWidth: '380px',
        background: 'white',
        borderRadius: '24px',
        padding: '28px 24px',
        boxShadow: '0 4px 40px rgba(0,0,0,0.1)',
        border: '1px solid #E5E7EB',
        boxSizing: 'border-box',
      }}>
        
        
        <div style={{
          display: 'flex',
          background: '#F3F4F6',
          borderRadius: '12px',
          padding: '4px',
          marginBottom: '24px',
        }}>
          <button
            type="button"
            onClick={() => { setMode('signin'); setError(''); }}
            style={{
              flex: 1,
              padding: '10px',
              borderRadius: '10px',
              border: 'none',
              fontWeight: '600',
              fontSize: '15px',
              cursor: 'pointer',
              background: mode === 'signin' ? '#059669' : 'transparent',
              color: mode === 'signin' ? 'white' : '#6B7280',
              transition: 'all 0.2s',
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            style={{
              flex: 1,
              padding: '10px',
              borderRadius: '10px',
              border: 'none',
              fontWeight: '600',
              fontSize: '15px',
              cursor: 'pointer',
              background: mode === 'register' ? '#059669' : 'transparent',
              color: mode === 'register' ? 'white' : '#6B7280',
              transition: 'all 0.2s',
            }}
          >
            Register
          </button>
        </div>

        
        <div style={{ marginBottom: '16px' }}>
          <label style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: '600',
            color: '#6B7280',
            letterSpacing: '0.5px',
            marginBottom: '8px',
            textTransform: 'uppercase',
          }}>
            YOUR NAME
          </label>
          <input
            type="text"
            placeholder="e.g. Rahul"
            value={name}
            onChange={e => setName(e.target.value)}
            style={{
              width: '100%',
              padding: '14px 16px',
              fontSize: '16px',
              border: '1.5px solid #E5E7EB',
              borderRadius: '12px',
              outline: 'none',
              color: '#111827',
              background: 'white',
              boxSizing: 'border-box',
            }}
          />
        </div>

        
        <div style={{ marginBottom: '24px' }}>
          <label style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: '600',
            color: '#6B7280',
            letterSpacing: '0.5px',
            marginBottom: '8px',
            textTransform: 'uppercase',
          }}>
            PHONE NUMBER
          </label>
          <div style={{
            display: 'flex',
            border: '1.5px solid #E5E7EB',
            borderRadius: '12px',
            overflow: 'hidden',
            background: 'white',
            boxSizing: 'border-box',
          }}>
            <div style={{
              padding: '14px 12px',
              background: '#F9FAFB',
              borderRight: '1.5px solid #E5E7EB',
              fontSize: '16px',
              fontWeight: '600',
              color: '#374151',
              whiteSpace: 'nowrap',
            }}>
              +91
            </div>
            <input
              type="tel"
              placeholder="98765 43210"
              value={phone}
              onChange={e => {
                const val = e.target.value
                  .replace(/^\+91/, '')
                  .replace(/\D/g, '')
                  .slice(0, 10);
                setPhone(val);
              }}
              style={{
                flex: 1,
                padding: '14px 16px',
                fontSize: '16px',
                border: 'none',
                outline: 'none',
                color: '#111827',
                background: 'transparent',
                width: '100%',
              }}
            />
          </div>
        </div>

        
        {mode === 'register' && (
          <div style={{ marginBottom: '24px' }}>
            <label style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: '600',
              color: '#6B7280',
              letterSpacing: '0.5px',
              marginBottom: '8px',
              textTransform: 'uppercase',
            }}>
              YOUR UPI ID
            </label>
            <UPIInput value={upiId} onChange={setUpiId} />
          </div>
        )}

        
        {error && (
          <div style={{
            padding: '12px 16px',
            background: '#FEE2E2',
            border: '1px solid #FECACA',
            borderRadius: '10px',
            marginBottom: '16px',
            fontSize: '13px',
            color: '#DC2626',
            lineHeight: '1.5',
          }}>
            {error}
          </div>
        )}

        
        <button
          onClick={handleSubmit}
          disabled={loading}
          style={{
            width: '100%',
            padding: '16px',
            background: loading ? '#9CA3AF' : '#059669',
            color: 'white',
            border: 'none',
            borderRadius: '14px',
            fontSize: '17px',
            fontWeight: '700',
            cursor: loading ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            boxSizing: 'border-box',
          }}
        >
          {loading ? (
            <div style={{
              width: '20px', height: '20px',
              border: '2px solid white',
              borderTopColor: 'transparent',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }} />
          ) : (
            <>
              {mode === 'signin' ? 'Sign In' : 'Create Account'} →
            </>
          )}
        </button>

        {loading && showColdStartWarning && (
          <div style={{
            textAlign: 'center',
            fontSize: '12px',
            color: '#6B7280',
            animation: 'pulse 1.5s infinite',
            marginTop: '12px'
          }}>
            Waking up server... (takes up to 60s for cold starts)
          </div>
        )}

      </div>

      
      <p style={{
        marginTop: '24px',
        fontSize: '12px',
        color: '#9CA3AF',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
      }}>
        🛡 SECURE UPI PAYMENTS · NO MONEY STORED
      </p>

    </div>
  );
}
