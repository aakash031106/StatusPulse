import axios from 'axios';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getApiErrorMessage(err, fallback = 'An unexpected error occurred') {
  if (!err) return fallback;
  const apiError = err.response?.data?.error;
  if (apiError?.details && typeof apiError.details === 'object') {
    const firstDetail = Object.values(apiError.details).find((v) => typeof v === 'string');
    if (firstDetail && apiError.message === 'Request validation failed') {
      return firstDetail;
    }
  }
  if (apiError?.message) {
    return apiError.message;
  }
  if (err.message) {
    return err.message;
  }
  return fallback;
}
