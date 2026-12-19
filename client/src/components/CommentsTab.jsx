import { useCallback, useState } from 'react';
import { addComment, listComments } from '../api/incidents';
import useFeed from '../hooks/useFeed';
import Avatar from './Avatar';
import Feed from './Feed';
import TextAreaField from './TextAreaField';
import TimeAgo from './TimeAgo';

const MAX_LENGTH = 2000;

export default function CommentsTab({ incidentId, canComment }) {
  const feed = useFeed(useCallback((before) => listComments(incidentId, { before }), [incidentId]));
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const text = body.trim();
    if (!text || text.length > MAX_LENGTH) {
      setError(text ? `Comment must be at most ${MAX_LENGTH} characters` : 'Write a comment first');
      return;
    }
    setSaving(true);
    try {
      feed.prepend(await addComment(incidentId, text));
      setBody('');
    } catch (err) {
      setError(err.errors?.[0]?.message ?? err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {canComment && (
        <form className="comment-form" onSubmit={handleSubmit} noValidate>
          <TextAreaField
            label="Add a comment"
            value={body}
            error={error}
            onChange={(event) => {
              setBody(event.target.value);
              setError('');
            }}
          />
          {/* Disabled until the list has loaded, so the two never overwrite each other. */}
          <button type="submit" className="btn btn-small" disabled={saving || feed.items === null}>
            {saving ? 'Posting…' : 'Post comment'}
          </button>
        </form>
      )}
      <Feed
        feed={feed}
        empty="No comments yet."
        renderItem={(comment) => (
          <li key={comment._id} className="comment">
            <Avatar name={comment.author?.name} />
            <div>
              <strong>{comment.author?.name ?? 'A deleted user'}</strong>{' '}
              <span className="muted">
                <TimeAgo date={comment.createdAt} />
              </span>
              <p className="plain-text">{comment.body}</p>
            </div>
          </li>
        )}
      />
    </>
  );
}
