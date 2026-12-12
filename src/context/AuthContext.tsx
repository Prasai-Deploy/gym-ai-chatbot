import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { useQueryClient } from '@tanstack/react-query';

interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: (destination?: '/login' | '/member/login') => Promise<void>;
  rehydrate: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const sessionUserId = React.useRef<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const mapSupabaseUser = (sbUser?: SupabaseUser): User | null => {
    if (!sbUser) return null;
    return {
      id: sbUser.id,
      email: sbUser.email || '',
      name: sbUser.user_metadata?.full_name || sbUser.user_metadata?.name || 'User',
      avatar: sbUser.user_metadata?.avatar_url || '',
    };
  };

  const rehydrate = useCallback(async (): Promise<User | null> => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        setUser(null);
        return null;
      }

      const mappedUser = mapSupabaseUser(session.user);
      sessionUserId.current = session.user.id;
      setUser(mappedUser);
      return mappedUser;
    } catch (error) {
      console.error('[AuthContext] Failed to load session:', error);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    rehydrate();

    try {
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        const nextId = session?.user.id ?? null;
        if (sessionUserId.current !== nextId) queryClient.clear();
        sessionUserId.current = nextId;
        setUser(mapSupabaseUser(session?.user));
        if (event === 'PASSWORD_RECOVERY') {
          const flow = new URLSearchParams(window.location.search).get('flow');
          window.location.replace(flow === 'member-recovery' ? '/member/login?recovery=1' : '/login?recovery=1');
        }
      });

      return () => {
        data?.subscription?.unsubscribe();
      };
    } catch (err) {
      console.error('Error in onAuthStateChange:', err);
    }
  }, [rehydrate, queryClient]);

  const logout = async (destination: '/login' | '/member/login' = '/login') => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    queryClient.clear();
    setUser(null);
    window.location.href = destination;
  };

  return (
    <AuthContext.Provider value={{ user, loading, logout, rehydrate }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
