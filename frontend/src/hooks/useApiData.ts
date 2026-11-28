import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../services/api';

interface State<T> {
  url: string | null;
  version: number;
  data: T | null;
  error: unknown;
}

/**
 * Loads JSON from the API whenever `url` changes (pass null to wait, e.g. until an organization is selected).
 * `loading` is true until the response for the current url arrives; `reload()` refetches in the background.
 */
export function useApiData<T>(url: string | null) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<State<T>>({ url: null, version: -1, data: null, error: null });

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    apiClient
      .get<T>(url)
      .then((res) => { if (!cancelled) setState({ url, version, data: res.data, error: null }); })
      .catch((error) => {
        console.error('Failed to load %s', url, error);
        if (!cancelled) setState({ url, version, data: null, error });
      });
    return () => { cancelled = true; };
  }, [url, version]);

  const isCurrent = state.url === url;
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const setData = useCallback(
    (update: (prev: T | null) => T | null) => setState((s) => ({ ...s, data: update(s.data) })),
    [],
  );

  return {
    data: isCurrent ? state.data : null,
    error: isCurrent ? state.error : null,
    loading: !!url && !isCurrent,
    reload,
    setData,
  };
}
