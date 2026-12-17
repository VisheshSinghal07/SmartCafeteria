import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Brand } from '../components/common/Brand';
import { AccountMenu } from '../components/common/AccountMenu';
import { useAuthStore } from '../store/authStore';
import { cn } from '../lib/utils';

const adminPages = [
  { label: 'Overview', path: '/' },
  { label: 'Cafeteria', path: '/cafeteria' },
  { label: 'People', path: '/users' },
  { label: 'Audit log', path: '/audit-log' },
  { label: 'Settings', path: '/settings' },
];

export const DashboardLayout: React.FC = () => {
  const location = useLocation();
  // Administrators have a few pages to move between; cafe staff only have the cafeteria.
  const isAdmin = useAuthStore(state => state.user?.role === 'ADMIN');

  // The order board needs the whole screen; other pages stay at a comfortable reading width.
  const wide = location.pathname === '/cafeteria';

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-6 px-4 bg-canvas/95 backdrop-blur border-b border-line">
        <div className="h-14 flex items-center">
          <Brand />
        </div>
        {isAdmin && (
          // On a narrow screen the tabs drop to their own row and scroll sideways.
          <nav className="order-last w-full md:order-none md:w-auto flex gap-1 overflow-x-auto pb-2 md:pb-0" aria-label="Pages">
            {adminPages.map(page => (
              <NavLink
                key={page.path}
                to={page.path}
                end={page.path === '/'}
                className={({ isActive }) =>
                  cn(
                    'h-9 px-3 flex items-center rounded-lg text-sm whitespace-nowrap',
                    isActive ? 'bg-ink text-canvas font-medium' : 'text-ink-2 hover:bg-sunken hover:text-ink'
                  )
                }
              >
                {page.label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="ml-auto h-14 flex items-center">
          <AccountMenu />
        </div>
      </header>

      <main className="min-w-0">
        <div className={`mx-auto animate-enter ${wide ? 'max-w-[1800px] px-4 py-3' : 'max-w-[1200px] px-5 md:px-10 py-6 md:py-8'}`} key={location.pathname}>
          <Outlet />
        </div>
      </main>
    </div>
  );
};
