import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { Profile } from '../types';

export interface AuthActionResult {
  error: Error | null;
  needsEmailConfirmation?: boolean;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  isLoading: boolean;
  isConfigured: boolean;
  signUp: (email: string, password: string, name: string) => Promise<AuthActionResult>;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
  enterDemoMode: () => void;
}

interface LocalAccountRecord {
  id: string;
  email: string;
  passwordHash: string;
  salt: string;
  name: string;
  profile: Profile;
}

const LOCAL_ACCOUNTS_KEY = 'pocketpilot_local_accounts';
const LOCAL_SESSION_KEY = 'pocketpilot_local_session_user';
const DEMO_FLAG_KEY = 'pocketpilot_is_demo';
const DEMO_PROFILE_KEY = 'pocketpilot_demo_profile';

const DEFAULT_DEMO_PROFILE: Profile = {
  id: 'demo-student-user',
  name: 'Arjun',
  monthly_budget: 6500,
  currency: 'INR',
  college: 'National Institute of Tech',
  hostel_or_pg: 'Hostel Block B, Room 204',
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function hashPassword(password: string, salt: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(`${salt}:${password}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic encoding if SubtleCrypto is unavailable in insecure context
  let hash = 0;
  const combined = `${salt}:${password}`;
  for (let i = 0; i < combined.length; i++) {
    hash = (hash << 5) - hash + combined.charCodeAt(i);
    hash |= 0;
  }
  return `fb_${Math.abs(hash).toString(16)}`;
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return Math.random().toString(36).slice(2, 14);
}

function getLocalAccounts(): LocalAccountRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as LocalAccountRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalAccounts(accounts: LocalAccountRecord[]) {
  localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
}

function buildLocalUserObj(id: string, email: string, name: string): User {
  return {
    id,
    email,
    user_metadata: { name },
    app_metadata: { provider: 'local' },
    aud: 'authenticated',
    created_at: new Date().toISOString(),
  } as unknown as User;
}

function isLocalOrDemoUser(userId?: string): boolean {
  if (!userId) return false;
  return userId === 'demo-student-user' || userId.startsWith('local_');
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isConfigured = isSupabaseConfigured();

  const [user, setUser] = useState<User | null>(() => {
    if (localStorage.getItem(DEMO_FLAG_KEY) === 'true') {
      return buildLocalUserObj(
        'demo-student-user',
        'pilot.demo@college.edu',
        'Arjun (Hostel B)'
      );
    }
    if (!isConfigured) {
      const savedLocal = localStorage.getItem(LOCAL_SESSION_KEY);
      if (savedLocal) {
        try {
          return JSON.parse(savedLocal) as User;
        } catch {
          localStorage.removeItem(LOCAL_SESSION_KEY);
        }
      }
    }
    return null;
  });

  const [session, setSession] = useState<Session | null>(null);

  const [profile, setProfile] = useState<Profile | null>(() => {
    if (localStorage.getItem(DEMO_FLAG_KEY) === 'true') {
      const savedDemoProfile = localStorage.getItem(DEMO_PROFILE_KEY);
      if (savedDemoProfile) {
        try {
          return JSON.parse(savedDemoProfile) as Profile;
        } catch {
          // ignore
        }
      }
      return DEFAULT_DEMO_PROFILE;
    }
    if (!isConfigured) {
      const savedLocal = localStorage.getItem(LOCAL_SESSION_KEY);
      if (savedLocal) {
        try {
          const parsedUser = JSON.parse(savedLocal) as User;
          const acc = getLocalAccounts().find((a) => a.id === parsedUser.id);
          if (acc) return acc.profile;
        } catch {
          // ignore
        }
      }
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState(() => {
    const isDemo = localStorage.getItem(DEMO_FLAG_KEY) === 'true';
    return !isDemo && isConfigured;
  });

  const fetchProfile = async (userId: string, userMetadataName?: string) => {
    if (isLocalOrDemoUser(userId) || !isConfigured) return;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, monthly_budget, currency, college, hostel_or_pg, created_at, updated_at')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.warn('Error fetching profile:', error.message);
      }

      if (data) {
        setProfile(data as Profile);
      } else {
        const fallbackName = userMetadataName || 'Student Pilot';
        const newProfile = {
          id: userId,
          name: fallbackName,
          monthly_budget: 6000,
          currency: 'INR',
        };

        const { data: created, error: createError } = await supabase
          .from('profiles')
          .insert([newProfile])
          .select('id, name, monthly_budget, currency, college, hostel_or_pg, created_at, updated_at')
          .single();

        if (!createError && created) {
          setProfile(created as Profile);
        } else {
          setProfile(newProfile);
        }
      }
    } catch (err) {
      console.error('Failed to load profile:', err);
    }
  };

  useEffect(() => {
    if (!isConfigured) {
      setIsLoading(false);
      return;
    }

    let initialHandled = false;

    supabase.auth
      .getSession()
      .then(({ data: { session: initialSession } }) => {
        if (initialSession?.user && !initialHandled) {
          initialHandled = true;
          localStorage.removeItem(DEMO_FLAG_KEY);
          setSession(initialSession);
          setUser(initialSession.user);
          fetchProfile(initialSession.user.id, initialSession.user.user_metadata?.name);
        }
        setIsLoading(false);
      })
      .catch(() => {
        setIsLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (event === 'INITIAL_SESSION' && initialHandled) {
        return;
      }
      setSession(newSession);
      if (newSession?.user) {
        if (event === 'INITIAL_SESSION') initialHandled = true;
        localStorage.removeItem(DEMO_FLAG_KEY);
        setUser(newSession.user);
        await fetchProfile(newSession.user.id, newSession.user.user_metadata?.name);
      } else if (localStorage.getItem(DEMO_FLAG_KEY) !== 'true') {
        setUser(null);
        setProfile(null);
      }
      setIsLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [isConfigured]);

  const signUp = async (
    email: string,
    password: string,
    name: string
  ): Promise<AuthActionResult> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (!isConfigured) {
      const accounts = getLocalAccounts();
      if (accounts.some((a) => a.email === cleanEmail)) {
        return { error: new Error('An account with this email already exists. Please sign in.') };
      }

      const salt = generateSalt();
      const passwordHash = await hashPassword(password, salt);
      const localId = `local_${generateSalt()}`;
      const newProfile: Profile = {
        id: localId,
        name: cleanName,
        monthly_budget: 6000,
        currency: 'INR',
        college: 'Campus / Hostel',
        hostel_or_pg: 'Hostel Room',
        created_at: new Date().toISOString(),
      };
      const localUser = buildLocalUserObj(localId, cleanEmail, cleanName);

      saveLocalAccounts([
        ...accounts,
        {
          id: localId,
          email: cleanEmail,
          passwordHash,
          salt,
          name: cleanName,
          profile: newProfile,
        },
      ]);

      localStorage.removeItem(DEMO_FLAG_KEY);
      localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(localUser));
      setUser(localUser);
      setProfile(newProfile);
      setIsLoading(false);
      return { error: null };
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            name: cleanName,
          },
        },
      });

      if (error) {
        return { error: new Error(error.message) };
      }

      // If email confirmation is enabled, session will be null — do NOT fake a logged-in state
      if (data.user && !data.session) {
        return { error: null, needsEmailConfirmation: true };
      }

      if (data.user && data.session) {
        localStorage.removeItem(DEMO_FLAG_KEY);
        setSession(data.session);
        setUser(data.user);

        await supabase.from('profiles').upsert({
          id: data.user.id,
          name: cleanName,
          monthly_budget: 6000,
          currency: 'INR',
        });

        await fetchProfile(data.user.id, cleanName);
      }

      return { error: null };
    } catch (err: unknown) {
      return {
        error: err instanceof Error ? err : new Error('Registration failed. Please try again.'),
      };
    }
  };

  const signIn = async (email: string, password: string): Promise<AuthActionResult> => {
    const cleanEmail = email.trim().toLowerCase();

    if (!isConfigured) {
      const accounts = getLocalAccounts();
      const account = accounts.find((a) => a.email === cleanEmail);
      if (!account) {
        return {
          error: new Error(
            'No account found for this email. Please sign up first or use Demo Mode.'
          ),
        };
      }

      const candidateHash = await hashPassword(password, account.salt);
      if (candidateHash !== account.passwordHash) {
        return { error: new Error('Invalid email or password.') };
      }

      const localUser = buildLocalUserObj(account.id, account.email, account.name);
      localStorage.removeItem(DEMO_FLAG_KEY);
      localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(localUser));
      setUser(localUser);
      setProfile(account.profile);
      setIsLoading(false);
      return { error: null };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        return { error: new Error(error.message) };
      }

      if (data.user && data.session) {
        localStorage.removeItem(DEMO_FLAG_KEY);
        setSession(data.session);
        setUser(data.user);
        await fetchProfile(data.user.id, data.user.user_metadata?.name);
      }

      return { error: null };
    } catch (err: unknown) {
      return {
        error: err instanceof Error ? err : new Error('Sign in failed. Please check your connection.'),
      };
    }
  };

  const signOut = async () => {
    const activeUserId = user?.id;
    localStorage.removeItem(DEMO_FLAG_KEY);
    localStorage.removeItem(LOCAL_SESSION_KEY);
    // Clean legacy keys if present
    localStorage.removeItem('pocketpilot_current_user');
    localStorage.removeItem('pocketpilot_current_profile');
    if (activeUserId) {
      sessionStorage.removeItem(`pocketpilot_chat_history_${activeUserId}`);
      sessionStorage.removeItem(`pocketpilot_jarvis_history_${activeUserId}`);
    }

    if (isConfigured) {
      try {
        await supabase.auth.signOut();
      } catch (err) {
        console.warn('Supabase signOut error:', err);
      }
    }
    setUser(null);
    setSession(null);
    setProfile(null);
  };

  const updateProfile = async (updates: Partial<Profile>) => {
    if (!user) return { error: new Error('User not logged in') };

    // Strict allow-list prevents mass-assignment / id tampering
    const safeUpdates: Partial<Profile> = {
      ...(updates.name !== undefined ? { name: updates.name } : {}),
      ...(updates.monthly_budget !== undefined
        ? { monthly_budget: Number(updates.monthly_budget) }
        : {}),
      ...(updates.currency !== undefined ? { currency: updates.currency } : {}),
      ...(updates.college !== undefined ? { college: updates.college } : {}),
      ...(updates.hostel_or_pg !== undefined ? { hostel_or_pg: updates.hostel_or_pg } : {}),
    };

    // Handle local or demo profile persistence cleanly
    if (!isConfigured || isLocalOrDemoUser(user.id)) {
      const nextProfile: Profile = {
        ...(profile || {
          id: user.id,
          name: user.user_metadata?.name || 'Student Pilot',
          monthly_budget: 6000,
          currency: 'INR',
        }),
        ...safeUpdates,
        id: user.id,
        updated_at: new Date().toISOString(),
      };

      if (user.id === 'demo-student-user') {
        localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(nextProfile));
      } else {
        const accounts = getLocalAccounts().map((acc) =>
          acc.id === user.id
            ? {
                ...acc,
                name: nextProfile.name || acc.name,
                profile: nextProfile,
              }
            : acc
        );
        saveLocalAccounts(accounts);
      }

      setProfile(nextProfile);
      return { error: null };
    }

    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({
          ...safeUpdates,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)
        .select('id, name, monthly_budget, currency, college, hostel_or_pg, created_at, updated_at')
        .single();

      if (error) throw error;
      if (data) setProfile(data as Profile);

      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  };

  const enterDemoMode = () => {
    localStorage.removeItem(LOCAL_SESSION_KEY);
    localStorage.setItem(DEMO_FLAG_KEY, 'true');

    const savedDemoProfile = localStorage.getItem(DEMO_PROFILE_KEY);
    let demoProf = DEFAULT_DEMO_PROFILE;
    if (savedDemoProfile) {
      try {
        demoProf = JSON.parse(savedDemoProfile) as Profile;
      } catch {
        demoProf = DEFAULT_DEMO_PROFILE;
      }
    }

    setUser(
      buildLocalUserObj(
        'demo-student-user',
        'pilot.demo@college.edu',
        demoProf.name || 'Arjun (Hostel B)'
      )
    );
    setSession(null);
    setProfile(demoProf);
    setIsLoading(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        isLoading,
        isConfigured,
        signUp,
        signIn,
        signOut,
        updateProfile,
        refreshProfile,
        enterDemoMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
