import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { PriorityBadge, RoleBadge, StatusBadge } from '@/components/ui/badge';
import { UserAvatar, AvatarStack } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState } from '@/components/common/states';
import { TaskTable } from '@/components/tasks/TaskTable';
import type { Task, User } from '@/types';

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    email: 'ada@test.local',
    name: 'Ada Lovelace',
    avatarColor: '#0D5D56',
    jobTitle: null,
    timezone: 'UTC',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    organizationId: 'org-1',
    teamId: null,
    title: 'Ship the billing screen',
    description: null,
    status: 'TODO',
    priority: 'HIGH',
    dueDate: null,
    completedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    creator: makeUser(),
    assignee: null,
    team: null,
    _count: { comments: 0, attachments: 0, reminders: 0 },
    ...overrides,
  };
}

describe('badges', () => {
  it('renders a readable status label', () => {
    render(<StatusBadge status="IN_PROGRESS" />);
    expect(screen.getByText('In progress')).toBeInTheDocument();
  });

  it('renders every priority level', () => {
    const { rerender } = render(<PriorityBadge priority="LOW" />);
    expect(screen.getByText('Low')).toBeInTheDocument();

    rerender(<PriorityBadge priority="URGENT" />);
    expect(screen.getByText('Urgent')).toBeInTheDocument();
  });

  it('renders a role label', () => {
    render(<RoleBadge role="OWNER" />);
    expect(screen.getByText('Owner')).toBeInTheDocument();
  });
});

describe('UserAvatar', () => {
  it('shows the user initials and colour', () => {
    render(<UserAvatar user={makeUser()} />);
    const avatar = screen.getByLabelText('Ada Lovelace');
    expect(avatar).toHaveTextContent('AL');
    expect(avatar).toHaveStyle({ backgroundColor: '#0D5D56' });
  });

  it('falls back to an unassigned marker', () => {
    render(<UserAvatar user={null} />);
    expect(screen.getByLabelText('Unassigned')).toBeInTheDocument();
  });

  it('collapses a long list into an overflow count', () => {
    const users = Array.from({ length: 7 }, (_, index) =>
      makeUser({ id: `user-${index}`, name: `Person ${index}` }),
    );
    render(<AvatarStack users={users} max={4} />);
    expect(screen.getByText('+3')).toBeInTheDocument();
  });
});

describe('Button', () => {
  it('calls its handler when clicked', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('is disabled and unclickable while loading', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Saving
      </Button>,
    );

    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('states', () => {
  it('renders an empty state with its action', () => {
    render(<EmptyState title="No tasks yet" description="Create the first one." action={<Button>New task</Button>} />);
    expect(screen.getByText('No tasks yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New task' })).toBeInTheDocument();
  });

  it('retries from the error state', async () => {
    const onRetry = vi.fn();
    render(<ErrorState onRetry={onRetry} />);

    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe('TaskTable', () => {
  function renderTable(tasks: Task[]) {
    return render(
      <MemoryRouter>
        <TaskTable tasks={tasks} />
      </MemoryRouter>,
    );
  }

  it('links each task to its detail page', () => {
    renderTable([makeTask()]);
    // The title renders twice: once in the table, once in the mobile list.
    const links = screen.getAllByRole('link', { name: /Ship the billing screen/ });
    expect(links[0]).toHaveAttribute('href', '/tasks/task-1');
  });

  it('shows Unassigned when nobody owns the task', () => {
    renderTable([makeTask()]);
    expect(screen.getAllByText('Unassigned').length).toBeGreaterThan(0);
  });

  it('shows the assignee when there is one', () => {
    renderTable([makeTask({ assignee: makeUser({ name: 'Sofia Almeida' }) })]);
    expect(screen.getAllByText('Sofia Almeida').length).toBeGreaterThan(0);
  });

  it('marks an overdue task', () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    renderTable([makeTask({ dueDate: yesterday })]);
    expect(screen.getAllByText(/Overdue/).length).toBeGreaterThan(0);
  });

  it('renders every task it is given', () => {
    renderTable([
      makeTask({ id: 'a', title: 'First task here' }),
      makeTask({ id: 'b', title: 'Second task here' }),
    ]);
    expect(screen.getAllByText('First task here').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Second task here').length).toBeGreaterThan(0);
  });
});
