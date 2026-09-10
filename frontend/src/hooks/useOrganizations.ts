import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Invitation, Organization, OrganizationMember, Team } from '@/types';

export function useOrganizations() {
  return useQuery({
    queryKey: ['organizations'],
    queryFn: () => api<Organization[]>('/organizations'),
  });
}

export function useOrganization(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['organizations', organizationId],
    queryFn: () => api<Organization>(`/organizations/${organizationId}`),
    enabled: Boolean(organizationId),
  });
}

export function useMembers(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['members', organizationId],
    queryFn: () =>
      api<{ members: OrganizationMember[]; invitations: Invitation[] }>(
        `/organizations/${organizationId}/members`,
      ),
    enabled: Boolean(organizationId),
  });
}

export function useTeams(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['teams', organizationId],
    queryFn: () => api<Team[]>(`/organizations/${organizationId}/teams`),
    enabled: Boolean(organizationId),
  });
}
