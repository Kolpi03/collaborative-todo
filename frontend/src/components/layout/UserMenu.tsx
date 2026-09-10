import { LogOut, Settings, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { UserAvatar } from '@/components/ui/avatar';
import { useAuth } from '@/context/AuthContext';

export function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  return (
    <Dropdown>
      <DropdownTrigger
        className="flex items-center gap-2 rounded-md p-1 transition-colors hover:bg-paper"
        aria-label="Account menu"
      >
        <UserAvatar user={user} size="sm" />
      </DropdownTrigger>

      <DropdownContent align="end" className="w-56">
        <div className="border-b border-line px-2 py-2">
          <p className="truncate text-sm font-medium text-ink">{user.name}</p>
          <p className="truncate text-xs text-ink-muted">{user.email}</p>
        </div>
        <DropdownItem onSelect={() => navigate('/profile')}>
          <UserIcon className="h-3.5 w-3.5" />
          Profile
        </DropdownItem>
        <DropdownItem onSelect={() => navigate('/settings')}>
          <Settings className="h-3.5 w-3.5" />
          Settings
        </DropdownItem>
        <DropdownSeparator />
        <DropdownItem destructive onSelect={() => void logout().then(() => navigate('/login'))}>
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
