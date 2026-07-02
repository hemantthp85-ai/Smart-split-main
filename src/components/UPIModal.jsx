import React, { useState, useEffect } from 'react';
import { generateUPILink, debugUPILink, validateAndCorrectUPIId } from '../utils/upiHelper';
import { Capacitor } from '@capacitor/core';
import { useApp } from '../context/AppContext';
import QRCode from 'qrcode';

const UPIModal = ({ debt, onClose, onMarkSettled }) => {
  if (!debt) return null;

  const { currentUser } = useApp();
  const { amount, to } = debt;
  const toUser = debt.to_user || {};

  const validation = validateAndCorrectUPIId(toUser?.upi_id);
  const [useCorrection, setUseCorrection] = useState(false);
  const [dismissedCorrection, setDismissedCorrection] = useState(false);
  const [activeTab, setActiveTab] = useState('app'); // 'app' | 'qr'
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [copied, setCopied] = useState(false);
  const [payError, setPayError] = useState('');

  const effectiveUPI = useCorrection
    ? validation.corrected
    : toUser?.upi_id;

  const links = generateUPILink(
    effectiveUPI,
    toUser?.name || to,
    amount
  );

  const isSelfPayment = currentUser?.upi_id &&
    effectiveUPI &&
    currentUser.upi_id.toLowerCase().trim() === effectiveUPI.toLowerCase().trim();

  useEffect(() => {
    if (activeTab === 'qr' && links?.upiScheme) {
      QRCode.toDataURL(links.upiScheme, {
        width: 240, margin: 2,
        color: { dark: '#111827', light: '#FFFFFF' },
        errorCorrectionLevel: 'M',
      })
        .then(url => setQrDataUrl(url))
        .catch(err => { console.error('QR gen failed:', err); setQrDataUrl(null); });
    }
  }, [activeTab, links?.upiScheme]);

  if (process.env.NODE_ENV === 'development' && links) {
    debugUPILink(effectiveUPI, toUser?.name || to, amount);
  }

  
  const openUPI = (intentUrl) => {
    try {
      if (Capacitor.isNativePlatform()) {
        window.location.href = intentUrl;
      } else {
        window.open(links.upiScheme, '_blank');
      }
    } catch (err) {
      window.location.href = links.upiScheme;
    }
  };

  
  const openAnyUPI = () => {
    try {
      if (Capacitor.isNativePlatform()) {
        window.location.href = links.upiScheme;
      } else {
        window.open(links.upiScheme, '_blank');
      }
    } catch (err) {
      window.open(links.upiScheme, '_blank');
    }
  };

  const copyUpiId = () => {
    if (effectiveUPI) {
      navigator.clipboard?.writeText(effectiveUPI).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const isMockUPI = !effectiveUPI ||
    effectiveUPI.endsWith('@upi') ||
    !effectiveUPI.includes('@');

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 300,
      display: 'flex', alignItems: 'flex-end',
    }}>
      <div onClick={onClose} style={{
        position: 'absolute', inset: 0,
        background: 'rgba(0,0,0,0.5)',
      }} />

      <div style={{
        position: 'relative', width: '100%',
        background: 'white',
        borderRadius: '20px 20px 0 0',
        padding: '24px 20px',
        paddingBottom: 'calc(24px + env(safe-area-inset-bottom))',
        boxSizing: 'border-box',
        maxHeight: '92vh', overflowY: 'auto',
      }}>

        <div style={{
          width: '40px', height: '4px',
          background: '#E5E7EB', borderRadius: '2px',
          margin: '0 auto 20px',
        }} />

        <h3 style={{
          margin: '0 0 4px', fontSize: '20px',
          fontWeight: '800', color: '#111827',
        }}>
          Pay {toUser?.name || to}
        </h3>

        <p style={{
          fontSize: '36px', fontWeight: '800',
          color: '#059669', margin: '0 0 16px',
          letterSpacing: '-1px',
        }}>
          ₹{Number(amount).toLocaleString('en-IN')}
        </p>

        
        <div style={{
          padding: '12px 16px',
          background: '#F9FAFB',
          border: `1px solid ${validation.needsCorrection ? '#FDE68A' : '#E5E7EB'}`,
          borderRadius: '10px',
          marginBottom: '12px',
          display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', gap: '8px',
        }}>
          <div>
            <p style={{
              margin: '0 0 2px', fontSize: '11px',
              color: '#9CA3AF', textTransform: 'uppercase', letterSpacing: '0.5px',
            }}>
              Paying to UPI ID
            </p>
            <p style={{
              margin: 0, fontSize: '15px',
              fontFamily: 'monospace', fontWeight: '600', color: '#111827',
            }}>
              {effectiveUPI || 'No UPI ID Set'}
            </p>
          </div>
          {effectiveUPI && !isMockUPI && (
            <button
              onClick={copyUpiId}
              style={{
                padding: '6px 12px',
                background: copied ? '#D1FAE5' : '#F3F4F6',
                border: 'none', borderRadius: '8px',
                fontSize: '12px', fontWeight: '600',
                color: copied ? '#059669' : '#374151',
                cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
              }}
            >
              {copied ? '✓ Copied!' : 'Copy ID'}
            </button>
          )}
        </div>

        
        {payError && (
          <div style={{
            background: '#FEE2E2', border: '1px solid #FECACA',
            borderRadius: '10px', padding: '12px', marginBottom: '12px',
            fontSize: '13px', color: '#DC2626',
          }}>
            ❌ {payError}
          </div>
        )}

        
        {validation.needsCorrection && !useCorrection && !dismissedCorrection && (
          <div style={{
            padding: '12px',
            background: '#FEF3C7',
            border: '1px solid #FDE68A',
            borderRadius: '10px',
            marginBottom: '12px',
            fontSize: '13px',
            color: '#92400E',
          }}>
            ⚠️ <strong>Invalid UPI handle detected</strong>
            <br />
            "{toUser?.upi_id}" may not work.
            <br />
            Suggested fix: 
            <strong> {validation.corrected}</strong>
            <br /><br />
            <button
              onClick={() => setUseCorrection(true)}
              style={{
                padding: '6px 14px',
                background: '#F59E0B',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                marginRight: '8px',
              }}
            >
              Use {validation.corrected}
            </button>
            <button
              onClick={() => setDismissedCorrection(true)}
              style={{
                padding: '6px 14px',
                background: 'none',
                color: '#92400E',
                border: '1px solid #FDE68A',
                borderRadius: '8px',
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Keep original
            </button>
          </div>
        )}

        
        {isMockUPI && (
          <div style={{
            background: '#FEE2E2',
            border: '1px solid #FECACA',
            borderRadius: '10px',
            padding: '12px',
            marginBottom: '16px',
            fontSize: '13px',
            color: '#DC2626',
          }}>
            ⚠️ {toUser?.name || to} hasn't set a real UPI ID.
            Ask them to update it in Profile → Edit UPI ID.
            You can still mark as settled manually.
          </div>
        )}

        {/* Self-Payment Warning */}
        {isSelfPayment && (
          <div style={{
            background: '#FEE2E2',
            border: '1px solid #FECACA',
            borderRadius: '10px',
            padding: '12px',
            marginBottom: '16px',
            fontSize: '13px',
            color: '#DC2626',
            lineHeight: '1.45',
          }}>
            ⚠️ <strong>Self-Payment Detected</strong>
            <br />
            You are attempting to pay your own VPA. UPI servers block peer-to-peer transfers to one's own bank account and will return a "limit reached" or "transaction declined" error after PIN entry.
            <br />
            To test, please pay a friend or login as a different user.
          </div>
        )}

        
        {!isMockUPI && links && (
          <>
            
            <div style={{
              display: 'flex', background: '#F3F4F6',
              borderRadius: '12px', padding: '4px',
              marginBottom: '16px', gap: '4px',
            }}>
              <button
                onClick={() => setActiveTab('app')}
                style={{
                  flex: 1, padding: '10px',
                  background: activeTab === 'app' ? 'white' : 'transparent',
                  border: 'none', borderRadius: '8px',
                  fontSize: '14px', fontWeight: '600',
                  color: activeTab === 'app' ? '#111827' : '#9CA3AF',
                  cursor: 'pointer',
                  boxShadow: activeTab === 'app' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.15s',
                }}
              >
                📱 Pay via App
              </button>
              <button
                onClick={() => setActiveTab('qr')}
                style={{
                  flex: 1, padding: '10px',
                  background: activeTab === 'qr' ? 'white' : 'transparent',
                  border: 'none', borderRadius: '8px',
                  fontSize: '14px', fontWeight: '600',
                  color: activeTab === 'qr' ? '#111827' : '#9CA3AF',
                  cursor: 'pointer',
                  boxShadow: activeTab === 'qr' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.15s',
                }}
              >
                📷 Pay via QR
              </button>
            </div>

            
            {activeTab === 'app' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
                
                <button 
                  onClick={() => openUPI(links.gPay)}
                  style={{
                    width: '100%',
                    padding: '14px 18px',
                    background: 'white',
                    border: '1px solid #E5E7EB',
                    borderRadius: '12px',
                    fontSize: '15px',
                    fontWeight: '600',
                    color: '#1F2937',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    boxSizing: 'border-box',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                    transition: 'all 0.2s',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: '4px',
                    background: '#3B82F6',
                  }} />
                  
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                    <rect width="24" height="24" rx="6" fill="#3B82F6" fillOpacity="0.1"/>
                    <path d="M17.5 10H12.5V12.5H15.5C15.2 13.5 14.3 14.5 12.5 14.5C10.5 14.5 9 13 9 11C9 9 10.5 7.5 12.5 7.5C13.5 7.5 14.3 7.9 14.8 8.4L16.6 6.6C15.5 5.6 14.1 5 12.5 5C9.2 5 6.5 7.7 6.5 11C6.5 14.3 9.2 17 12.5 17C16 17 18.3 14.5 18.3 11C18.3 10.6 18.2 10.3 17.5 10Z" fill="#3B82F6"/>
                  </svg>
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontSize: '15px', fontWeight: '600', color: '#111827' }}>Google Pay</div>
                    <div style={{ fontSize: '11px', color: '#6B7280', fontWeight: '400' }}>Direct transfer via secure UPI</div>
                  </div>
                  <span style={{ marginLeft: 'auto', fontSize: '14px', fontWeight: '700', color: '#111827' }}>₹{Number(amount).toLocaleString('en-IN')}</span>
                </button>

                
                <button 
                  onClick={() => openUPI(links.phonePe)}
                  style={{
                    width: '100%',
                    padding: '14px 18px',
                    background: 'white',
                    border: '1px solid #E5E7EB',
                    borderRadius: '12px',
                    fontSize: '15px',
                    fontWeight: '600',
                    color: '#1F2937',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    boxSizing: 'border-box',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                    transition: 'all 0.2s',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: '4px',
                    background: '#8B5CF6',
                  }} />
                  
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                    <rect width="24" height="24" rx="6" fill="#8B5CF6" fillOpacity="0.1"/>
                    <path d="M12 5C8.1 5 5 8.1 5 12C5 15.9 8.1 19 12 19C15.9 19 19 15.9 19 12C19 8.1 15.9 5 12 5ZM11 15H9V9H11V15ZM15 15H13V12H15V15Z" fill="#8B5CF6"/>
                  </svg>
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontSize: '15px', fontWeight: '600', color: '#111827' }}>PhonePe</div>
                    <div style={{ fontSize: '11px', color: '#6B7280', fontWeight: '400' }}>Direct transfer via secure UPI</div>
                  </div>
                  <span style={{ marginLeft: 'auto', fontSize: '14px', fontWeight: '700', color: '#111827' }}>₹{Number(amount).toLocaleString('en-IN')}</span>
                </button>

                
                <button 
                  onClick={() => openUPI(links.paytm)}
                  style={{
                    width: '100%',
                    padding: '14px 18px',
                    background: 'white',
                    border: '1px solid #E5E7EB',
                    borderRadius: '12px',
                    fontSize: '15px',
                    fontWeight: '600',
                    color: '#1F2937',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    boxSizing: 'border-box',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
                    transition: 'all 0.2s',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: '4px',
                    background: '#0EA5E9',
                  }} />
                  
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
                    <rect width="24" height="24" rx="6" fill="#0EA5E9" fillOpacity="0.1"/>
                    <path d="M7 7H17V9H7V7ZM7 11H17V13H7V11ZM7 15H13V17H7V15Z" fill="#0EA5E9"/>
                  </svg>
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontSize: '15px', fontWeight: '600', color: '#111827' }}>Paytm</div>
                    <div style={{ fontSize: '11px', color: '#6B7280', fontWeight: '400' }}>Direct transfer via secure UPI</div>
                  </div>
                  <span style={{ marginLeft: 'auto', fontSize: '14px', fontWeight: '700', color: '#111827' }}>₹{Number(amount).toLocaleString('en-IN')}</span>
                </button>

                
                <button 
                  onClick={() => openAnyUPI()}
                  style={{
                    width: '100%',
                    padding: '12px 18px',
                    background: '#F9FAFB',
                    border: '1px solid #E5E7EB',
                    borderRadius: '12px',
                    fontSize: '14px',
                    fontWeight: '500',
                    color: '#4B5563',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxSizing: 'border-box',
                    transition: 'all 0.2s',
                  }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#4B5563' }}>
                    <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
                    <line x1="12" y1="18" x2="12.01" y2="18" />
                  </svg>
                  <span>Pay with other UPI Apps</span>
                </button>
              </div>
            )}

            
            {activeTab === 'qr' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '16px' }}>
                <p style={{ fontSize: '13px', color: '#6B7280', margin: '0 0 16px', textAlign: 'center' }}>
                  Open any UPI app → Scan QR to pay
                </p>
                {qrDataUrl ? (
                  <div style={{ padding: '16px', background: 'white', border: '2px solid #E5E7EB', borderRadius: '16px', marginBottom: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}>
                    <img src={qrDataUrl} alt="UPI QR Code" style={{ width: '200px', height: '200px', display: 'block' }} />
                  </div>
                ) : (
                  <div style={{ width: '200px', height: '200px', background: '#F3F4F6', border: '2px dashed #D1D5DB', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px', fontSize: '13px', color: '#9CA3AF' }}>
                    Generating QR...
                  </div>
                )}
                <div style={{ textAlign: 'center', padding: '12px 20px', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '12px', width: '100%', boxSizing: 'border-box' }}>
                  <p style={{ margin: '0 0 4px', fontSize: '24px', fontWeight: '800', color: '#059669' }}>₹{Number(amount).toLocaleString('en-IN')}</p>
                  <p style={{ margin: 0, fontSize: '13px', color: '#059669', fontWeight: '600' }}>{effectiveUPI}</p>
                  <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#6B7280' }}>Scan with GPay, PhonePe, Paytm, or any UPI app</p>
                </div>
              </div>
            )}
          </>
        )}

        
        <div style={{
          height: '1px',
          background: '#F3F4F6',
          margin: '0 0 16px',
        }} />

        
        <button
          onClick={() => { onMarkSettled(debt); onClose(); }}
          style={{
            width: '100%',
            padding: '14px',
            background: 'white',
            border: '1.5px solid #E5E7EB',
            borderRadius: '14px',
            fontSize: '15px',
            fontWeight: '600',
            color: '#374151',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            boxSizing: 'border-box',
          }}
        >
          ✓ Mark as Settled (paid another way)
        </button>

      </div>
    </div>
  );
};

export default UPIModal;
