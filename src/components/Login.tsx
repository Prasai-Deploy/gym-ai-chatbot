import React, { useState, useEffect, useRef } from 'react';
import { Dumbbell, ArrowRight, Sparkles, Shield } from '../design-system/icons';
import { Button } from '../design-system/components/Button';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { Navigate, useNavigate, useLocation, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { authReturnPath, rememberAuthReturn } from '../lib/authReturn';
import { LOGIN_BACKGROUND_VIDEO } from '../config/loginBackground';
import { ArrowLeft } from 'lucide-react';

export function Login() {
  const [demoLoading, setDemoLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailMode, setEmailMode] = useState<'login' | 'register' | 'recover'>('login');
  const [emailLoading, setEmailLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const { user, loading, rehydrate } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isRecovery = new URLSearchParams(location.search).get('recovery') === '1';
  const requested = (location.state as { from?: { pathname?: unknown; search?: unknown } } | null)?.from;
  const from = authReturnPath(typeof requested?.pathname === 'string'
    ? requested.pathname + (typeof requested.search === 'string' ? requested.search : '') : null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (videoRef.current) {
        if (document.hidden) {
          videoRef.current.pause();
        } else {
          videoRef.current.play().catch(() => {});
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050608] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#84CC16]/20 border-t-[#84CC16] rounded-full animate-spin" />
      </div>
    );
  }

  if (user && !isRecovery) {
    return <Navigate to={from} replace />;
  }

  const handleEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setEmailLoading(true);
    setAuthError('');
    setAuthMessage('');
    try {
      if (isRecovery) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        navigate('/v3/profile', { replace: true });
      } else if (emailMode === 'recover') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/callback?flow=recovery`,
        });
        if (error) throw error;
        setAuthMessage('If an account exists, check your email for a password reset link.');
      } else {
        rememberAuthReturn(from);
        const result = emailMode === 'register'
          ? await supabase.auth.signUp({ email: email.trim(), password,
              options: { emailRedirectTo: `${window.location.origin}/auth/callback` } })
          : await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (result.error) throw result.error;
        if (result.data.session) {
          if (!await rehydrate()) throw new Error('Unable to restore your session. Please sign in again.');
          navigate(from, { replace: true });
        } else {
          setAuthMessage('Check your email to confirm your account, then sign in.');
        }
      }
    } catch (error: unknown) {
      setAuthError(error instanceof Error ? error.message : 'Authentication failed. Please try again.');
    } finally {
      setEmailLoading(false);
    }
  };

  // Supabase OAuth preserves existing account identity and the server controls access.
  const handleLogin = async () => {
    try {
      setGoogleLoading(true);
      rememberAuthReturn(from);
      const redirectOrigin = window.location.origin;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${redirectOrigin}/auth/callback`,
        },
      });

      if (error) {
        setAuthError(error.message || 'Google login initialization failed.');
      }
    } catch (err: any) {
      console.error('Google login exception:', err);
      setAuthError(err?.message || 'Google login initialization failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    try {
      const password = import.meta.env.VITE_DEMO_PASSWORD || 'demo@2026';

      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: 'demo@sweatfix.com',
        password: password,
      });

      if (authError || !authData.session) {
        throw new Error(authError?.message || 'Failed to authenticate demo user');
      }

      // Rehydrate session context
      const restoredUser = await rehydrate();
      if (!restoredUser) {
        throw new Error('Failed to load demo profile.');
      }

      navigate(from, { replace: true });
    } catch (error: any) {
      console.error('[Login] Demo login error:', error);
      alert(error.message || 'Demo login failed. Please try again.');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center relative overflow-hidden bg-[#050608]">
      {/* Fullscreen Looping Video Background */}
      {!videoError && (
        <>
          <video
            ref={videoRef}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            onError={() => setVideoError(true)}
            className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none opacity-25"
            style={{ transform: 'translate3d(0, 0, 0)' }}
          >
            <source src={LOGIN_BACKGROUND_VIDEO} type="video/mp4" />
          </video>
          {/* Dark atmospheric overlay */}
          <div className="absolute inset-0 bg-[#050608]/85 backdrop-blur-[2px] z-[1] pointer-events-none" />
        </>
      )}

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="max-w-md w-full relative z-10 flex flex-col items-center gap-6"
      >
        {/* Brand Icon */}
        <div className="w-16 h-16 rounded-2xl bg-[#11141D] border border-[#84CC16]/20 shadow-lg flex items-center justify-center text-[#84CC16]">
          <Dumbbell className="w-8 h-8" />
        </div>

        {/* Title & Tagline */}
        <div className="flex flex-col gap-1.5">
          <h1 className="text-4xl sm:text-5xl font-extrabold text-white font-display tracking-tight">
            STRIVA
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 font-medium max-w-xs">
            Your AI Fitness Companion
          </p>
        </div>

        {/* Free MVP access */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-semibold shadow-sm">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Free fitness access. No payment required.</span>
        </div>

        <form onSubmit={handleEmail} className="w-full rounded-2xl bg-[#11141D] border border-white/[0.08] p-6 flex flex-col gap-4 text-left">
          <h2 className="text-lg font-bold text-white">{isRecovery ? 'Choose a new password' : emailMode === 'register' ? 'Create your account' : emailMode === 'recover' ? 'Reset your password' : 'Sign in with email'}</h2>
          {!isRecovery && <label className="text-sm text-slate-300">Email
            <input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} className="mt-1 w-full min-h-[44px] rounded-lg bg-[#050608] border border-slate-700 p-3 text-white" />
          </label>}
          {(isRecovery || emailMode !== 'recover') && <label className="text-sm text-slate-300">Password
            <input type="password" autoComplete={emailMode === 'register' || isRecovery ? 'new-password' : 'current-password'} required minLength={emailMode === 'register' || isRecovery ? 8 : 1} value={password} onChange={event => setPassword(event.target.value)} className="mt-1 w-full min-h-[44px] rounded-lg bg-[#050608] border border-slate-700 p-3 text-white" />
          </label>}
          {authError && <p role="alert" className="text-sm text-red-400">{authError}</p>}
          {authMessage && <p role="status" className="text-sm text-lime-400">{authMessage}</p>}
          <Button type="submit" isLoading={emailLoading} className="w-full">{isRecovery ? 'Save password' : emailMode === 'register' ? 'Register for free' : emailMode === 'recover' ? 'Send reset link' : 'Sign in'}</Button>
          {!isRecovery && <div className="flex flex-wrap gap-4 text-xs text-slate-300">
            <button type="button" className="min-h-[44px] underline" onClick={() => { setEmailMode(emailMode === 'register' ? 'login' : 'register'); setAuthError(''); setAuthMessage(''); }}>{emailMode === 'register' ? 'Already registered? Sign in' : 'Create a free account'}</button>
            <button type="button" className="min-h-[44px] underline" onClick={() => { setEmailMode(emailMode === 'recover' ? 'login' : 'recover'); setAuthError(''); setAuthMessage(''); }}>{emailMode === 'recover' ? 'Back to sign in' : 'Forgot password?'}</button>
          </div>}
        </form>

        {/* Actions Card */}
        <div className="w-full rounded-2xl bg-[#11141D] border border-white/[0.08] p-6 flex flex-col gap-4 shadow-xl">
          <button
            type="button"
            onClick={handleLogin}
            disabled={googleLoading}
            className="w-full py-3.5 rounded-xl bg-white hover:bg-slate-100 active:bg-slate-200 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-3 transition-colors shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60 cursor-pointer"
          >
            <span className="w-4 h-4 font-bold" aria-hidden="true">G</span>
            <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
          </button>

          <p className="text-[11px] text-slate-400 leading-relaxed -mt-1">
            Register or sign in to use STRIVA. No subscription or trial activation required.
          </p>

          <div className="flex items-center gap-3 my-1">
            <div className="flex-1 h-px bg-white/[0.06]" />
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Or</span>
            <div className="flex-1 h-px bg-white/[0.06]" />
          </div>

          <Button
            variant="primary"
            size="lg"
            className="w-full font-bold shadow-md shadow-orange-500/20"
            isLoading={demoLoading}
            onClick={handleDemoLogin}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Explore demo account
          </Button>

          <span className="text-[11px] text-slate-400">
            Instant 1-click test access with complete telemetry.
          </span>
        </div>

        {/* Home link */}
        <div className="flex items-center gap-4 text-xs font-medium text-slate-400">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer py-1 px-2.5 rounded-lg hover:bg-white/[0.04]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to STRIVA Home</span>
          </Link>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Shield className="w-3.5 h-3.5" />
          <span>Secure sign-in powered by Supabase</span>
        </div>
      </motion.div>
    </div>
  );
}
