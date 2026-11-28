import { useLocation } from 'react-router-dom';

/**
 * Where to send the user after they sign in: the protected page they were
 * trying to open (passed as router state by ProtectedRoute), or the dashboard.
 * Only in-app paths are accepted, so this can't be turned into an open redirect.
 */
export const useRedirectAfterAuth = (): string => {
  const location = useLocation();
  const from = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
  const path = from?.pathname;
  if (path && path.startsWith('/dashboard') && !path.startsWith('//')) {
    return path + (from?.search || '');
  }
  return '/dashboard';
};
