import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Building2, CheckSquare, Users, UsersRound } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { RoleBadge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingState, PageHeader } from '@/components/common/states';
import { useMembers, useOrganization, useTeams } from '@/hooks/useOrganizations';
import { formatDate } from '@/lib/utils';

/** Landing page for one organization: what it is, and where to go next. */
export default function OrganizationOverviewPage() {
  const { organizationId } = useParams();
  const { data: organization, isLoading, isError, refetch } = useOrganization(organizationId);
  const { data: memberData } = useMembers(organizationId);
  const { data: teams = [] } = useTeams(organizationId);

  if (isLoading) return <LoadingState label="Loading organization" />;
  if (isError || !organization) return <ErrorState onRetry={refetch} />;

  const members = memberData?.members ?? [];

  const links = [
    {
      to: `/organizations/${organization.id}/tasks`,
      label: 'Tasks',
      value: organization.counts?.tasks ?? 0,
      icon: CheckSquare,
    },
    {
      to: `/organizations/${organization.id}/teams`,
      label: 'Teams',
      value: teams.length,
      icon: UsersRound,
    },
    {
      to: `/organizations/${organization.id}/members`,
      label: 'Members',
      value: members.length,
      icon: Users,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={organization.name}
        description={organization.description ?? 'No description yet.'}
        actions={
          <Button asChild>
            <Link to={`/organizations/${organization.id}/tasks`}>
              Open tasks
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />

      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 pt-5">
          <span className="flex h-11 w-11 items-center justify-center rounded bg-pine-600 text-white">
            <Building2 className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink-muted">
              Owned by {organization.owner?.name ?? 'an administrator'} · created{' '}
              {formatDate(organization.createdAt)}
            </p>
          </div>
          <RoleBadge role={organization.role} />
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        {links.map(({ to, label, value, icon: Icon }) => (
          <Link key={label} to={to}>
            <Card className="transition-shadow hover:shadow-raised">
              <CardContent className="flex items-center gap-3 pt-5">
                <span className="flex h-9 w-9 items-center justify-center rounded bg-pine-50 text-pine-600">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <p className="font-display text-xl font-semibold text-ink tabular">{value}</p>
                  <p className="text-xs text-ink-muted">{label}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardContent className="pt-5">
          <h3 className="mb-3 text-sm font-semibold text-ink">People</h3>
          <ul className="flex flex-wrap gap-3">
            {members.slice(0, 12).map((member) => (
              <li key={member.id} className="flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5">
                <UserAvatar user={member.user} size="xs" />
                <span className="text-xs text-ink">{member.user.name}</span>
                <RoleBadge role={member.role} />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
