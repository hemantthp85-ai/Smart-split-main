

import axios from 'axios';

export const API_BASE = 'https://splitsmart-backend-4sel.onrender.com';

const TOKEN_KEY = 'splitsmart_token';
const USER_KEY  = 'splitsmart_user';

export function getToken()         { return localStorage.getItem(TOKEN_KEY); }
export function setToken(t)        { localStorage.setItem(TOKEN_KEY, t); }
export function clearToken()       { localStorage.removeItem(TOKEN_KEY); }

export function getStoredUser()    { const r = localStorage.getItem(USER_KEY); return r ? JSON.parse(r) : null; }
export function setStoredUser(u)   { localStorage.setItem(USER_KEY, JSON.stringify(u)); }
export function clearStoredUser()  { localStorage.removeItem(USER_KEY); }

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
    'Bypass-Tunnel-Reminder': 'true'
  },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      clearToken();
      clearStoredUser();
      window.location.hash = '#/';
    }
    const detail = error.response?.data?.detail;
    const message =
      typeof detail === 'string'   ? detail :
      Array.isArray(detail)        ? detail.map((d) => d.msg).join(', ') :
      error.message                || 'Something went wrong';
    return Promise.reject(new Error(message));
  }
);

export default api;

export const authAPI = {
  register: (name, phone, upi_id) => api.post('/auth/register', { name, phone, upi_id }),
  login:    (name, phone)         => api.post('/auth/login',    { name, phone }),
  me:       ()                    => api.get('/auth/me'),
  updateUpi:(upi_id)              => api.patch('/auth/update-upi', { upi_id }),
  saveFcmToken: (fcm_token)       => api.post('/auth/fcm-token', { fcm_token }),
};

export const groupsAPI = {
  list:       ()            => api.get('/groups/'),
  create:     (body)        => api.post('/groups/create', body),
  join:       (invite_code) => api.post('/groups/join', { invite_code }),
  get:        (id)          => api.get(`/groups/${id}`),
  balances:   (id)          => api.get(`/groups/${id}/balances`),
  activity:   (id)          => api.get(`/groups/${id}/activity`),
  delete:     (id)          => api.delete(`/groups/${id}`),
  summary:    (id)          => api.get(`/groups/${id}/summary`),
};

export const expensesAPI = {
  list:   (groupId, params) => api.get(`/expenses/${groupId}`, { params }),
  create: (body)            => api.post('/expenses/', body),
  delete: (id)              => api.delete(`/expenses/${id}`),
  search: (params)          => api.get('/expenses/search', { params }),
  react:  (id, emoji)       => api.post(`/expenses/${id}/react`, { emoji }),
};

export const settlementsAPI = {
  create:  (body) => api.post('/settlements/', body),
  confirm: (id)   => api.patch(`/settlements/${id}/confirm`),
  list:    (gid)  => api.get(`/settlements/${gid}`),
};

export const recurringAPI = {
  list:    (gid) => api.get(`/recurring/${gid}`),
  create:  (body) => api.post('/recurring/', body),
  update:  (id, body) => api.patch(`/recurring/${id}`, body),
  trigger: (id)  => api.post(`/recurring/${id}/trigger`),
  delete:  (id)  => api.delete(`/recurring/${id}`),
};

export const aiAPI = {
  parse: (body) => api.post('/ai/parse-expense', body),
};

export const notificationsAPI = {
  list:       ()   => api.get('/notifications/'),
  markRead:   (id) => api.post(`/notifications/${id}/read`),
  markAllRead:()   => api.post('/notifications/read-all'),
};
