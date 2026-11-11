import axios from 'axios';

/**
 * STRIVA V2 — Global HTTP Interceptor
 *
 * In STRIVA V2's global self-service model, errors (including 403 SubscriptionRequiredError
 * and 401 AuthError) propagate cleanly to frontend callers and React Query hooks.
 * Obsolete redirects to legacy gym-approval gates (/membership-required) are removed
 * to ensure users are guided through self-service trial and billing flows.
 */

// ─── 1. Axios Response Interceptor ──────────────────────────────────────────
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    // Propagate all API errors to application callers and React Query boundaries
    return Promise.reject(error);
  }
);

// ─── 2. Global Fetch Interceptor ─────────────────────────────────────────────
// Preserved for standard fetch callers; passes responses through without disruptive page hijacking
const originalFetch = window.fetch;
window.fetch = async function (...args) {
  return originalFetch(...args);
};
