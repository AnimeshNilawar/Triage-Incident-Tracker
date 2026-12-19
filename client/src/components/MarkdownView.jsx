import MDEditor from '@uiw/react-md-editor/nohighlight';
import { tidyMarkdown } from '../utils/markdown';
import { rehypePlugins, remarkPlugins } from '../utils/markdownPlugins';

// Renders stored markdown. rehype-sanitize strips scripts, event handlers
// and other unsafe HTML, so an incident's text can never run code in
// another user's browser.
export default function MarkdownView({ source, empty = 'Nothing written yet.' }) {
  if (!source?.trim()) {
    return <p className="muted">{empty}</p>;
  }
  return (
    <div className="markdown-view" data-color-mode="light">
      <MDEditor.Markdown
        source={tidyMarkdown(source)}
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
      />
    </div>
  );
}
