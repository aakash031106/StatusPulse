import { apiClient } from './client.js';

export const authApi = {
  register: (data, config) => apiClient.post('/auth/register', data, config).then((r) => r.data),
  login: (data, config) => apiClient.post('/auth/login', data, config).then((r) => r.data),
  logout: (config) => apiClient.post('/auth/logout', undefined, config).then((r) => r.data),
  me: (config) => apiClient.get('/auth/me', config).then((r) => r.data),
  updateProfile: (data, config) =>
    apiClient.patch('/auth/profile', data, config).then((r) => r.data),
};

export const workspaceApi = {
  get: (config) => apiClient.get('/workspace', config).then((r) => r.data),
  update: (data, config) => apiClient.patch('/workspace', data, config).then((r) => r.data),
  listMembers: (config) => apiClient.get('/workspace/members', config).then((r) => r.data),
  addMember: (data, config) =>
    apiClient.post('/workspace/members', data, config).then((r) => r.data),
  updateMemberRole: (userId, role, config) =>
    apiClient.patch(`/workspace/members/${userId}`, { role }, config).then((r) => r.data),
  removeMember: (userId, config) =>
    apiClient.delete(`/workspace/members/${userId}`, config).then((r) => r.data),
};

export const monitorsApi = {
  list: (params, config) => apiClient.get('/monitors', { params, ...config }).then((r) => r.data),
  get: (id, config) => apiClient.get(`/monitors/${id}`, config).then((r) => r.data),
  create: (data, config) => apiClient.post('/monitors', data, config).then((r) => r.data),
  update: (id, data, config) =>
    apiClient.patch(`/monitors/${id}`, data, config).then((r) => r.data),
  remove: (id, config) => apiClient.delete(`/monitors/${id}`, config).then((r) => r.data),
  pause: (id, config) => apiClient.post(`/monitors/${id}/pause`, undefined, config).then((r) => r.data),
  resume: (id, config) =>
    apiClient.post(`/monitors/${id}/resume`, undefined, config).then((r) => r.data),
  checkNow: (id, config) =>
    apiClient.post(`/monitors/${id}/check-now`, undefined, config).then((r) => r.data),
  checks: (id, params, config) =>
    apiClient.get(`/monitors/${id}/checks`, { params, ...config }).then((r) => r.data),
  stats: (id, params, config) =>
    apiClient.get(`/monitors/${id}/stats`, { params, ...config }).then((r) => r.data),
};

export const incidentsApi = {
  list: (params, config) => apiClient.get('/incidents', { params, ...config }).then((r) => r.data),
  get: (id, config) => apiClient.get(`/incidents/${id}`, config).then((r) => r.data),
  acknowledge: (id, message, config) =>
    apiClient.post(`/incidents/${id}/acknowledge`, message ? { message } : {}, config).then((r) => r.data),
  addNote: (id, message, config) =>
    apiClient.post(`/incidents/${id}/notes`, { message }, config).then((r) => r.data),
  resolve: (id, message, config) =>
    apiClient.post(`/incidents/${id}/resolve`, message ? { message } : {}, config).then((r) => r.data),
};

export const overviewApi = {
  get: (config) => apiClient.get('/overview', config).then((r) => r.data),
  stats: (params, config) =>
    apiClient.get('/overview/stats', { params, ...config }).then((r) => r.data),
};

export const channelsApi = {
  list: (config) => apiClient.get('/channels', config).then((r) => r.data),
  create: (data, config) => apiClient.post('/channels', data, config).then((r) => r.data),
  update: (id, data, config) =>
    apiClient.patch(`/channels/${id}`, data, config).then((r) => r.data),
  remove: (id, config) => apiClient.delete(`/channels/${id}`, config).then((r) => r.data),
};

export const publicApi = {
  status: (slug, config) => apiClient.get(`/public/status/${slug}`, config).then((r) => r.data),
};
