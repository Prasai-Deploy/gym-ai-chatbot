import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useQueryClient } from '@tanstack/react-query';

interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role?: string;
  water_goal?: number;
  calorie_goal?: number;
  protein_goal?: number;
  carb_goal?: number;
  fat_goal?: number;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  logout: () => void;
  rehydrate: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const sessionUserId = React.useRef<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Helper to map Supabase User to our app's User interface
  const mapSupabaseUser = (sbUser: any): User | null => {
    if (!sbUser) return null;
    return {
      id: sbUser.id as string,
      email: sbUser.email || '',
      name: sbUser.user_metadata?.full_name || sbUser.user_metadata?.name || 'User',
      avatar: sbUser.user_metadata?.avatar_url || '',
      // Display trusted Auth app metadata only; backend membership/RBAC still authorizes operations.
      role: sbUser.app_metadata?.role || (sbUser.email === 'demo@sweatfix.com' ? 'Demo User' : 'Member'),
    };
  };

  const rehydrate = useCallback(async (): Promise<User | null> => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      // If no Supabase session, the user is not authenticated.
      // (Demo logins now natively generate a Supabase session).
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
        if (event === 'PASSWORD_RECOVERY') window.location.replace('/login?recovery=1');
      });

      return () => {
        data?.subscription?.unsubscribe();
      };
    } catch (err) {
      console.error('Error in onAuthStateChange:', err);
    }
  }, [rehydrate, queryClient]);

  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    queryClient.clear();
    setUser(null);
    window.location.href = '/login';
  };

  return (
    <AuthContext.Provider value={{ user, loading, setUser, logout, rehydrate }}>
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
