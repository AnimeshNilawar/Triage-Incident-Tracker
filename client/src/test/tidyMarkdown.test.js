import { describe, expect, it } from 'vitest';
import { tidyMarkdown } from '../utils/markdown';

describe('tidyMarkdown', () => {
  it('moves spaces inside bold markers outside', () => {
    expect(tidyMarkdown('**Checkout API Failure ** The API')).toBe('**Checkout API Failure**  The API');
    expect(tidyMarkdown('Status: ** degraded**')).toBe('Status:  **degraded**');
    expect(tidyMarkdown('Jobs are **piling up **now')).toBe('Jobs are **piling up** now');
  });

  it('joins a closing marker stranded on the next line (the screenshot case)', () => {
    const typed =
      '**Incident Description: Checkout API Failure\n**\nThe Checkout API is currently experiencing issues.';
    expect(tidyMarkdown(typed)).toBe(
      '**Incident Description: Checkout API Failure**\n\nThe Checkout API is currently experiencing issues.'
    );
  });

  it('handles Windows line endings and an opening marker left on the line before', () => {
    expect(tidyMarkdown('**Title\r\n**\r\nBody')).toBe('**Title**\n\r\nBody');
    expect(tidyMarkdown('Intro\n**\nTitle**\nBody')).toBe('Intro\n\n**Title**\nBody');
  });

  it('leaves correct markdown untouched', () => {
    const text = '**bold** and **more** text\n- a list item with **strong** words';
    expect(tidyMarkdown(text)).toBe(text);
    const twoLines = '**first**\n**second**';
    expect(tidyMarkdown(twoLines)).toBe(twoLines);
  });

  it('pairs markers in order on each line', () => {
    expect(tidyMarkdown('**one ** two **three **')).toBe('**one**  two **three** ');
  });

  it('leaves operators with spaces on both sides alone', () => {
    for (const text of ['2 ** 3 ** 4', 'x **2 + y **2', '2 ** 3\n** 4 ** 5']) {
      expect(tidyMarkdown(text)).toBe(text);
    }
    expect(tidyMarkdown('2 ** 3 and **bold ** text')).toBe('2 ** 3 and **bold**  text');
  });

  it('never changes inline or fenced code', () => {
    const samples = [
      'use `f(**a, ** b)` and ``**x `y` **``',
      '```\n**foo\n** bar\n```',
      '- item\n  ~~~\n  **foo **\n  ```\n  ** bar**\n  ~~~',
      '```\nunclosed **foo **',
      '**see `a ** b`**',
    ];
    for (const text of samples) expect(tidyMarkdown(text)).toBe(text);
    expect(tidyMarkdown('**run `a ** b` ** now')).toBe('**run `a ** b`**  now');
  });

  it('leaves an unmatched marker and fenced code alone', () => {
    expect(tidyMarkdown('a ** b')).toBe('a ** b');
    const code = '```\nx = 2 ** 3 ** 4\n```';
    expect(tidyMarkdown(code)).toBe(code);
  });
});
