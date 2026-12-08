import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export function AuthCallback() {
  const navigate = useNavigate();
  const { search } = useLocation();
  const recovery = new URLSearchParams(search).get('flow') === 'recovery';
  const { rehydrate } = useAuth();

  useEffect(() => {
    if (!recovery) {
      navigate('/login', { replace: true });
      return;
    }

    let isMounted = true;
    let authSubscription: { unsubscribe(): void } | undefined;
    let timeout: number | undefined;
    let restoring = false;

    const restore = async () => {
      if (!isMounted || restoring) return;
      restoring = true;
      window.clearTimeout(timeout);
      authSubscription?.unsubscribe();
      const user = await rehydrate();
      if (isMounted) navigate(user ? '/login?recovery=1' : '/login', { replace: true });
    };

    const handleCallback = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error('Auth callback error:', error);
          if (isMounted) navigate('/login', { replace: true });
          return;
        }
        
        if (session) {
          await restore();
        } else if (isMounted) {
          const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
            if (nextSession) window.setTimeout(() => void restore(), 0);
          });
          authSubscription = data.subscription;
          timeout = window.setTimeout(() => {
            if (isMounted && !restoring) navigate('/login', { replace: true });
          }, 4000);
        }
      } catch (err) {
        console.error('Unexpected auth callback error:', err);
        if (isMounted) navigate('/login', { replace: true });
      }
    };

    handleCallback();

    return () => {
      isMounted = false;
      window.clearTimeout(timeout);
      authSubscription?.unsubscribe();
    };
  }, [navigate, recovery, rehydrate]);

  return (
    <div className="min-h-screen bg-[#050608] flex flex-col items-center justify-center gap-3 select-none">
      <div className="w-8 h-8 border-2 border-orange-500/20 border-t-orange-500 rounded-full animate-spin" />
      <span className="text-xs font-semibold text-slate-400 font-sans tracking-wide">
        Authenticating with STRIVA...
      </span>
    </div>
  );
}
