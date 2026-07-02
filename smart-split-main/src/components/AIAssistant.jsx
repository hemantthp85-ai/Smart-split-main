import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, X, Send, Bot, Check, RefreshCw } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { aiAPI } from '../utils/api';
import { formatINR } from '../utils/localStorage';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { Capacitor } from '@capacitor/core';

export default function AIAssistant() {
  const { groupId } = useParams();
  const { groups, getGroupExpenses, addExpense, getSimplifiedDebts, currentUser, aiOpen, setAiOpen } = useApp();

  const activeGroup = React.useMemo(() => groups.find(g => g.id === groupId), [groups, groupId]);
  const expenses = React.useMemo(() => getGroupExpenses(groupId) || [], [getGroupExpenses, groupId]);
  const debts = React.useMemo(() => getSimplifiedDebts(groupId) || [], [getSimplifiedDebts, groupId]);

  const isOpen = aiOpen;
  const setIsOpen = setAiOpen;
  const [error, setError] = useState('');
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Hello! I am your SplitSmart assistant. 🤖\n\nYou can ask me questions about this group, or type/speak an expense to log it instantly! (e.g. "Arun paid 600 for dinner")'
    }
  ]);
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const liveTranscriptRef = useRef('');
  const safetyTimerRef = useRef(null);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading]);

  const suggestions = React.useMemo(() => {
    if (!groupId) return ['Create a group first to split bills!'];
    return [
      'Who owes what?',
      'Show total spend',
      'Arun paid 450 for coffee',
      'I paid 1200 for groceries'
    ];
  }, [groupId]);

  const handleSend = async (textToSend) => {
    const text = (textToSend || inputText).trim();
    if (!text) return;

    if (!textToSend) setInputText('');

    const userMsgId = Date.now().toString();
    setMessages(prev => [...prev, { id: userMsgId, sender: 'user', text }]);
    setLoading(true);

    try {
      const lowerText = text.toLowerCase();

      const hasNumber = /\d+/.test(text);
      const isLogging = hasNumber && (lowerText.includes('paid') || lowerText.includes('spent') || lowerText.includes('for') || lowerText.includes('rupees') || lowerText.includes('rs'));

      if (isLogging) {
        if (!groupId) {
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            sender: 'bot',
            text: '⚠️ Please open a group first so I can associate the expense with its members!'
          }]);
          setLoading(false);
          return;
        }

        const res = await aiAPI.parse({ text, group_id: groupId });
        const parsed = res.data;

        if (!parsed.amount || parsed.amount <= 0) {
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            sender: 'bot',
            text: `I parsed the description "${parsed.description || 'Unknown'}", but could not find a valid amount. Please specify a rupee amount, e.g. "Rahul paid 800 for lunch".`
          }]);
        } else {
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            sender: 'bot',
            text: `Parsed your expense command! Check the details below to log it:`,
            parsedData: parsed
          }]);
        }
      } 
      else if (lowerText.includes('who owes') || lowerText.includes('debt') || lowerText.includes('balances') || lowerText.includes('settlement')) {
        if (!groupId) {
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            sender: 'bot',
            text: 'Open a group to see pending debts and balances!'
          }]);
        } else if (debts.length === 0) {
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            sender: 'bot',
            text: '🎉 Everyone is settled up in this group! No pending balances.'
          }]);
        } else {
          let reply = 'Here is the current settlement checklist:\n';
          debts.forEach((d, idx) => {
            reply += `\n• ${d.from} owes ${d.to} ₹${d.amount.toFixed(2)}`;
          });
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            sender: 'bot',
            text: reply
          }]);
        }
      }
      else if (lowerText.includes('total spend') || lowerText.includes('how much spent') || lowerText.includes('spending')) {
        if (!groupId) {
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            sender: 'bot',
            text: 'Open a group to see its total spending statistics.'
          }]);
        } else {
          const total = expenses.filter(e => !e.isSettlement).reduce((s, e) => s + e.amount, 0);
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            sender: 'bot',
            text: `📊 Total spending in **${activeGroup?.name}** is **${formatINR(total)}** across **${expenses.filter(e => !e.isSettlement).length}** logged expenses.`
          }]);
        }
      }
      else {
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          sender: 'bot',
          text: `I'm here to make bill splitting effortless! 🚀\n\nTry typing or speaking something like:\n• *"Rahul paid 750 for pizza split between Priya and Arun"*\n• *"What is the total spend?"*\n• *"Who owes what?"*`
        }]);
      }
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        sender: 'bot',
        text: '❌ Apologies, I ran into a network error processing that command. Please verify your connection.'
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmLogExpense = async (msgId, parsed) => {
    try {
      const splitsObject = {};
      const share = parsed.amount / (parsed.split_members?.length || 1);
      parsed.split_members.forEach(m => {
        splitsObject[m.name] = share;
      });

      const expensePayload = {
        description: parsed.description || 'AI Expense',
        amount: parsed.amount,
        category: parsed.category || 'Other',
        paidBy: parsed.paid_by?.name || currentUser?.name,
        splitType: 'equal',
        splits: splitsObject,
        date: new Date().toISOString()
      };

      await addExpense(groupId, expensePayload);

      setMessages(prev => prev.map(m => {
        if (m.id === msgId) {
          return {
            ...m,
            text: `✅ Successfully logged **${formatINR(parsed.amount)}** for **"${parsed.description}"** paid by **${expensePayload.paidBy}**!`,
            success: true,
            parsedData: null
          };
        }
        return m;
      }));
    } catch (err) {
      alert('Failed to log expense: ' + err.message);
    }
  };


  const requestMicPermission = async () => {
    try {
      const { speechRecognition } = await SpeechRecognition.requestPermissions();
      return speechRecognition === 'granted';
    } catch (e) {
      console.error(e);
      return false;
    }
  };

  const toggleVoiceInput = async () => {
    if (isListening) {
      await stopVoiceInput();
    } else {
      await startVoiceInput();
    }
  };

  const startVoiceInput = async () => {
    setError('');
    liveTranscriptRef.current = '';
    setTranscript('');

    if (!Capacitor.isNativePlatform()) {
      const WebSpeech = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!WebSpeech) {
        setError('Voice recognition not supported on this device/browser');
        return;
      }

      recognitionRef.current?.abort();

      const recognition = new WebSpeech();
      recognition.lang = 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
        setTranscript('Listening...');
      };

      recognition.onresult = (event) => {
        const interim = Array.from(event.results)
          .map(r => r[0].transcript)
          .join('');
        liveTranscriptRef.current = interim;
        setTranscript(interim);

        if (event.results[event.results.length - 1].isFinal) {
          setIsListening(false);
          setTranscript('');
          setInputText(interim);
          handleSend(interim);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        setTranscript('');
        if (event.error === 'not-allowed') {
          setError('Microphone permission denied. Enable it in browser settings.');
        } else {
          setError('Voice error: ' + event.error);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
      recognitionRef.current = recognition;
      return;
    }

    try {
      const { speechRecognition } = await SpeechRecognition.checkPermissions();

      if (speechRecognition !== 'granted') {
        const granted = await requestMicPermission();
        if (!granted) {
          setError(
            'Microphone permission needed. ' +
            'Go to Settings → Apps → BalanceIQ → Permissions → Microphone'
          );
          return;
        }
      }

      await SpeechRecognition.removeAllListeners();

      setIsListening(true);
      setTranscript('Listening...');

      SpeechRecognition.addListener('partialResults', (data) => {
        if (data.matches && data.matches.length > 0) {
          liveTranscriptRef.current = data.matches[0];
          setTranscript(data.matches[0]);
        }
      });

      safetyTimerRef.current = setTimeout(() => {
        console.warn('Speech recognition safety timeout reached');
        stopVoiceInput();
      }, 15000);

      await new Promise(resolve => setTimeout(resolve, 150));

      await SpeechRecognition.start({
        language: 'en-IN',
        maxResults: 5,
        partialResults: true,
        popup: true,
      });

    } catch (err) {
      clearTimeout(safetyTimerRef.current);
      await SpeechRecognition.removeAllListeners();
      setIsListening(false);
      setTranscript('');
      const msg = err?.message || String(err) || 'Unknown error';
      if (msg.toLowerCase().includes('permission')) {
        setError('Microphone permission denied. Go to Settings → Apps → BalanceIQ → Permissions → Microphone → Allow');
      } else {
        setError('Voice input failed: ' + msg + '. Try typing instead.');
      }
    }
  };

  const stopVoiceInput = async () => {
    clearTimeout(safetyTimerRef.current);

    if (!Capacitor.isNativePlatform()) {
      recognitionRef.current?.stop();
      setIsListening(false);
      setTranscript('');
      return;
    }

    try {
      const finalText = liveTranscriptRef.current;

      await SpeechRecognition.stop();
      await SpeechRecognition.removeAllListeners();

      setIsListening(false);
      setTranscript('');

      if (finalText && finalText.trim()) {
        setInputText(finalText.trim());
        handleSend(finalText.trim());
      }
    } catch (err) {
      await SpeechRecognition.removeAllListeners();
      setIsListening(false);
      setTranscript('');
    }
  };

  return (
    <>
      {/* Floating Action Button (FAB) */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          position: 'fixed',
          bottom: '88px',
          left: '16px',
          width: '54px',
          height: '54px',
          background: 'var(--brand)',
          border: 'none',
          borderRadius: '16px',
          color: 'white',
          fontSize: '26px',
          cursor: 'pointer',
          boxShadow: 'var(--shadow-md)',
          zIndex: 999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        {isOpen ? '✕' : '✨'}
      </button>

      {/* Chat Widget Panel */}
      {isOpen && (
        <div
          style={{
            position: 'fixed',
            bottom: '148px',
            left: '16px',
            width: 'calc(100vw - 32px)',
            maxWidth: '380px',
            background: 'white',
            borderRadius: '16px',
            boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
            border: '1px solid #E5E7EB',
            zIndex: 997,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            height: '450px'
          }}
        >
          {/* Header */}
          <div style={{ padding: '12px 16px', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'var(--brand-light)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '750' }}>
                AI
              </div>
              <div>
                <h4 style={{ fontWeight: '800', color: 'var(--text-1)', fontSize: '12px', letterSpacing: '-0.2px' }}>SplitSmart AI</h4>
                <p style={{ fontSize: '10px', color: 'var(--brand)', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--brand)' }} />
                  NLP Voice Parser
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              style={{ width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: 'var(--surface-3)', border: 'none', color: 'var(--text-3)', cursor: 'pointer' }}
            >
              <X size={12} />
            </button>
          </div>

          {/* Messages Area */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', background: 'var(--surface)' }}>
            {messages.map((m) => {
              const isBot = m.sender === 'bot';
              return (
                <div key={m.id} style={{ display: 'flex', gap: '10px', justifyContent: isBot ? 'flex-start' : 'flex-end' }}>
                  {isBot && (
                    <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: 'var(--brand-light)', border: '1px solid var(--border)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: '12px', fontWeight: '750' }}>
                      AI
                    </div>
                  )}
                  <div style={{ maxWidth: '80%', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div
                      style={{ padding: '12px', borderRadius: '16px', fontSize: '12px', lineHeight: '1.5', whiteSpace: 'pre-wrap', border: '1px solid var(--border)', ...(isBot ? (m.success ? { background: 'var(--brand-light)', color: 'var(--brand-dark)', fontWeight: '700', borderColor: 'var(--brand)' } : { background: 'var(--surface-2)', color: 'var(--text-1)' }) : { background: 'var(--brand)', color: 'white', borderColor: 'transparent', fontWeight: '600' }) }}
                    >
                      {m.text}
                    </div>

                    {/* Parser Action Card */}
                    {isBot && m.parsedData && (
                      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div>
                            <p style={{ fontSize: '9px', color: 'var(--text-4)', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Description</p>
                            <p style={{ fontWeight: '700', color: 'var(--text-1)', fontSize: '12px' }}>{m.parsedData.description || 'General Split'}</p>
                          </div>
                          <span style={{ fontWeight: '900', fontSize: '12px', background: 'var(--brand-light)', border: '1px solid var(--border)', color: 'var(--brand)', padding: '2px 8px', borderRadius: '8px' }}>
                            {formatINR(m.parsedData.amount)}
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '10px', color: 'var(--text-3)', borderTop: '1px solid var(--border)', paddingTop: '10px' }}>
                          <div>
                            <span style={{ fontWeight: '700', display: 'block', color: 'var(--text-4)', fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Paid By</span>
                            <span style={{ fontWeight: '700', color: 'var(--text-2)' }}>{m.parsedData.paid_by?.name || 'Self'}</span>
                          </div>
                          <div>
                            <span style={{ fontWeight: '700', display: 'block', color: 'var(--text-4)', fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Split Type</span>
                            <span style={{ fontWeight: '700', color: 'var(--text-2)', textTransform: 'capitalize' }}>{m.parsedData.split_type || 'equal'}</span>
                          </div>
                        </div>

                        <div style={{ fontSize: '10px', color: 'var(--text-3)', borderTop: '1px solid var(--border)', paddingTop: '10px' }}>
                          <span style={{ fontWeight: '700', display: 'block', color: 'var(--text-4)', fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Members Included ({m.parsedData.split_members?.length || 0})</span>
                          <span style={{ fontWeight: '600', color: 'var(--text-2)' }}>
                            {m.parsedData.split_members?.map(sm => sm.name).join(', ')}
                          </span>
                        </div>

                        <button
                          onClick={() => handleConfirmLogExpense(m.id, m.parsedData)}
                          className="btn btn-primary"
                          style={{ padding: '8px 16px', fontSize: '12px' }}
                        >
                          Log Expense Now
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: 'var(--brand-light)', border: '1px solid var(--border)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: '12px', fontWeight: '750' }}>
                  AI
                </div>
                <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', padding: '12px', borderRadius: '16px', boxShadow: 'var(--shadow-sm)', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-3)', fontSize: '12px' }}>
                  <RefreshCw size={12} style={{ animation: 'spin 1s linear infinite', color: 'var(--brand)' }} />
                  <span>Parsing...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {error && (
            <div style={{
              padding: '12px 16px',
              background: '#FEE2E2',
              border: '1px solid #FECACA',
              borderRadius: '10px',
              margin: '8px 16px',
              fontSize: '13px',
              color: '#DC2626',
              lineHeight: '1.5',
            }}>
              🎤 {error}
              <br />
              <strong>Fix:</strong> Settings → Apps → BalanceIQ 
              → Permissions → Microphone → Allow
              <div style={{ marginTop: '8px', fontSize: '12px', 
                color: '#6B7280', textAlign: 'center' }}>
                Can't use voice? Just type the expense below ↓
              </div>
            </div>
          )}

          {/* Quick Suggestions Chips */}
          <div style={{ padding: '8px 16px', borderTop: '1px solid var(--border)', background: 'var(--surface-2)', display: 'flex', gap: '6px', overflowX: 'auto', flexShrink: 0 }}>
            {suggestions.map((s, i) => (
              <button
                key={i}
                onClick={() => handleSend(s)}
                className="chip"
                style={{ padding: '4px 10px', fontSize: '10px' }}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            style={{ padding: '12px', borderTop: '1px solid var(--border)', display: 'flex', gap: '8px', alignItems: 'center', background: 'var(--surface)', flexShrink: 0 }}
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={groupId ? "Type an expense... (e.g. Rahul paid 500 for dinner)" : "Please open a group first..."}
              disabled={loading}
              className="input"
              style={{ flex: 1, padding: '8px 12px', fontSize: '12px' }}
            />
            <button
              type="submit"
              disabled={loading || !inputText.trim()}
              style={{ width: '32px', height: '32px', borderRadius: '12px', background: inputText.trim() ? 'var(--brand)' : 'var(--surface-3)', border: 'none', color: inputText.trim() ? 'white' : 'var(--text-4)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: inputText.trim() ? 'pointer' : 'default' }}
            >
              <Send size={12} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
