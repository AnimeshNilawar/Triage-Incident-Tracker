import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';

const TEAM_KEY = 'triage.team';

const TeamContext = createContext(null);

// The team the user is currently working in, and their role on it. Falls
// back to their first team when the stored one is no longer theirs.
export function TeamProvider({ children }) {
  const { memberships } = useAuth();
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(TEAM_KEY));

  const selectTeam = useCallback((teamId) => {
    localStorage.setItem(TEAM_KEY, teamId);
    setSelectedId(teamId);
  }, []);

  const roleFor = useCallback(
    (teamId) => memberships.find((m) => m.team._id === String(teamId))?.role ?? null,
    [memberships]
  );

  const value = useMemo(() => {
    const current = memberships.find((m) => m.team._id === selectedId) || memberships[0] || null;
    return {
      memberships,
      // As stored: a team id, or a dashboard view such as 'managed'.
      selectedId,
      currentTeam: current?.team ?? null,
      currentRole: current?.role ?? null,
      selectTeam,
      roleFor,
    };
  }, [memberships, selectedId, selectTeam, roleFor]);

  return <TeamContext.Provider value={value}>{children}</TeamContext.Provider>;
}

export function useTeam() {
  const context = useContext(TeamContext);
  if (!context) {
    throw new Error('useTeam must be used inside a TeamProvider');
  }
  return context;
}
