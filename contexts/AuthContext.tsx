'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import type { UserProfile } from '@/types';
import type { User } from 'firebase/auth';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const DEMO_AUTH = process.env.NEXT_PUBLIC_DEMO_AUTH === 'true';

// ─── Demo Auth (no Firebase needed) ────────────────────────────────────────────
const DEMO_USER_KEY = 'mg_demo_user';
const DEMO_PROFILE_KEY = 'mg_profile';

function makeDemoUser(email: string): User {
  const uid = 'demo-' + btoa(email).replace(/=/g, '').slice(0, 12);
  return {
    uid,
    email,
    displayName: email.split('@')[0],
    emailVerified: true,
    isAnonymous: false,
    providerData: [],
    refreshToken: '',
    tenantId: null,
    phoneNumber: null,
    photoURL: null,
    providerId: 'password',
    metadata: {} as User['metadata'],
    getIdToken: async () => 'demo-token',
    getIdTokenResult: async () => ({ token: 'demo-token' } as ReturnType<User['getIdTokenResult']> extends Promise<infer R> ? R : never),
    reload: async () => {},
    toJSON: () => ({}),
    delete: async () => {},
  } as unknown as User;
}

// ─── Real Firebase Auth ─────────────────────────────────────────────────────────
async function getRealAuthModule() {
  const [
    { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut },
    { auth },
    { getUserProfile },
  ] = await Promise.all([
    import('firebase/auth'),
    import('@/lib/firebase/client'),
    import('@/lib/firebase/firestore'),
  ]);
  return { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, auth, getUserProfile };
}

// ─── Provider ───────────────────────────────────────────────────────────────────
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = async () => {
    if (!user) return;
    if (DEMO_AUTH) {
      const { demoGetUserProfile } = await import('@/lib/demo-store');
      const p = await demoGetUserProfile(user.uid);
      setProfile(p);
      return;
    }
    const { getUserProfile } = await import('@/lib/firebase/firestore');
    const p = await getUserProfile(user.uid);
    setProfile(p);
  };

  useEffect(() => {
    if (DEMO_AUTH) {
      // Restore session from localStorage
      const stored = localStorage.getItem(DEMO_USER_KEY);
      if (stored) {
        const u = JSON.parse(stored) as { email: string };
        const demoUser = makeDemoUser(u.email);
        setUser(demoUser);
        const profileStored = localStorage.getItem(DEMO_PROFILE_KEY + '_' + demoUser.uid);
        if (profileStored) {
          try { setProfile(JSON.parse(profileStored)); } catch { setProfile(null); }
        } else {
          setProfile(null);
        }
      }
      setLoading(false);
      return;
    }

    // Real Firebase
    getRealAuthModule().then(({ onAuthStateChanged, auth, getUserProfile }) => {
      const unsubscribe = onAuthStateChanged(auth, async (u) => {
        setUser(u);
        if (u) {
          try {
            const p = await getUserProfile(u.uid);
            setProfile(p);
          } catch {
            setProfile(null);
          }
        } else {
          setProfile(null);
        }
        setLoading(false);
      });
      return unsubscribe;
    });
  }, []);

  const signIn = async (email: string, password: string) => {
    if (DEMO_AUTH) {
      const accounts: Record<string, string> = JSON.parse(localStorage.getItem('mg_accounts') || '{}');
      if (!accounts[email]) throw new Error('No account found. Please sign up first.');
      if (accounts[email] !== password) throw new Error('Incorrect password.');
      const u = makeDemoUser(email);
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify({ email }));
      setUser(u);
      const profileStored = localStorage.getItem(DEMO_PROFILE_KEY + '_' + u.uid);
      if (profileStored) {
        try { setProfile(JSON.parse(profileStored)); } catch { setProfile(null); }
      } else {
        setProfile(null);
      }
      return;
    }
    const { signInWithEmailAndPassword, auth } = await getRealAuthModule();
    await signInWithEmailAndPassword(auth, email, password);
  };

  const signUp = async (email: string, password: string): Promise<User> => {
    if (DEMO_AUTH) {
      const accounts: Record<string, string> = JSON.parse(localStorage.getItem('mg_accounts') || '{}');
      if (accounts[email]) throw new Error('Account already exists. Please sign in.');
      accounts[email] = password;
      localStorage.setItem('mg_accounts', JSON.stringify(accounts));
      const u = makeDemoUser(email);
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify({ email }));
      setUser(u);
      return u;
    }
    const { createUserWithEmailAndPassword, auth } = await getRealAuthModule();
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    return cred.user;
  };

  const logout = async () => {
    if (DEMO_AUTH) {
      localStorage.removeItem(DEMO_USER_KEY);
      setUser(null);
      setProfile(null);
      return;
    }
    const { signOut, auth } = await getRealAuthModule();
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, signUp, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

