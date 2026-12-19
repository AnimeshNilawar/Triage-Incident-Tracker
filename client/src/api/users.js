import api from './client';

export async function listUsers(params = {}) {
  const { data } = await api.get('/users', { params });
  return data.data;
}

export async function changeGlobalRole(userId, globalRole) {
  const { data } = await api.patch(`/users/${userId}/role`, { globalRole });
  return data.data;
}

export async function changeUserStatus(userId, isActive) {
  const { data } = await api.patch(`/users/${userId}/status`, { isActive });
  return data.data;
}
