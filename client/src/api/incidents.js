import api from './client';

// Drops empty filter values so the URL only carries what is set.
const clean = (params) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));

export async function listIncidents(params = {}) {
  const { data } = await api.get('/incidents', { params: clean(params) });
  return data.data;
}

export async function getIncident(id) {
  const { data } = await api.get(`/incidents/${id}`);
  return data.data;
}

export async function createIncident(incident) {
  const { data } = await api.post('/incidents', incident);
  return data.data;
}

export async function updateIncident(id, changes) {
  const { data } = await api.patch(`/incidents/${id}`, changes);
  return data.data;
}

export async function deleteIncident(id) {
  await api.delete(`/incidents/${id}`);
}
