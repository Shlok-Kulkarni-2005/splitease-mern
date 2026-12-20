import axios from 'axios';

// Single Axios instance. Dev: Vite proxies /api to Express on :5000.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api',
});

// Attach JWT to every request automatically.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('splitease_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Expired token -> clear session and go to login.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && window.location.pathname !== '/login') {
      localStorage.removeItem('splitease_token');
      localStorage.removeItem('splitease_user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const data = error?.response?.data;
  if (data?.errors?.length) return data.errors.map((e) => e.message).join('. ');
  return data?.message || fallback;
}
export default api;
