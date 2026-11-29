'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ANONYMOUS_PRINCIPAL, type AuthPrincipal } from './types';

interface AuthContextValue {
  principal: AuthPrincipal;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  openAuthModal: (reasonHint?: string) => void;
  authModalOpen: boolean;
  authModalHint: string | null;
  closeAuthModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [principal, setPrincipal] = useState<AuthPrincipal>(ANONYMOUS_PRINCIPAL);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalHint, setAuthModalHint] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { user?: AuthPrincipal };
        if (data.user) setPrincipal(data.user);
      }
    } catch {
      // Preserve offline/cached principal state when offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // Ignore offline logout error
    }
    setPrincipal(ANONYMOUS_PRINCIPAL);
  }, []);

  const openAuthModal = useCallback((reasonHint?: string) => {
    setAuthModalHint(reasonHint ?? null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalHint(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        principal,
        loading,
        refresh,
        signOut,
        openAuthModal,
        authModalOpen,
        authModalHint,
        closeAuthModal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      principal: ANONYMOUS_PRINCIPAL,
      loading: false,
      refresh: async () => {},
      signOut: async () => {},
      openAuthModal: () => {},
      authModalOpen: false,
      authModalHint: null,
      closeAuthModal: () => {},
    };
  }
  return ctx;
}
