/**
 * CSRF Token Management
 *
 * Provides secure CSRF protection including:
 * - Token retrieval and storage
 * - Automatic token inclusion in API calls
 * - Token refresh and validation
 * - Secure cookie handling
 */

import { CSRFToken } from './types';
import { SECURITY_CONFIG } from './config';

class CSRFManager {
  private currentToken: CSRFToken | null = null;
  private refreshPromise: Promise<CSRFToken> | null = null;

  /**
   * Gets the current CSRF token, refreshing if necessary
   */
  async getToken(): Promise<CSRFToken> {
    // If we have a valid token, return it
    if (this.currentToken && this.isTokenValid(this.currentToken)) {
      return this.currentToken;
    }

    // If we're already refreshing, wait for that promise
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    // Start a new refresh
    this.refreshPromise = this.refreshToken();

    try {
      this.currentToken = await this.refreshPromise;
      return this.currentToken;
    } finally {
      this.refreshPromise = null;
    }
  }

  /**
   * Forces a token refresh
   */
  async refreshToken(): Promise<CSRFToken> {
    try {
      const response = await fetch('/api/csrf/token', {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Accept': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`CSRF token fetch failed: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();

      if (!data.token) {
        throw new Error('CSRF token not found in response');
      }

      const token: CSRFToken = {
        token: data.token,
        expiry: new Date(data.expiry || Date.now() + 30 * 60 * 1000), // Default 30 minutes
        headerName: data.headerName || SECURITY_CONFIG.csrf.headerName,
      };

      this.currentToken = token;
      return token;
    } catch (error) {
      this.currentToken = null;
      throw new Error(`Failed to refresh CSRF token: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Clears the current token (e.g., on logout)
   */
  clearToken(): void {
    this.currentToken = null;
    this.refreshPromise = null;
  }

  /**
   * Gets token from cookie as fallback
   */
  getTokenFromCookie(): string | null {
    if (typeof document === 'undefined') {
      return null;
    }

    const cookies = document.cookie.split(';');
    const csrfCookie = cookies.find(cookie =>
      cookie.trim().startsWith(`${SECURITY_CONFIG.csrf.cookieName}=`)
    );

    if (csrfCookie) {
      return csrfCookie.split('=')[1]?.trim() || null;
    }

    return null;
  }

  /**
   * Validates if a token is still valid
   */
  private isTokenValid(token: CSRFToken): boolean {
    return token.expiry > new Date() && token.token.length > 0;
  }
}

// Singleton instance
const csrfManager = new CSRFManager();

/**
 * Public API for CSRF token management
 */
export const csrf = {
  /**
   * Get the current CSRF token
   */
  getToken: () => csrfManager.getToken(),

  /**
   * Force refresh the CSRF token
   */
  refreshToken: () => csrfManager.refreshToken(),

  /**
   * Clear the current token
   */
  clearToken: () => csrfManager.clearToken(),

  /**
   * Get token from cookie (fallback)
   */
  getTokenFromCookie: () => csrfManager.getTokenFromCookie(),
};

/**
 * Secure fetch wrapper with automatic CSRF token inclusion
 */
export async function securityAwareFetch(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  const enhancedOptions = { ...options };

  // Only include CSRF token for state-changing operations
  const needsCSRF = !enhancedOptions.method ||
    ['POST', 'PUT', 'DELETE', 'PATCH'].includes(enhancedOptions.method.toUpperCase());

  if (needsCSRF) {
    try {
      const csrfToken = await csrf.getToken();

      enhancedOptions.headers = {
        ...enhancedOptions.headers,
        [csrfToken.headerName]: csrfToken.token,
      };
    } catch (error) {
      console.warn('Failed to get CSRF token:', error);
      // Continue with request - server will reject if CSRF is required
    }
  }

  // Ensure credentials are included for CSRF cookies
  enhancedOptions.credentials = enhancedOptions.credentials || 'include';

  // Add security headers
  enhancedOptions.headers = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...enhancedOptions.headers,
  };

  try {
    const response = await fetch(url, enhancedOptions);

    // Handle CSRF token expiry
    if (response.status === 403 && needsCSRF) {
      const errorText = await response.text();
      if (errorText.includes('CSRF') || errorText.includes('token')) {
        // Token might be expired, try to refresh and retry once
        try {
          await csrf.refreshToken();
          const newToken = await csrf.getToken();

          enhancedOptions.headers = {
            ...enhancedOptions.headers,
            [newToken.headerName]: newToken.token,
          };

          return fetch(url, enhancedOptions);
        } catch (refreshError) {
          console.error('Failed to refresh CSRF token for retry:', refreshError);
          return response; // Return original response
        }
      }
    }

    return response;
  } catch (error) {
    throw new Error(`Secure fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * React hook for CSRF token management
 */
export function useCSRF() {
  const [token, setToken] = React.useState<CSRFToken | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const fetchToken = React.useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = await csrf.getToken();
      setToken(csrfToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get CSRF token');
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshToken = React.useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = await csrf.refreshToken();
      setToken(csrfToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh CSRF token');
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const clearToken = React.useCallback(() => {
    csrf.clearToken();
    setToken(null);
    setError(null);
  }, []);

  // Auto-fetch token on mount
  React.useEffect(() => {
    fetchToken();
  }, [fetchToken]);

  // Auto-refresh token before expiry
  React.useEffect(() => {
    if (!token) return;

    const timeUntilExpiry = token.expiry.getTime() - Date.now();
    const refreshTime = Math.max(0, timeUntilExpiry - 5 * 60 * 1000); // Refresh 5 minutes before expiry

    const timeoutId = setTimeout(() => {
      refreshToken();
    }, refreshTime);

    return () => clearTimeout(timeoutId);
  }, [token, refreshToken]);

  return {
    token,
    loading,
    error,
    fetchToken,
    refreshToken,
    clearToken,
  };
}

/**
 * HOC for components that need CSRF protection
 */
export function withCSRFProtection<P extends object>(
  Component: React.ComponentType<P>
): React.ComponentType<P> {
  return function CSRFProtectedComponent(props: P) {
    const { token, loading, error } = useCSRF();

    if (loading) {
      return <div>Loading security token...</div>;
    }

    if (error) {
      return <div>Security initialization failed: {error}</div>;
    }

    if (!token) {
      return <div>Security token not available</div>;
    }

    return <Component {...props} />;
  };
}

/**
 * Custom form action that includes CSRF protection
 */
export function createSecureFormAction(
  action: string,
  method: 'POST' | 'PUT' | 'DELETE' | 'PATCH' = 'POST'
) {
  return async (formData: FormData) => {
    try {
      const csrfToken = await csrf.getToken();

      const response = await fetch(action, {
        method,
        body: formData,
        credentials: 'include',
        headers: {
          [csrfToken.headerName]: csrfToken.token,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });

      if (!response.ok) {
        throw new Error(`Form submission failed: ${response.status} ${response.statusText}`);
      }

      return response;
    } catch (error) {
      throw new Error(`Secure form submission failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };
}

// React import (will be available in the React environment)
declare const React: typeof import('react');