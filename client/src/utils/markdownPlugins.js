import rehypeSanitize from 'rehype-sanitize';
import remarkBreaks from 'remark-breaks';

// Shared by the editor preview and MarkdownView so both render the same:
// a single Enter is a line break (as in GitHub comments), and the HTML is
// sanitized so incident text can never run code. Kept apart from
// markdown.js so pages that only tidy text do not load these.
export const remarkPlugins = [remarkBreaks];
export const rehypePlugins = [[rehypeSanitize]];
