import { useCallback, useEffect, useRef, useState } from 'react';

// Loads a newest-first feed page by page. `fetchPage(before)` resolves to
// { items, nextCursor }; memoize it, because a new function starts over.
export default function useFeed(fetchPage) {
  const [items, setItems] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  // Responses for an earlier feed are ignored.
  const currentFetch = useRef(fetchPage);

  useEffect(() => {
    currentFetch.current = fetchPage;
    let cancelled = false;
    setError('');
    fetchPage()
      .then((page) => {
        if (cancelled) return;
        setItems(page.items);
        setCursor(page.nextCursor);
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [fetchPage]);

  const loadMore = async () => {
    setLoadingMore(true);
    setError('');
    try {
      const page = await fetchPage(cursor);
      if (currentFetch.current !== fetchPage) return;
      setItems((current) => [...current, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMore(false);
    }
  };

  const prepend = useCallback((item) => setItems((current) => [item, ...(current ?? [])]), []);

  return { items, error, hasMore: Boolean(cursor), loadingMore, loadMore, prepend };
}
