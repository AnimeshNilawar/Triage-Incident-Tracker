import { describe, expect, it, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AssigneePicker from '../components/AssigneePicker';
import * as teamsApi from '../api/teams';

vi.mock('../api/teams', () => ({ getTeam: vi.fn() }));

const member = (id, name, role) => ({
  _id: `m-${id}`,
  role,
  user: { _id: id, name, email: `${name.toLowerCase()}@triage.com`, isActive: true },
});

beforeEach(() => {
  vi.clearAllMocks();
  teamsApi.getTeam.mockResolvedValue({
    team: { _id: 'team-1', name: 'Test' },
    members: [
      member('u1', 'Arpit', 'team_lead'),
      member('u2', 'Rahul', 'sde'),
      member('u3', 'Meera', 'manager'),
      member('u4', 'Vikram', 'viewer'),
    ],
  });
});

// Holds the selected emails like the real forms do.
function Harness({ onChange = () => {}, initial = [] }) {
  const [emails, setEmails] = useState(initial);
  return (
    <AssigneePicker
      teamId="team-1"
      selectedEmails={emails}
      onChange={(next) => {
        setEmails(next);
        onChange(next);
      }}
    />
  );
}

const optionNames = () => screen.queryAllByRole('option').map((o) => o.querySelector('strong').textContent);

describe('AssigneePicker', () => {
  it('lists the team’s assignable members, leaving out Viewers', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('combobox'));

    await vi.waitFor(() => expect(optionNames()).toEqual(['Arpit', 'Rahul', 'Meera']));
    expect(teamsApi.getTeam).toHaveBeenCalledWith('team-1');
  });

  it('matches part of a name or an email', async () => {
    render(<Harness />);
    const input = screen.getByRole('combobox');

    await userEvent.type(input, 'rah');
    await vi.waitFor(() => expect(optionNames()).toEqual(['Rahul']));

    await userEvent.clear(input);
    await userEvent.type(input, 'meera@');
    expect(optionNames()).toEqual(['Meera']);

    await userEvent.clear(input);
    await userEvent.type(input, 'vikram');
    expect(screen.getByText('No team member matches')).toBeInTheDocument();
  });

  it('picks several members by click, leaving out people already picked', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await userEvent.type(screen.getByRole('combobox'), 'rahul');
    await userEvent.click(await screen.findByText('Rahul'));
    expect(onChange).toHaveBeenLastCalledWith(['rahul@triage.com']);

    await userEvent.click(screen.getByRole('combobox'));
    expect(optionNames()).toEqual(['Arpit', 'Meera']);
    await userEvent.click(screen.getByText('Meera'));
    expect(onChange).toHaveBeenLastCalledWith(['rahul@triage.com', 'meera@triage.com']);
  });

  it('stops at 10 assignees and still shows people who left the team', async () => {
    render(<Harness initial={Array.from({ length: 10 }, (_, i) => `gone${i}@triage.com`)} />);
    await act(async () => {}); // let the member list load
    expect(screen.getByRole('combobox')).toBeDisabled();
    expect(screen.getByText('gone0@triage.com')).toBeInTheDocument();
  });

  it('picks with the keyboard, and a chip can be removed', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    // Every member's email contains "a" (triage.com), so all three match.
    await userEvent.type(screen.getByRole('combobox'), 'a');
    await vi.waitFor(() => expect(optionNames()).toEqual(['Arpit', 'Rahul', 'Meera']));
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(['rahul@triage.com']);

    await userEvent.click(screen.getByRole('button', { name: 'Remove Rahul' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
    expect(screen.queryByRole('list', { name: 'Selected assignees' })).not.toBeInTheDocument();
  });
});
