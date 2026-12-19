import { lazy, Suspense } from 'react';

// The markdown editor and renderer are loaded on demand, so pages without
// incident text do not download them.
const Editor = lazy(() => import('./MarkdownEditor'));
const View = lazy(() => import('./MarkdownView'));

export function MarkdownEditor(props) {
  return (
    <Suspense fallback={<p className="muted">Loading editor…</p>}>
      <Editor {...props} />
    </Suspense>
  );
}

export function MarkdownView(props) {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <View {...props} />
    </Suspense>
  );
}
