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

// `action` is a workflow endpoint such as 'investigate' or 'approve-resolution'.
export async function transitionIncident(id, action, body = {}) {
  const { data } = await api.post(`/incidents/${id}/${action}`, body);
  return data.data;
}

export async function escalateIncident(id, { managerEmail, reason }) {
  const { data } = await api.post(`/incidents/${id}/escalate`, { managerEmail, reason });
  return data.data;
}

// Comments and activity come newest first as { items, nextCursor }; pass the
// cursor back as `before` for the next page.
export async function listComments(id, params = {}) {
  const { data } = await api.get(`/incidents/${id}/comments`, { params: clean(params) });
  return data.data;
}

export async function addComment(id, body) {
  const { data } = await api.post(`/incidents/${id}/comments`, { body });
  return data.data;
}

export async function listActivity(id, params = {}) {
  const { data } = await api.get(`/incidents/${id}/activity`, { params: clean(params) });
  return data.data;
}

// Versions come newest first as { items, nextCursor }, like the feeds above.
export async function listHistory(id, params = {}) {
  const { data } = await api.get(`/incidents/${id}/history`, { params: clean(params) });
  return data.data;
}

export async function getVersion(id, version) {
  const { data } = await api.get(`/incidents/${id}/history/${version}`);
  return data.data;
}

export async function diffVersions(id, { from, to }) {
  const { data } = await api.get(`/incidents/${id}/diff`, { params: { from, to } });
  return data.data;
}

export async function revertIncident(id, version, message = '') {
  const { data } = await api.post(`/incidents/${id}/revert/${version}`, { message });
  return data.data;
}

export async function deleteIncident(id) {
  await api.delete(`/incidents/${id}`);
}
