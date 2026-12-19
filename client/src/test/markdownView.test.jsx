import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import MarkdownView from '../components/MarkdownView';

describe('MarkdownView', () => {
  it('renders markdown', () => {
    render(<MarkdownView source={'## Impact\nCheckout p99 above **4s**.'} />);

    expect(screen.getByRole('heading', { name: 'Impact' })).toBeInTheDocument();
    expect(screen.getByText('4s').tagName).toBe('STRONG');
  });

  it('strips scripts and event handlers from embedded HTML', () => {
    const { container } = render(
      <MarkdownView
        source={[
          'Before',
          '<script>window.hacked = true</script>',
          '<img src="x" onerror="window.hacked = true">',
          '[click me](javascript:alert(1))',
        ].join('\n\n')}
      />
    );

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('[onerror]')).toBeNull();
    const link = screen.queryByText('click me')?.closest('a');
    expect(link?.getAttribute('href') ?? '').not.toMatch(/^javascript:/i);
    expect(window.hacked).toBeUndefined();
  });

  it('shows a placeholder for empty text', () => {
    render(<MarkdownView source="   " empty="No root cause yet." />);
    expect(screen.getByText('No root cause yet.')).toBeInTheDocument();
  });
});
