// One page of an append-only feed, newest first. `before` is the id of the
// last item already shown, so new entries arriving meanwhile never shift a
// page or repeat an item. nextCursor is null on the last page.
async function paginateFeed(Model, filter, { before, limit, populate }) {
  const query = before ? { ...filter, _id: { $lt: before } } : filter;
  const found = await Model.find(query)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .populate(populate);
  const items = found.slice(0, limit);
  return { items, nextCursor: found.length > limit ? items.at(-1)._id : null };
}

module.exports = paginateFeed;
