import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

const destinations: Record<string, { success: string; fallback: string }> = {
  'owner-setup': { success: '/gym-setup', fallback: '/login?returnTo=%2Fgym-setup' },
  recovery: { success: '/login?recovery=1', fallback: '/login' },
  'member-setup': { success: '/member/activate', fallback: '/member/login?returnTo=%2Fmember%2Factivate' },
  'member-recovery': { success: '/member/login?recovery=1', fallback: '/member/login' },
};

export function AuthCallback() {
  const navigate = useNavigate();
  const { search } = useLocation();
  const flow = new URLSearchParams(search).get('flow');
  const { rehydrate } = useAuth();

  useEffect(() => {
    const destination = flow && Object.hasOwn(destinations, flow) ? destinations[flow] : undefined;
    if (!destination) {
      navigate('/login', { replace: true });
      return;
    }

    let isMounted = true;
    let authSubscription: { unsubscribe(): void } | undefined;
    let timeout: number | undefined;
    let restoring = false;
    const { fallback, success } = destination;

    const restore = async () => {
      if (!isMounted || restoring) return;
      restoring = true;
      window.clearTimeout(timeout);
      authSubscription?.unsubscribe();
      const user = await rehydrate();
      if (isMounted) navigate(user ? success : fallback, { replace: true });
    };

    const handleCallback = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          if (isMounted) navigate(fallback, { replace: true });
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
            if (isMounted && !restoring) navigate(fallback, { replace: true });
          }, 4000);
        }
      } catch {
        if (isMounted) navigate(fallback, { replace: true });
      }
    };

    handleCallback();

    return () => {
      isMounted = false;
      window.clearTimeout(timeout);
      authSubscription?.unsubscribe();
    };
  }, [navigate, flow, rehydrate]);

  return (
    <div className="staff-auth bg-staff-canvas flex flex-col items-center justify-center gap-3 select-none" role="status">
      <div className="h-8 w-8 rounded-full border-2 border-staff-line border-t-staff-accent-strong motion-safe:animate-spin" aria-hidden="true" />
      <span className="text-xs font-semibold text-staff-muted font-sans tracking-wide">
        Authenticating with STRIVA...
      </span>
    </div>
  );
}
