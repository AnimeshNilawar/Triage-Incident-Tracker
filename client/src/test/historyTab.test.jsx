import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HistoryTab from '../components/HistoryTab';
import { ToastProvider } from '../components/Toast';
import { ApiError } from '../api/client';
import * as incidentsApi from '../api/incidents';

vi.mock('../api/incidents', () => ({
  listHistory: vi.fn(),
  getVersion: vi.fn(),
  diffVersions: vi.fn(),
  revertIncident: vi.fn(),
}));
vi.mock('../components/LazyMarkdown', () => ({
  MarkdownEditor: () => null,
  MarkdownView: ({ source }) => <div>{source}</div>,
}));

const revision = (version, summary) => ({
  version,
  summary,
  message: '',
  author: { name: 'Priya' },
  createdAt: '2026-12-18T10:00:00Z',
});

beforeEach(() => {
  vi.resetAllMocks();
  incidentsApi.listHistory.mockResolvedValue({
    items: [revision(3, 'Changed severity'), revision(2, 'Changed title'), revision(1, 'Created the incident')],
    nextCursor: null,
  });
  incidentsApi.diffVersions.mockImplementation(async (id, { from, to }) => ({
    from: { version: from },
    to: { version: to },
    changes: [
      { field: 'severity', from: 'high', to: 'critical' },
      {
        field: 'description',
        lines: [
          { type: 'same', text: 'one\n' },
          { type: 'removed', text: 'two\n' },
          { type: 'added', text: '2\n' },
        ],
      },
    ],
  }));
});

async function open(props = {}) {
  render(
    <ToastProvider>
      <HistoryTab
        incident={{ _id: 'inc-1', currentVersion: 3 }}
        canRevert
        onChanged={() => {}}
        onStale={() => {}}
        {...props}
      />
    </ToastProvider>
  );
  await screen.findByText('Changed title');
}

describe('HistoryTab', () => {
  it('starts with the latest change and compares any two versions', async () => {
    await open();
    expect(incidentsApi.diffVersions).toHaveBeenLastCalledWith('inc-1', { from: 2, to: 3 });
    expect(await screen.findByText('Critical')).toBeInTheDocument();
    expect(screen.getByLabelText('removed').parentElement).toHaveTextContent('two');

    await userEvent.selectOptions(screen.getByLabelText('From version'), '1');
    expect(incidentsApi.diffVersions).toHaveBeenLastCalledWith('inc-1', { from: 1, to: 3 });
  });

  it('shows one version in full', async () => {
    incidentsApi.getVersion.mockResolvedValue({
      version: 1,
      snapshot: { title: 'Database down', severity: 'high', assignees: [], description: 'Details' },
    });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'View version 1' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(await dialog.findByText('Database down')).toBeInTheDocument();
    expect(dialog.getByText('Unassigned')).toBeInTheDocument();
  });

  it('reverts after confirming, with a reason', async () => {
    const onChanged = vi.fn();
    const updated = { _id: 'inc-1', currentVersion: 4 };
    incidentsApi.revertIncident.mockResolvedValue(updated);
    await open({ onChanged });
    expect(screen.queryByRole('button', { name: 'Revert to version 3' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Revert to version 1' }));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.type(dialog.getByLabelText('Reason (optional)'), 'Wrong edit');
    await userEvent.click(dialog.getByRole('button', { name: 'Revert to version 1' }));

    expect(incidentsApi.revertIncident).toHaveBeenCalledWith('inc-1', 1, 'Wrong edit');
    expect(onChanged).toHaveBeenCalledWith(updated);
  });

  it('shows why a revert was refused', async () => {
    incidentsApi.revertIncident.mockRejectedValue(new ApiError(422, 'The incident already matches version 2'));
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Revert to version 2' }));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Revert to version 2' }));
    expect(await dialog.findByText('The incident already matches version 2')).toBeInTheDocument();
  });

  it('hides revert from people who may not', async () => {
    await open({ canRevert: false });
    expect(screen.queryByRole('button', { name: /Revert/ })).not.toBeInTheDocument();
  });
});
