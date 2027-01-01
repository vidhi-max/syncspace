import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const { socket } = useSocket();
  const [workspaces, setWorkspaces] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchWorkspaces = useCallback(async () => {
    if (!isAuthenticated) {
      setWorkspaces([]);
      return [];
    }
    setLoading(true);
    try {
      const { data } = await api.get('/workspaces');
      setWorkspaces(data.data.workspaces || []);
      return data.data.workspaces || [];
    } catch {
      return [];
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchWorkspaces();
  }, [fetchWorkspaces]);

  const joinWorkspaceRoom = useCallback(
    (workspaceId) => {
      if (socket && workspaceId) {
        socket.emit('workspace:join', workspaceId);
      }
    },
    [socket]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        loading,
        fetchWorkspaces,
        joinWorkspaceRoom,
        setWorkspaces,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspaces() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspaces must be used within WorkspaceProvider');
  return ctx;
}
