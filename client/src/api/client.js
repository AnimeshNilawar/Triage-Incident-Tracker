import axios from 'axios';

const TOKEN_KEY = 'triage.token';

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// Every failed request rejects with an ApiError carrying the server's
// { message, errors } so forms and toasts can use them directly.
export class ApiError extends Error {
  constructor(status, message, errors = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

let unauthorizedHandler = null;

// AuthContext registers a callback so an expired session logs the user out.
export function onUnauthorized(handler) {
  unauthorizedHandler = handler;
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

api.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(toApiError(error))
);

export function toApiError(error) {
  if (!error.response) {
    return new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }
  const { status, data, config } = error.response;
  const hadToken = Boolean(config?.headers?.Authorization);
  if (status === 401 && hadToken && unauthorizedHandler) {
    unauthorizedHandler();
  }
  return new ApiError(status, data?.message || 'Something went wrong', data?.errors || []);
}

export default api;
