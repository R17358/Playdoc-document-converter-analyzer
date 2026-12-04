import axios from 'axios';

// One centralised client. Cookies carry the anonymous guest session.
export const api = axios.create({ baseURL: '/api', withCredentials: true, timeout: 60_000 });

/** Turns any axios/network error into a short, human message. */
export function errorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (err?.code === 'ERR_CANCELED') return 'Cancelled';
  const server = err?.response?.data?.error;
  if (server?.message) return server.message;
  if (err?.response?.status === 413) return 'That file is too large.';
  if (err?.response?.status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (err?.code === 'ECONNABORTED') return 'The request took too long. Please try again.';
  if (err?.message === 'Network Error') return 'Cannot reach the server. Check your connection.';
  return fallback;
}

export const fetchTools = async () => (await api.get('/tools')).data.data.tools;
export const fetchCategories = async () => (await api.get('/tools/categories')).data.data.categories;
