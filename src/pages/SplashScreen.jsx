import React, { useEffect, useState } from 'react';


export default function SplashScreen({ onDone }) {
  const [phase, setPhase] = useState(0); // 0 | 1 | 2

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(1), 500);
    const t2 = setTimeout(() => setPhase(2), 1900);
    const t3 = setTimeout(() => onDone(), 2550);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [onDone]);

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        background: 'linear-gradient(160deg, #06060f 0%, #100624 45%, #060a1a 100%)',
        transition: 'opacity 0.65s cubic-bezier(0.4,0,0.2,1)',
        opacity: phase === 2 ? 0 : 1,
        pointerEvents: phase === 2 ? 'none' : 'auto',
        fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
      }}
    >
      
      <div style={{
        position: 'absolute', top: '-10%', right: '-10%',
        width: 340, height: 340, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(139,92,246,0.22), transparent 65%)',
        filter: 'blur(40px)', animation: 'splashOrb 8s ease-in-out infinite',
      }} />
      <div style={{
        position: 'absolute', bottom: '10%', left: '-12%',
        width: 280, height: 280, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(99,102,241,0.18), transparent 65%)',
        filter: 'blur(50px)', animation: 'splashOrb 10s ease-in-out infinite reverse',
      }} />
      <div style={{
        position: 'absolute', top: '55%', right: '-5%',
        width: 180, height: 180, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(20,184,166,0.12), transparent 65%)',
        filter: 'blur(40px)',
      }} />

      
      <div style={{
        animation: 'splashLogoIn 0.7s cubic-bezier(0.34,1.56,0.64,1) forwards',
        marginBottom: 24, position: 'relative',
      }}>
        
        <div style={{
          position: 'absolute', inset: -10, borderRadius: 36,
          background: 'radial-gradient(circle, rgba(139,92,246,0.35), transparent 70%)',
          filter: 'blur(12px)',
          animation: 'splashPulse 2.2s ease-in-out infinite',
        }} />

        
        <div style={{
          width: 80, height: 80, borderRadius: 28,
          background: 'linear-gradient(135deg, #7c3aed 0%, #8b5cf6 55%, #6366f1 100%)',
          boxShadow: '0 0 0 1px rgba(139,92,246,0.4), 0 16px 48px rgba(139,92,246,0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative',
        }}>
          
          <svg width="38" height="38" viewBox="0 0 24 24" fill="white">
            <path d="M13 2L4.09 12.96A1 1 0 005 14.5h6.5L11 22l8.91-10.96A1 1 0 0019 9.5H12.5L13 2z"/>
          </svg>

          
          <div style={{
            position: 'absolute', top: -5, right: -5,
            width: 18, height: 18, borderRadius: '50%',
            background: 'rgba(196,181,253,0.2)',
            border: '1px solid rgba(196,181,253,0.35)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="9" height="9" viewBox="0 0 24 24" stroke="#c4b5fd" strokeWidth="2.5" fill="none">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
            </svg>
          </div>
        </div>
      </div>

      
      <div style={{
        animation: 'splashLogoIn 0.7s cubic-bezier(0.34,1.56,0.64,1) 0.1s both',
        marginBottom: 10, textAlign: 'center',
      }}>
        <h1 style={{
          fontSize: 36, fontWeight: 900, margin: 0, letterSpacing: '-0.035em', lineHeight: 1,
        }}>
          <span style={{ color: '#ffffff' }}>Balance</span>
          <span style={{
            background: 'linear-gradient(135deg, #c4b5fd 0%, #8b5cf6 50%, #6366f1 100%)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
          }}>IQ</span>
        </h1>
      </div>

      
      <div style={{
        transition: 'all 0.6s cubic-bezier(0.16,1,0.3,1)',
        opacity: phase >= 1 ? 1 : 0,
        transform: phase >= 1 ? 'translateY(0)' : 'translateY(14px)',
        textAlign: 'center', marginBottom: 60,
      }}>
        <p style={{
          color: 'rgba(255,255,255,0.35)', fontSize: 11, fontWeight: 700,
          letterSpacing: '0.18em', textTransform: 'uppercase', margin: 0,
        }}>
          Balance Smarter · Settle Faster
        </p>
      </div>

      
      <div style={{
        position: 'absolute', bottom: 72,
        transition: 'opacity 0.4s ease',
        opacity: phase >= 1 ? 1 : 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14,
      }}>
        
        <div style={{
          width: 120, height: 3, borderRadius: 100,
          background: 'rgba(255,255,255,0.07)', overflow: 'hidden',
        }}>
          <div style={{
            height: '100%', borderRadius: 100,
            background: 'linear-gradient(90deg, #7c3aed, #8b5cf6, #6366f1)',
            animation: 'splashBar 1.6s cubic-bezier(0.4,0,0.2,1) forwards',
          }} />
        </div>

        <p style={{
          color: 'rgba(255,255,255,0.2)', fontSize: 10, fontWeight: 600,
          letterSpacing: '0.12em', textTransform: 'uppercase', margin: 0,
        }}>
          Loading
        </p>
      </div>

      
      <style>{`
        @keyframes splashLogoIn {
          from { opacity: 0; transform: scale(0.7) translateY(12px); }
          to   { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes splashPulse {
          0%,100% { opacity: 0.6; transform: scale(1); }
          50%      { opacity: 1;   transform: scale(1.12); }
        }
        @keyframes splashOrb {
          0%,100% { transform: translate(0,0) scale(1); }
          50%      { transform: translate(20px,-25px) scale(1.08); }
        }
        @keyframes splashBar {
          from { width: 0%; }
          to   { width: 100%; }
        }
      `}</style>
    </div>
  );
}
