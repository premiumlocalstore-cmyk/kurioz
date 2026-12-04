import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { syncAuthProfile } from '../lib/api';
import type { UserProfile } from '../types/news';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  token: string | null;
  loading: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<boolean>;
  signOut: () => Promise<void>;
  refreshToken: () => Promise<string | null>;
  setProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const idToken = await user.getIdToken();
          setToken(idToken);
          const { profile: synced } = await syncAuthProfile(idToken, {
            displayName: user.displayName,
            photoUrl: user.photoURL,
          });
          setProfile(synced);
          setAuthError(null);
        } catch (err) {
          console.error('Failed to synchronize user profile:', err);
          setAuthError(err instanceof Error ? err.message : 'Unable to sync reader profile.');
        }
      } else {
        setToken(null);
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const refreshToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    const fresh = await auth.currentUser.getIdToken(false);
    setToken(fresh);
    return fresh;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await result.user.getIdToken();
      setToken(idToken);
      const { profile: synced } = await syncAuthProfile(idToken, {
        displayName: result.user.displayName,
        photoUrl: result.user.photoURL,
      });
      setProfile(synced);
      return true;
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Google Sign-In could not be completed.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError(message);
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setToken(null);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        token,
        loading,
        signingIn,
        authError,
        signInWithGoogle,
        signOut,
        refreshToken,
        setProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
