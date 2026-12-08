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
    <div className="staff-auth bg-staff-canvas flex flex-col items-center justify-center gap-3 select-none" role="status">
      <div className="h-8 w-8 rounded-full border-2 border-staff-line border-t-staff-accent-strong motion-safe:animate-spin" aria-hidden="true" />
      <span className="text-xs font-semibold text-staff-muted font-sans tracking-wide">
        Authenticating with STRIVA...
      </span>
    </div>
  );
}
