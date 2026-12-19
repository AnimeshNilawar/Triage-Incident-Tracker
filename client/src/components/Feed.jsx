// The list around a useFeed(): loading, error and empty states, and the
// button for older entries.
export default function Feed({ feed, empty, renderItem, className = 'feed' }) {
  const { items, error, hasMore, loadingMore, loadMore } = feed;
  return (
    <>
      {error && <div className="form-error">{error}</div>}
      {items === null && !error && <p className="muted">Loading…</p>}
      {items?.length === 0 && <p className="muted">{empty}</p>}
      {items?.length > 0 && <ol className={className}>{items.map(renderItem)}</ol>}
      {hasMore && (
        <button type="button" className="btn btn-secondary btn-small" disabled={loadingMore} onClick={loadMore}>
          {loadingMore ? 'Loading…' : 'Show older'}
        </button>
      )}
    </>
  );
}
