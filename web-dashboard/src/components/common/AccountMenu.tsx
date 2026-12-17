import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, Settings, UtensilsCrossed } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { roleLabel } from '../../lib/status';
import { Avatar } from '../ui/Feedback';

const itemStyle = 'w-full flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-sm text-ink-2 hover:bg-sunken hover:text-ink';

/** Who is signed in, and signing out. Cafe staff also reach their settings from here. */
export const AccountMenu: React.FC = () => {
  const { user, logout } = useAuthStore();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(v => !v)} aria-label="Account menu" aria-expanded={open} className="flex rounded-full">
        <Avatar name={user?.name} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-line bg-surface p-1 shadow-lg">
          <div className="px-2.5 py-2 mb-1 border-b border-line">
            <p className="text-[13px] font-medium text-ink truncate">{user?.name}</p>
            <p className="text-xs text-ink-3">{user?.role ? roleLabel[user.role] : ''}</p>
          </div>
          {/* The administrator has tabs for these. */}
          {user?.role !== 'ADMIN' && location.pathname !== '/cafeteria' && (
            <Link to="/cafeteria" className={itemStyle}>
              <UtensilsCrossed className="w-4 h-4" strokeWidth={1.75} /> Back to orders
            </Link>
          )}
          {user?.role !== 'ADMIN' && (
            <Link to="/settings" className={itemStyle}>
              <Settings className="w-4 h-4" strokeWidth={1.75} /> Settings
            </Link>
          )}
          <button onClick={logout} className={itemStyle}>
            <LogOut className="w-4 h-4" strokeWidth={1.75} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
};
