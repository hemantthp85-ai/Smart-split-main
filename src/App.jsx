import React, { useState, useCallback, useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import AppLockOverlay from './components/AppLockOverlay';
import { App as CapApp } from '@capacitor/app';

import SplashScreen from './pages/SplashScreen';
import Landing      from './pages/Landing';
import Dashboard    from './pages/Dashboard';
import Groups       from './pages/Groups';
import CreateGroup  from './pages/CreateGroup';
import JoinGroup    from './pages/JoinGroup';
import GroupDetail  from './pages/GroupDetail';
import AddExpense   from './pages/AddExpense';
import History      from './pages/History';
import Recurring    from './pages/Recurring';
import Profile      from './pages/Profile';
import GroupSummary from './pages/GroupSummary';

function ProtectedRoute({ children }) {
  const { currentUser } = useApp();
  if (!currentUser) return <Navigate to="/" replace />;
  return children;
}

function AppRoutes() {
  const { currentUser } = useApp();
  const navigate = useNavigate();

  useEffect(() => {
    let listener = null;
    const setupUrlListener = async () => {
      try {
        listener = await CapApp.addListener('appUrlOpen', (event) => {
          const url = event.url;
          const match = url.match(/\/join\/([A-Z0-9]{6})/i);
          if (match) {
            const code = match[1].toUpperCase();
            navigate(`/join-group?code=${code}`);
          }
        });
      } catch (e) {
        console.warn('appUrlOpen listener failed', e);
      }
    };
    setupUrlListener();

    return () => {
      if (listener) listener.remove();
    };
  }, [navigate]);

  return (
    <Routes>
      
      <Route path="/"      element={currentUser ? <Navigate to="/dashboard" replace /> : <Landing />} />
      <Route path="/login" element={currentUser ? <Navigate to="/dashboard" replace /> : <Landing />} />

      
      <Route path="/dashboard"                      element={<ProtectedRoute><Dashboard  /></ProtectedRoute>} />
      <Route path="/groups"                         element={<ProtectedRoute><Groups     /></ProtectedRoute>} />
      <Route path="/create-group"                   element={<ProtectedRoute><CreateGroup /></ProtectedRoute>} />
      <Route path="/join-group"                     element={<ProtectedRoute><JoinGroup  /></ProtectedRoute>} />
      <Route path="/group/:groupId"                 element={<ProtectedRoute><GroupDetail /></ProtectedRoute>} />
      <Route path="/group/:groupId/add-expense"     element={<ProtectedRoute><AddExpense  /></ProtectedRoute>} />
      <Route path="/group/:groupId/history"         element={<ProtectedRoute><History     /></ProtectedRoute>} />
      <Route path="/group/:groupId/recurring"       element={<ProtectedRoute><Recurring   /></ProtectedRoute>} />
      <Route path="/group/:groupId/summary"         element={<ProtectedRoute><GroupSummary /></ProtectedRoute>} />
      <Route path="/profile"                        element={<ProtectedRoute><Profile     /></ProtectedRoute>} />

      
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  const [splashDone, setSplashDone] = useState(false);
  const handleSplashDone = useCallback(() => setSplashDone(true), []);

  const [locked, setLocked] = useState(() => {
    return localStorage.getItem('balanceiq_lock_enabled') === 'true';
  });

  useEffect(() => {
    let listener = null;
    const setupAppListener = async () => {
      try {
        listener = await CapApp.addListener('appStateChange', (state) => {
          if (!state.isActive) {
            const isLockEnabled = localStorage.getItem('balanceiq_lock_enabled') === 'true';
            if (isLockEnabled) {
              setLocked(true);
            }
          }
        });
      } catch (e) {
        console.warn('CapApp listener failed', e);
      }
    };
    setupAppListener();

    return () => {
      if (listener) {
        listener.remove();
      }
    };
  }, []);

  return (
    <>
      
      {!splashDone && <SplashScreen onDone={handleSplashDone} />}

      
      {splashDone && locked && (
        <AppLockOverlay onSuccess={() => setLocked(false)} />
      )}

      
      <HashRouter>
        <AppProvider>
          <AppRoutes />
        </AppProvider>
      </HashRouter>
    </>
  );
}
