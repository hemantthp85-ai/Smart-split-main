import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Home, Users, User, ArrowLeft } from 'lucide-react';
import AIAssistant from './AIAssistant';

const NAV_ITEMS = [
  { path: '/dashboard', icon: Home,  label: 'Home'   },
  { path: '/groups',    icon: Users, label: 'Groups' },
  { path: '/profile',  icon: User,  label: 'Profile' },
];

export default function Layout({ children, title, showBack = false, rightAction = null }) {
  const navigate  = useNavigate();
  const location  = useLocation();
  const hiddenNav = ['/', '/login'];
  const showNav   = !hiddenNav.includes(location.pathname);

  return (
    <div className="page" style={{ paddingBottom: showNav ? 'calc(var(--nav-height) + env(safe-area-inset-bottom) + 16px)' : '0' }}>
      
      {title && (
        <header className="page-header" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 16px)' }}>
          {showBack && (
            <button onClick={() => navigate(-1)} className="back-btn">
              <ArrowLeft size={17} />
            </button>
          )}
          <h1 style={{ flex: 1, fontSize: '18px', fontWeight: '700', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {title}
          </h1>
          {rightAction}
        </header>
      )}

      
      <div className="page-content">
        {children}
      </div>

      
      {showNav && (
        <>
          <AIAssistant />
          <nav className="bottom-nav">
            {NAV_ITEMS.map(({ path, icon: Icon, label }) => {
              const isActive = location.pathname === path;
              return (
                <button
                  key={path}
                  onClick={() => navigate(path)}
                  className={`nav-item ${isActive ? 'active' : ''}`}
                >
                  <Icon size={21} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </>
      )}
    </div>
  );
}
