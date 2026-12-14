import axios from 'axios';
import { auth } from '../firebase';

// Central Axios Client
export const apiClient = axios.create({
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Automatically injects the fresh Firebase ID Token
apiClient.interceptors.request.use(
  async (config) => {
    try {
      const user = auth.currentUser;
      if (user) {
        const token = await user.getIdToken();
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (error) {
      console.error('Error fetching auth token for request:', error);
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Standardizes error handling and captures auth lapses
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      // Server returned a standard error response
      const status = error.response.status;
      if (status === 401) {
        console.warn('Unauthorized request - session may have expired.');
      }
      return Promise.reject({
        status,
        message: error.response.data?.error || 'Une erreur serveur est survenue.',
        details: error.response.data?.details || null,
        originalError: error,
      });
    } else if (error.request) {
      // Network/Timeout error (offline)
      return Promise.reject({
        status: 0,
        message: 'Impossible de contacter le serveur. Vérifiez votre connexion internet.',
        originalError: error,
      });
    }
    return Promise.reject(error);
  }
);
