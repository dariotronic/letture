import { useEffect, useState } from 'react';

export function useDebounced<T>(value: T, ms = 450): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

type State<T> = { query: string; results: T[] | null; error: boolean };

/**
 * Ricerca con debounce: lo stato cambia solo quando arrivano i risultati,
 * "loading" e "results" sono derivati dalla query corrente.
 */
export function useSearch<T>(text: string, fn: (q: string) => Promise<T[]>, minLength = 2) {
  const q = useDebounced(text.trim());
  const [state, setState] = useState<State<T>>({ query: '', results: null, error: false });
  const active = q.length >= minLength;

  useEffect(() => {
    if (!active) return;
    let alive = true;
    fn(q)
      .then((results) => alive && setState({ query: q, results, error: false }))
      .catch(() => alive && setState({ query: q, results: [], error: true }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, active]);

  const fresh = active && state.query === q;
  return {
    query: q,
    results: fresh ? state.results : null,
    error: fresh && state.error,
    loading: active && !fresh,
  };
}
