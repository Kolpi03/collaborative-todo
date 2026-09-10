import * as React from 'react';
import { NavLink, Outlet, useParams } from 'react-router-dom';
import {
  Bell,
  Building2,
  CheckSquare,
  LayoutDashboard,
  Menu,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { NotificationBell } from './NotificationBell';
import { OrgSwitcher } from './OrgSwitcher';
import { UserMenu } from './UserMenu';
import { useSocket } from '@/context/SocketContext';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: React.ElementType;
  end?: boolean;
}

function useNavItems(organizationId: string | undefined): { main: NavItem[]; org: NavItem[] } {
  return React.useMemo(() => {
    const main: NavItem[] = [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/organizations', label: 'Organizations', icon: Building2, end: true },
      { to: '/notifications', label: 'Notifications', icon: Bell },
    ];

    const org: NavItem[] = organizationId
      ? [
          { to: `/organizations/${organizationId}/tasks`, label: 'Tasks', icon: CheckSquare },
          { to: `/organizations/${organizationId}/teams`, label: 'Teams', icon: UsersRound },
          { to: `/organizations/${organizationId}/members`, label: 'Members', icon: Users },
        ]
      : [];

    return { main, org };
  }, [organizationId]);
}

function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  return (
    <ul className="space-y-0.5">
      {items.map(({ to, label, icon: Icon, end }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors',
                isActive
                  ? 'bg-pine-600 font-medium text-white'
                  : 'text-pine-100 hover:bg-pine-800/70 hover:text-white',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            {label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { organizationId } = useParams();
  const { main, org } = useNavItems(organizationId);
  const { connected } = useSocket();

  return (
    <div className="flex h-full flex-col bg-pine-900">
      <div className="flex items-center gap-2 px-4 py-4">
        <span className="flex h-7 w-7 items-center justify-center rounded bg-gold-300 font-display text-sm font-bold text-pine-900">
          C
        </span>
        <span className="font-display text-sm font-semibold text-white">Collab Todo</span>
      </div>

      <div className="px-3 pb-3">
        <OrgSwitcher />
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 scrollbar-slim" aria-label="Main">
        <NavLinks items={main} onNavigate={onNavigate} />

        {org.length > 0 && (
          <div>
            <p className="px-2.5 pb-1.5 text-2xs font-semibold uppercase tracking-wide text-pine-300">
              This organization
            </p>
            <NavLinks items={org} onNavigate={onNavigate} />
          </div>
        )}
      </nav>

      {/* A quiet connection indicator: useful when demoing real-time behaviour. */}
      <div className="flex items-center gap-2 border-t border-pine-800 px-4 py-3">
        <span
          className={cn('h-1.5 w-1.5 rounded-full', connected ? 'bg-emerald-400' : 'bg-pine-500')}
          aria-hidden
        />
        <span className="text-2xs text-pine-300">{connected ? 'Live' : 'Offline'}</span>
      </div>
    </div>
  );
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-ink/50 animate-fade-in"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <div className="absolute left-0 top-0 h-full w-64 animate-fade-in">
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
          <button
            className="absolute right-4 top-4 rounded-md bg-white/10 p-2 text-white"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur">
          <button
            className="rounded-md p-2 text-ink-muted hover:bg-paper lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex-1" />

          <NotificationBell />
          <UserMenu />
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
