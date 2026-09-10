import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, apiRequest, tokenStore } from '@/lib/api';
import type { User } from '@/types';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

interface AuthPayload {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const queryClient = useQueryClient();

  // On boot, a stored token is verified against the server rather than trusted,
  // so a revoked or expired session lands on the login screen immediately.
  React.useEffect(() => {
    let cancelled = false;

    async function restoreSession(): Promise<void> {
      if (!tokenStore.access && !tokenStore.refresh) {
        setIsLoading(false);
        return;
      }
      try {
        const currentUser = await api<User>('/auth/me');
        if (!cancelled) setUser(currentUser);
      } catch {
        tokenStore.clear();
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = React.useCallback(async (email: string, password: string) => {
    const { data } = await apiRequest<AuthPayload>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    tokenStore.set(data.accessToken, data.refreshToken);
    setUser(data.user);
  }, []);

  const register = React.useCallback(async (name: string, email: string, password: string) => {
    const { data } = await apiRequest<AuthPayload>('/auth/register', {
      method: 'POST',
      body: { name, email, password },
    });
    tokenStore.set(data.accessToken, data.refreshToken);
    setUser(data.user);
  }, []);

  const logout = React.useCallback(async () => {
    try {
      await apiRequest('/auth/logout', {
        method: 'POST',
        body: { refreshToken: tokenStore.refresh },
      });
    } catch {
      // Signing out locally matters more than the server acknowledging it.
    }
    tokenStore.clear();
    setUser(null);
    // Clear cached data so the next account never sees the previous one's.
    queryClient.clear();
  }, [queryClient]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      updateUser: setUser,
    }),
    [user, isLoading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = React.useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside an AuthProvider');
  return context;
}
