import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getStoredToken, setStoredToken } from '../services/apiClient';
import { authService } from '../services/authService';
import type { AdministratorPermissions, Profile } from '../types/auth';

interface AuthContextValue {
  user: Profile | null;
  permissions: AdministratorPermissions | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  establishSession: (accessToken: string, user: Profile) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [permissions, setPermissions] = useState<AdministratorPermissions | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setPermissions(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const data = await authService.me();
      setUser(data.user);
      setPermissions(data.permissions);
    } catch {
      setStoredToken(null);
      setUser(null);
      setPermissions(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const establishSession = useCallback(
    async (accessToken: string, initialUser: Profile) => {
      setStoredToken(accessToken);
      setUser(initialUser);
      try {
        const data = await authService.me();
        setUser(data.user);
        setPermissions(data.permissions);
      } catch {
        // Keep initial user if /me fails transiently; ProtectedRoute will re-validate
      }
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await authService.logout();
      }
    } catch {
      // Proceed with local token cleanup even if server logout call fails
    } finally {
      setStoredToken(null);
      setUser(null);
      setPermissions(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        isLoading,
        isAuthenticated: Boolean(user),
        establishSession,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
