import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { authService } from '../services/auth.service';
import { Button } from '../components/ui/Button';
import { getErrorMessage } from '../lib/utils';

export const VerifyEmailPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = useMemo(() => params.get('token') || '', [params]);
  const supabaseAccessToken = useMemo(() => new URLSearchParams(window.location.hash.replace(/^#/, '')).get('access_token') || '', []);
  const [state, setState] = useState<'loading' | 'success' | 'error'>(token || supabaseAccessToken ? 'loading' : 'error');
  const [message, setMessage] = useState(token || supabaseAccessToken ? '' : 'This verification link is missing its token.');

  useEffect(() => {
    if (!token && !supabaseAccessToken) return;
    const verify = token ? authService.verifyEmail(token) : authService.verifySupabaseEmail(supabaseAccessToken);
    verify.then(() => setState('success')).catch(error => {
      setState('error');
      setMessage(getErrorMessage(error, 'This verification link is invalid or expired.'));
    });
  }, [token, supabaseAccessToken]);

  if (state === 'loading') return <div className="text-center text-sm text-ink-3 py-12">Verifying your email…</div>;
  if (state === 'success') {
    return <div className="text-center"><CheckCircle2 className="w-10 h-10 text-ok mx-auto mb-5" /><h1 className="font-serif text-[40px] leading-tight text-ink">Email verified</h1><p className="text-sm text-ink-3 mt-2 leading-relaxed">Your Smart Campus account is now verified.</p><Button className="w-full mt-8" size="lg" onClick={() => navigate('/login')}>Return to sign in</Button></div>;
  }
  return <div className="text-center"><XCircle className="w-10 h-10 text-critical mx-auto mb-5" /><h1 className="font-serif text-[40px] leading-tight text-ink">Link unavailable</h1><p className="text-sm text-ink-3 mt-2 leading-relaxed">{message}</p><Button className="w-full mt-8" size="lg" onClick={() => navigate('/login')}>Return to sign in</Button></div>;
};
