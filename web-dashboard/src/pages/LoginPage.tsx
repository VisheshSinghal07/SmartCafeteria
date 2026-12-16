import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuthStore, APP_ONLY_MESSAGE } from '../store/authStore';
import { getDefaultRouteForRole } from '../routes/ProtectedRoute';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Field';
import { cn, getErrorMessage } from '../lib/utils';

const demoAccounts = [
  { label: 'Administrator', email: 'admin@smartcampus.edu' },
  { label: 'Cafeteria staff', email: 'cafeteria@smartcampus.edu' },
];

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, isLoading } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await login(email, password);
      navigate(getDefaultRouteForRole(useAuthStore.getState().user?.role));
    } catch (err) {
      setError(
        err instanceof Error && err.message === APP_ONLY_MESSAGE
          ? APP_ONLY_MESSAGE
          : getErrorMessage(err, 'We couldn’t sign you in. Check your email and password.')
      );
    }
  };

  return (
    <div>
      <h1 className="font-serif text-[40px] leading-tight text-ink">Sign in</h1>
      <p className="text-sm text-ink-3 mt-2">Cafeteria staff and administrators use their campus account.</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        {error && (
          <div role="alert" className="px-3.5 py-3 rounded-lg bg-critical-soft text-critical text-[13px]">
            {error}
          </div>
        )}
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="name@smartcampus.edu"
          required
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="Your password"
          required
        />
        <Button type="submit" size="lg" className="w-full mt-2" isLoading={isLoading}>
          {!isLoading && (
            <>
              Continue <ArrowRight className="w-4 h-4" />
            </>
          )}
        </Button>
        <button type="button" onClick={() => navigate('/forgot-password')} className="w-full text-center text-[13px] text-ink-3 hover:text-ink underline underline-offset-2">
          Forgot your password?
        </button>
      </form>

      <div className="mt-10">
        <p className="text-xs text-ink-3 mb-2">Select a demo account, then enter its demo password.</p>
        <ul className="border border-line rounded-xl divide-y divide-line overflow-hidden">
          {demoAccounts.map(account => {
            const active = email === account.email;
            return (
              <li key={account.email}>
                <button
                  type="button"
                  onClick={() => {
                    setEmail(account.email);
                    setPassword('');
                    setError(null);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between px-3.5 h-10 text-left text-[13px] transition-colors',
                    active ? 'bg-sunken text-ink font-medium' : 'text-ink-2 hover:bg-canvas'
                  )}
                >
                  <span>{account.label}</span>
                  <span className="text-ink-4 text-xs">{account.email.split('@')[0]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
