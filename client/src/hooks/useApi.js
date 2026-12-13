import { useCallback, useEffect, useRef, useState } from 'react';
import { getApiErrorMessage } from '../api/client.js';

function isAbortError(err) {
  return (
    err?.name === 'AbortError' ||
    err?.name === 'CanceledError' ||
    err?.code === 'ERR_CANCELED'
  );
}

export function useApi(
  fetcher,
  deps = [],
  { enabled = true, pollIntervalMs = null, initialData = null } = {}
) {
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState(null);
  const fetcherRef = useRef(fetcher);
  const activeControllerRef = useRef(null);
  const depsKey = JSON.stringify(deps);

  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const runFetch = useCallback(
    async ({ silent = false } = {}) => {
      if (!enabled) {
        setLoading(false);
        return null;
      }

      if (activeControllerRef.current) {
        activeControllerRef.current.abort();
      }
      const controller = new AbortController();
      activeControllerRef.current = controller;

      if (!silent) {
        setLoading(true);
      }
      setError(null);

      try {
        const result = await fetcherRef.current({ signal: controller.signal });
        if (!controller.signal.aborted) {
          setData(result);
          setLoading(false);
        }
        return result;
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) {
          return null;
        }
        setError(getApiErrorMessage(err));
        setLoading(false);
        return null;
      }
    },
    [enabled]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      runFetch({ silent: false });
    }, 0);
    return () => {
      clearTimeout(timer);
      if (activeControllerRef.current) {
        activeControllerRef.current.abort();
      }
    };
  }, [runFetch, depsKey]);

  useEffect(() => {
    if (!enabled || !pollIntervalMs || pollIntervalMs <= 0) {
      return undefined;
    }
    const timer = setInterval(() => {
      runFetch({ silent: true });
    }, pollIntervalMs);
    return () => clearInterval(timer);
  }, [enabled, pollIntervalMs, runFetch]);

  const refetch = useCallback(() => runFetch({ silent: false }), [runFetch]);

  return { data, loading, error, refetch, setData };
}
