import React, { useState, useEffect } from 'react';
import { Shield, Delete, AlertCircle } from 'lucide-react';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

export default function AppLockOverlay({ onSuccess }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [attempts, setAttempts] = useState(0);

  const savedPin = localStorage.getItem('balanceiq_lock_pin') || '0000';

  const triggerHaptic = async (type = 'light') => {
    if (!Capacitor.isNativePlatform()) return;
    try {
      if (type === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else if (type === 'error') {
        await Haptics.notification({ type: NotificationType.Error });
      } else {
        await Haptics.impact({ style: ImpactStyle.Light });
      }
    } catch (e) {
      console.warn('Haptics failed', e);
    }
  };

  const handleKeyPress = (num) => {
    if (error) {
      setPin(num);
      setError(false);
      return;
    }
    if (pin.length < 4) {
      const nextPin = pin + num;
      setPin(nextPin);
      triggerHaptic('light');

      if (nextPin.length === 4) {
        if (nextPin === savedPin) {
          triggerHaptic('success');
          setTimeout(() => {
            onSuccess();
          }, 150);
        } else {
          triggerHaptic('error');
          setError(true);
          setAttempts(a => a + 1);
          setTimeout(() => {
            setPin('');
          }, 800);
        }
      }
    }
  };

  const handleDelete = () => {
    if (pin.length > 0) {
      setPin(pin.slice(0, -1));
      triggerHaptic('light');
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: '#06060f',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '32px',
        userSelect: 'none',
      }}
    >
      
      <div className="aurora-bg">
        <div className="aurora-orb aurora-orb-1" style={{ top: '10%' }} />
        <div className="aurora-orb aurora-orb-2" style={{ bottom: '10%' }} />
      </div>

      
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '80px', zIndex: 10 }}>
        <div
          className="violet-glow"
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '24px',
            backgroundColor: 'rgba(139, 92, 246, 0.1)',
            border: '1px solid rgba(139, 92, 246, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '24px',
          }}
        >
          <Shield size={32} style={{ color: '#a78bfa' }} />
        </div>
        <h1 style={{ fontSize: '24px', fontWeight: 900, color: '#ffffff', letterSpacing: '-0.5px' }}>BALANCEIQ</h1>
        <p style={{ color: 'rgba(255, 255, 255, 0.4)', fontSize: '14px', marginTop: '8px', fontWeight: 500 }}>
          {error ? 'Incorrect passcode. Try again.' : 'Enter Passcode to Unlock'}
        </p>

        
        <div
          className={error ? 'animate-shake' : ''}
          style={{ display: 'flex', gap: '24px', marginTop: '32px' }}
        >
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              style={{
                width: '16px',
                height: '16px',
                borderRadius: '50%',
                border: '1px solid',
                transition: 'all 0.3s',
                ...(pin.length > idx
                  ? error
                    ? {
                        backgroundColor: '#f43f5e',
                        borderColor: '#f43f5e',
                        transform: 'scale(1.1)',
                        boxShadow: '0 0 12px rgba(244, 63, 94, 0.6)',
                      }
                    : {
                        backgroundColor: '#a78bfa',
                        borderColor: '#a78bfa',
                        transform: 'scale(1.1)',
                        boxShadow: '0 0 12px rgba(139, 92, 246, 0.6)',
                      }
                  : {
                      borderColor: 'rgba(255, 255, 255, 0.2)',
                      backgroundColor: 'transparent',
                    }),
              }}
            />
          ))}
        </div>
      </div>

      
      <div style={{ width: '100%', maxWidth: '320px', margin: '0 auto 48px auto', zIndex: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', rowGap: '16px', columnGap: '24px', justifyItems: 'center' }}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              onClick={() => handleKeyPress(num.toString())}
              className="pin-key"
            >
              {num}
            </button>
          ))}
          <div style={{ width: '80px', height: '80px' }} /> 
          <button
            onClick={() => handleKeyPress('0')}
            className="pin-key"
          >
            0
          </button>
          <button
            onClick={handleDelete}
            className="pin-key-action"
          >
            <Delete size={22} />
          </button>
        </div>
      </div>
    </div>
  );
}
