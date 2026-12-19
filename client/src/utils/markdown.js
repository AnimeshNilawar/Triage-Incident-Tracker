// Code is swapped for placeholders while bold markers are fixed, then put
// back untouched. The markers are private-use characters nobody types.

function maskCode(source) {
  const saved = [];
  const mask = (code) => `\uE000${saved.push(code) - 1}\uE001`;

  // Fenced blocks first, line by line. An unclosed fence runs to the end.
  const out = [];
  let block = null;
  let fence = '';
  for (const line of source.split('\n')) {
    const marker = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (block) {
      block.push(line);
      const closes =
        marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim();
      if (closes) {
        out.push(mask(block.join('\n')));
        block = null;
      }
    } else if (marker && !marker[2].includes('`')) {
      block = [line];
      fence = marker[1];
    } else {
      out.push(line);
    }
  }
  if (block) out.push(mask(block.join('\n')));

  // Then inline code, which may wrap onto the next line but not past a blank one.
  const text = out
    .join('\n')
    .replace(/(?<!`)(`+)(?!`)(?:(?!\n\s*\n)[\s\S])*?[^`]\1(?!`)/g, (code) => mask(code));
  return { text, saved };
}

// An inline span can contain a masked block's placeholder, so unmask until done.
function unmaskCode(text, saved) {
  let out = text;
  for (let i = saved.length - 1; i >= 0; i -= 1) {
    out = out.replace(`\uE000${i}\uE001`, () => saved[i]);
  }
  return out;
}

const isWordChar = (char) => /[\p{L}\p{N}]/u.test(char ?? '');
const isDigit = (char) => /\p{N}/u.test(char ?? '');

// Moves spaces just inside a pair of ** markers to the outside. Only pairs
// with a space on exactly one side are touched: "**bold **" is a slip, while
// "2 ** 3 ** 4" has spaces on both sides and is meant literally. Double-clicking
// a word selects the space after it too, so "**bold **next" is common; only a
// digit there ("x **2 + y **2") means an operator.
function tidyBoldInLine(line) {
  const parts = line.split('**');
  let out = parts[0];
  let i = 1;
  while (i < parts.length) {
    const inner = parts[i];
    const hasPartner = i + 1 < parts.length;
    const core = inner.trim();
    const before = parts[i - 1].at(-1);
    const after = parts[i + 1]?.[0];
    const spaceAtStart = /^\s/.test(inner);
    const spaceAtEnd = /\s$/.test(inner);

    if (hasPartner && core && !spaceAtStart && !spaceAtEnd) {
      out += `**${inner}**${parts[i + 1]}`;
      i += 2;
    } else if (hasPartner && core && !spaceAtStart && !isWordChar(before) && !isDigit(after)) {
      out += `**${core}**${inner.slice(inner.trimEnd().length)}${parts[i + 1]}`;
      i += 2;
    } else if (hasPartner && core && !spaceAtEnd && !isWordChar(before) && !isWordChar(after)) {
      out += `${inner.slice(0, inner.length - inner.trimStart().length)}**${core}**${parts[i + 1]}`;
      i += 2;
    } else {
      out += `**${inner}`; // not a bold pair: keep this marker as typed
      i += 1;
    }
  }
  return out;
}

// Bold wrapped around a whole selected line, line break included, leaves a
// marker stranded on the next or previous line:
//   "**Title\n**"  ->  "**Title**\n"
//   "**\nTitle**"  ->  "\n**Title**"
// The other marker must touch its text, so "2 ** 3\n** 4" is left alone, and
// so is "**a**\n**b**".
function joinStrandedBold(source) {
  return source
    .replace(/(^|[^\p{L}\p{N}*])\*\*([^\s*](?:[^\n*]*[^\s*])?)[ \t]*\r?\n[ \t]*\*\*(?=\s|$)/gu, '$1**$2**\n')
    .replace(/(^|\s)\*\*[ \t]*\r?\n[ \t]*([^\s*](?:[^\n*]*[^\s*])?)\*\*/g, '$1\n**$2**');
}

// Markdown ignores **bold** markers with whitespace just inside them
// ("**Title **", or the closing ** on the next line), which is easy to
// produce by selecting a word or line and pressing Bold. This fixes them,
// leaving code and spaced-out operators alone.
export function tidyMarkdown(source = '') {
  const { text, saved } = maskCode(source);
  const tidied = joinStrandedBold(text).split('\n').map(tidyBoldInLine).join('\n');
  return unmaskCode(tidied, saved);
}
