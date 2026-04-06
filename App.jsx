import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import MyRequests from './pages/MyRequests';
import Offers from './pages/Offers';
import Insights from './pages/Insights';
import Profile from './pages/Profile';
import { useNotifications } from './hooks/useNotifications';
import { useStats } from './hooks/useStats';

const pageVariants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.2, ease: [0.4, 0, 0.2, 1] } },
  exit:    { opacity: 0, y: -6, transition: { duration: 0.15 } },
};

function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const { serverOnline } = useStats();

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard': return <Dashboard onPageChange={setActivePage} />;
      case 'requests':  return <MyRequests onPageChange={setActivePage} />;
      case 'offers':    return <Offers />;
      case 'insights':  return <Insights />;
      case 'profile':   return <Profile />;
      default:          return <Dashboard onPageChange={setActivePage} />;
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: '#080c14', display: 'flex' }}>
      {/* Ambient glows */}
      <div style={{ position: 'fixed', top: -200, left: -100, width: 500, height: 500, borderRadius: '50%',
        background: 'radial-gradient(circle,rgba(0,212,255,0.06),transparent 70%)', pointerEvents: 'none', zIndex: 0 }} />
      <div style={{ position: 'fixed', bottom: -150, right: -80, width: 450, height: 450, borderRadius: '50%',
        background: 'radial-gradient(circle,rgba(168,85,247,0.06),transparent 70%)', pointerEvents: 'none', zIndex: 0 }} />

      <Sidebar
        activePage={activePage}
        onPageChange={setActivePage}
        notifications={notifications}
        unreadCount={unreadCount}
        markRead={markRead}
        markAllRead={markAllRead}
      />

      <motion.main style={{ flex: 1, position: 'relative', zIndex: 10, marginLeft: 220, minHeight: '100vh',
        transition: 'margin-left 0.25s cubic-bezier(0.4,0,0.2,1)' }}>
        {/* Top bar */}
        <div style={{
          position: 'sticky', top: 0, zIndex: 30,
          background: 'rgba(8,12,20,0.9)', backdropFilter: 'blur(20px)',
          borderBottom: '1px solid rgba(255,255,255,0.04)',
          padding: '9px 24px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="section-label" style={{ color: '#94a3b8' }}>
              {activePage.charAt(0).toUpperCase() + activePage.slice(1)}
            </span>
            <span style={{ color: '#1e293b' }}>›</span>
            <span style={{ fontSize: 11, color: '#334155' }}>DemandAI™ v2.0</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Server status indicator */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{
                width: 6, height: 6, borderRadius: '50%',
                background: serverOnline ? '#00ff9d' : '#ef4444',
                boxShadow: serverOnline ? '0 0 6px #00ff9d' : '0 0 6px #ef4444',
              }} />
              <span style={{ fontSize: 10, color: serverOnline ? '#00ff9d' : '#ef4444', fontWeight: 600 }}>
                {serverOnline ? 'Live' : 'Offline'}
              </span>
            </div>
            <div style={{ height: 12, width: 1, background: 'rgba(255,255,255,0.06)' }} />
            <div style={{ fontSize: 11, color: '#334155' }}>
              {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </div>
          </div>
        </div>

        {/* Page */}
        <div style={{ padding: '20px 24px', maxWidth: 1400, margin: '0 auto' }}>
          <AnimatePresence mode="wait">
            <motion.div key={activePage} variants={pageVariants} initial="initial" animate="animate" exit="exit">
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.main>
    </div>
  );
}

export default App;
