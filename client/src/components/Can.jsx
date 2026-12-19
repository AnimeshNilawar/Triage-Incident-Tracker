import { useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTeam } from '../context/TeamContext';
import { can } from '../utils/permissions';

// Returns can(action, { teamId?, role? }) for the signed-in user. The role is
// taken from `role` if given, else the user's role on `teamId`, else their
// role on the current team.
export function useCan() {
  const { user } = useAuth();
  const { currentRole, roleFor } = useTeam();

  return useCallback(
    (action, { role, teamId, ...rest } = {}) => {
      const effectiveRole = role !== undefined ? role : teamId ? roleFor(teamId) : currentRole;
      return can(action, { user, role: effectiveRole, ...rest });
    },
    [user, currentRole, roleFor]
  );
}

// Renders its children only when the user may perform `action`.
export default function Can({ action, role, teamId, children, fallback = null }) {
  const check = useCan();
  return check(action, { role, teamId }) ? children : fallback;
}
