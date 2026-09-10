import { Building2, Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { useOrganizations } from '@/hooks/useOrganizations';
import { cn, humanize } from '@/lib/utils';

export function OrgSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const { organizationId } = useParams();
  const navigate = useNavigate();
  const { data: organizations = [], isLoading } = useOrganizations();

  const active = organizations.find((org) => org.id === organizationId) ?? organizations[0];

  return (
    <Dropdown>
      <DropdownTrigger
        className={cn(
          'flex w-full items-center gap-2.5 rounded-md border border-pine-700/60 bg-pine-800/60 px-2.5 py-2',
          'text-left transition-colors hover:bg-pine-700/60',
        )}
        aria-label="Switch organization"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-pine-600 text-white">
          <Building2 className="h-3.5 w-3.5" aria-hidden />
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-white">
                {isLoading ? 'Loading…' : (active?.name ?? 'No organization')}
              </span>
              {active && (
                <span className="block truncate text-2xs text-pine-200">{humanize(active.role)}</span>
              )}
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-pine-200" aria-hidden />
          </>
        )}
      </DropdownTrigger>

      <DropdownContent align="start" className="w-64">
        <DropdownLabel>Your organizations</DropdownLabel>
        {organizations.length === 0 && (
          <p className="px-2 py-2 text-sm text-ink-muted">You are not in any organization yet.</p>
        )}
        {organizations.map((org) => (
          <DropdownItem
            key={org.id}
            onSelect={() => navigate(`/organizations/${org.id}/tasks`)}
            className="justify-between"
          >
            <span className="min-w-0 flex-1 truncate">{org.name}</span>
            {org.id === active?.id && <Check className="h-3.5 w-3.5 shrink-0 text-pine-600" />}
          </DropdownItem>
        ))}
        <DropdownSeparator />
        <DropdownItem onSelect={() => navigate('/organizations')}>
          <Plus className="h-3.5 w-3.5" />
          New organization
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
