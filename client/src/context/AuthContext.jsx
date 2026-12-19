import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/auth';
import { onUnauthorized, tokenStorage } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [memberships, setMemberships] = useState([]);
  // True until we know whether a stored token is still valid.
  const [loading, setLoading] = useState(() => Boolean(tokenStorage.get()));

  const logout = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
    setMemberships([]);
  }, []);

  const refresh = useCallback(async () => {
    const profile = await authApi.fetchMe();
    setUser(profile.user);
    setMemberships(profile.memberships);
    return profile;
  }, []);

  useEffect(() => {
    onUnauthorized(logout);
    if (!tokenStorage.get()) return;
    refresh()
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [logout, refresh]);

  const startSession = useCallback(
    async ({ token }) => {
      tokenStorage.set(token);
      await refresh();
    },
    [refresh]
  );

  const login = useCallback(
    async (credentials) => startSession(await authApi.login(credentials)),
    [startSession]
  );

  const register = useCallback(
    async (details) => startSession(await authApi.register(details)),
    [startSession]
  );

  const value = useMemo(
    () => ({ user, memberships, loading, login, register, logout, refresh }),
    [user, memberships, loading, login, register, logout, refresh]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return context;
}
