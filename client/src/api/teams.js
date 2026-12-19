import api from './client';

export async function listTeams() {
  const { data } = await api.get('/teams');
  return data.data;
}

export async function getTeam(teamId) {
  const { data } = await api.get(`/teams/${teamId}`);
  return data.data;
}

export async function createTeam(team) {
  const { data } = await api.post('/teams', team);
  return data.data;
}

export async function addMember(teamId, member) {
  const { data } = await api.post(`/teams/${teamId}/members`, member);
  return data.data;
}

export async function changeMemberRole(teamId, userId, role) {
  const { data } = await api.patch(`/teams/${teamId}/members/${userId}`, { role });
  return data.data;
}

export async function removeMember(teamId, userId) {
  await api.delete(`/teams/${teamId}/members/${userId}`);
}
