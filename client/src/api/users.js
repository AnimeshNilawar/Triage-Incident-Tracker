import api from './client';

export async function listUsers(params = {}) {
  const { data } = await api.get('/users', { params });
  return data.data;
}
