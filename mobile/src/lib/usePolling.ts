import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

/** Consulta periódica mientras la pantalla está visible (igual que el panel web). */
export function usePolling<T>(fetcher: () => Promise<T>, intervalMs = 5000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const load = useCallback(async () => {
    try {
      setData(await fetcherRef.current());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => void load(), intervalMs);
      return () => clearInterval(t);
    }, [load, intervalMs]),
  );

  return { data, error, refreshing, refresh };
}
