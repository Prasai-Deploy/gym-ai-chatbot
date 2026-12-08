import axios from 'axios';
import { supabase } from '../lib/supabase';
import { consumerErrorMessage } from '../utils/consumerErrors';
import { needsGymSelector, verifiedGymFor } from '../lib/gymWorkspace';
import { loginPathForAuthReturn } from '../lib/authReturn';

export const httpClient = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Automatically inject Supabase JWT
httpClient.interceptors.request.use(async (config) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.access_token) {
    config.headers.Authorization = `Bearer ${session.access_token}`;
    if (needsGymSelector(config.url)) {
      const gym = verifiedGymFor(session.user.id);
      const selector = config.headers.get('X-Organization-ID');
      if (!gym || (selector !== undefined && selector !== null && selector !== gym)) {
        throw new Error('Open a verified gym workspace before using this action.');
      }
      config.headers.set('X-Organization-ID', gym);
    }
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// Response Interceptor: Global error handling
httpClient.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    if (error.response?.status === 401) {
      const { pathname, search } = window.location;
      const loginPath = loginPathForAuthReturn(pathname, search);
      await supabase.auth.signOut();
      window.location.replace(loginPath);
    }
    
    // Format error message to be more friendly
    const message = error.response?.data?.message || error.response?.data?.error?.message || error.message || 'An unexpected error occurred';
    const code = error.response?.data?.error?.code || error.response?.data?.code;
    const customError = new Error(consumerErrorMessage({ message, status: error.response?.status, code }, message)) as any;
    customError.status = error.response?.status;
    customError.code = code;
    customError.data = error.response?.data;
    customError.response = error.response;
    return Promise.reject(customError);
  }
);
