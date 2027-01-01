import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [counts, setCounts] = useState({ workspaces: 0, unreadNotifications: 0, pendingInvites: 0 });
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState(() => localStorage.getItem('syncspace_token'));

  const refreshMe = useCallback(async () => {
    const stored = localStorage.getItem('syncspace_token');
    if (!stored) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.data.user);
      setCounts(data.data.counts);
      return data.data.user;
    } catch {
      localStorage.removeItem('syncspace_token');
      setToken(null);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    const handleUnauth = () => {
      setToken(null);
      setUser(null);
    };
    window.addEventListener('syncspace:unauthorized', handleUnauth);
    return () => window.removeEventListener('syncspace:unauthorized', handleUnauth);
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('syncspace_token', data.data.token);
    setToken(data.data.token);
    setUser(data.data.user);
    await refreshMe();
    return data.data;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('syncspace_token', data.data.token);
    setToken(data.data.token);
    setUser(data.data.user);
    await refreshMe();
    return data.data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network error on logout
    }
    localStorage.removeItem('syncspace_token');
    setToken(null);
    setUser(null);
    setCounts({ workspaces: 0, unreadNotifications: 0, pendingInvites: 0 });
  };

  const updateUser = (nextUser) => setUser(nextUser);
  const setUnreadNotifications = (n) =>
    setCounts((prev) => ({ ...prev, unreadNotifications: n }));

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        counts,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshMe,
        updateUser,
        setUnreadNotifications,
        setToken: (nextToken) => {
          localStorage.setItem('syncspace_token', nextToken);
          setToken(nextToken);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
