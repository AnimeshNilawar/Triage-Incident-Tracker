import { useId } from 'react';
// The nohighlight build skips syntax highlighting for code blocks, which
// would otherwise add over a megabyte of language grammars.
import MDEditor from '@uiw/react-md-editor/nohighlight';
import { rehypePlugins, remarkPlugins } from '../utils/markdownPlugins';

// A labelled markdown editor (toolbar, write and preview) from
// @uiw/react-md-editor. Its preview is sanitized like MarkdownView, so
// what you see while writing is what others will see.
export default function MarkdownEditor({ label, value, onChange, error, height = 260 }) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className={`field markdown-field${error ? ' has-error' : ''}`} data-color-mode="light">
      <label htmlFor={id}>{label}</label>
      <MDEditor
        value={value}
        onChange={(next) => onChange(next ?? '')}
        height={height}
        preview="edit"
        previewOptions={{ remarkPlugins, rehypePlugins }}
        textareaProps={{
          id,
          'aria-invalid': Boolean(error),
          'aria-describedby': error ? errorId : undefined,
        }}
      />
      {error && (
        <span id={errorId} className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}
