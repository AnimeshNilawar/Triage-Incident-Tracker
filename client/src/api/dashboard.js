import api from './client';

// `team` is a team id, 'managed' for every team the user manages, or
// undefined for the default view.
export async function getDashboard(team) {
  const { data } = await api.get('/dashboard', { params: team ? { team } : {} });
  return data.data;
}
