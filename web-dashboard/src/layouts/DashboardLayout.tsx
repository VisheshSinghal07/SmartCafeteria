import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Sidebar, Brand } from '../components/common/Sidebar';
import { AccountMenu } from '../components/common/AccountMenu';
import { useAuthStore } from '../store/authStore';

export const DashboardLayout: React.FC = () => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  // Administrators have extra pages to move between; cafe staff only have the cafeteria.
  const isAdmin = useAuthStore(state => state.user?.role === 'ADMIN');

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  // The order board needs the whole screen; other pages stay at a comfortable reading width.
  const wide = location.pathname === '/cafeteria';

  return (
    <div className="min-h-screen bg-canvas">
      {/* Navigation stays out of sight until asked for, and opens from the side its button is on. */}
      <div className="sticky top-0 z-30 h-14 px-3 flex items-center gap-2 bg-canvas/95 backdrop-blur border-b border-line">
        {isAdmin && (
          <button
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            aria-expanded={drawerOpen}
            className="p-2 rounded-lg text-ink-2 hover:bg-sunken"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <Brand />
        {!isAdmin && (
          <div className="ml-auto">
            <AccountMenu />
          </div>
        )}
      </div>

      {isAdmin && drawerOpen && (
        <div className="fixed inset-0 z-40">
          <div className="absolute inset-0 bg-ink/30" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 bg-canvas border-r border-line animate-enter">
            <button
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-5 p-2 rounded-lg text-ink-3 hover:bg-sunken"
            >
              <X className="w-4 h-4" />
            </button>
            <Sidebar onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <main className="min-w-0">
        <div className={`mx-auto animate-enter ${wide ? 'max-w-[1800px] px-4 py-3' : 'max-w-[1200px] px-5 md:px-10 py-8 md:py-12'}`} key={location.pathname}>
          <Outlet />
        </div>
      </main>
    </div>
  );
};
