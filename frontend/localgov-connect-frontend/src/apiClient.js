// src/apiClient.js
// Replaces supabaseClient.js - REST API client for LocalGov Connect backend (PostgreSQL + Prisma)

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

// Get token from localStorage
const getToken = () => localStorage.getItem('token');

// Set token in localStorage
const setToken = (token) => {
  if (token) {
    localStorage.setItem('token', token);
  } else {
    localStorage.removeItem('token');
  }
};

// Helper: make authenticated API requests
async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const token = getToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const config = {
    ...options,
    headers,
  };

  // If body is FormData, don't set Content-Type (let browser set boundary)
  if (config.body instanceof FormData) {
    delete config.headers['Content-Type'];
  }

  const response = await fetch(url, config);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const error = new Error(errorData.error || `Request failed: ${response.status}`);
    error.status = response.status;
    error.data = errorData;
    throw error;
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return null;
  }

  return response.json();
}

// =============================================================================
// Auth API
// =============================================================================

export const authAPI = {
  signup: (fullName, email, password) =>
    request('/auth/signup', { method: 'POST', body: JSON.stringify({ fullName, email, password }) }),

  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),

  me: () => request('/auth/me'),

  updateProfile: (data) =>
    request('/auth/profile', { method: 'PATCH', body: JSON.stringify(data) }),

  uploadAvatar: (file) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return request('/auth/avatar', { method: 'POST', body: formData });
  },

  changePassword: (currentPassword, newPassword) =>
    request('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  logout: () => {
    setToken(null);
  },

  getToken: getToken,
  setToken,
};

// =============================================================================
// Department API
// =============================================================================

export const departmentAPI = {
  list: () => request('/departments'),
  get: (id) => request(`/departments/${id}`),
};

// =============================================================================
// Issue API
// =============================================================================

export const issueAPI = {
  list: (params = {}) => {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set('page', params.page);
    if (params.limit) searchParams.set('limit', params.limit);
    if (params.status) searchParams.set('status', params.status);
    if (params.category) searchParams.set('category', params.category);
    if (params.severity) searchParams.set('severity', params.severity);
    if (params.departmentId) searchParams.set('departmentId', params.departmentId);
    if (params.userId) searchParams.set('userId', params.userId);
    if (params.sortBy) searchParams.set('sortBy', params.sortBy);
    if (params.sortOrder) searchParams.set('sortOrder', params.sortOrder);
    return request(`/issues?${searchParams.toString()}`);
  },

  get: (id) => request(`/issues/${id}`),

  create: (formData) =>
    request('/issues', { method: 'POST', body: formData }),

  updateStatus: (id, status) =>
    request(`/issues/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  delete: (id) => request(`/issues/${id}`, { method: 'DELETE' }),
};

// =============================================================================
// Issue Like API
// =============================================================================

export const likeAPI = {
  toggle: (issueId) =>
    request(`/issues/${issueId}/like`, { method: 'POST' }),

  getStatus: (issueId) =>
    request(`/issues/${issueId}/likes`),
};

// =============================================================================
// Comment API
// =============================================================================

export const commentAPI = {
  list: (issueId) => request(`/issues/${issueId}/comments`),
  create: (issueId, content) =>
    request(`/issues/${issueId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
};

// =============================================================================
// Notification API
// =============================================================================

export const notificationAPI = {
  list: () => request('/notifications'),
  markRead: (id) =>
    request(`/notifications/${id}/read`, { method: 'PATCH' }),
};

// =============================================================================
// Analytics API
// =============================================================================

export const analyticsAPI = {
  get: (params = {}) => {
    const searchParams = new URLSearchParams();
    if (params.startDate) searchParams.set('startDate', params.startDate);
    if (params.endDate) searchParams.set('endDate', params.endDate);
    return request(`/analytics?${searchParams.toString()}`);
  },
};

// =============================================================================
// ML Classification API (proxy to FastAPI)
// =============================================================================

export const mlAPI = {
  predictIssue: (text, imageUrl) =>
    request('/ml/predict-issue', {
      method: 'POST',
      body: JSON.stringify({ text, image_url: imageUrl }),
    }),
};

export { API_BASE };