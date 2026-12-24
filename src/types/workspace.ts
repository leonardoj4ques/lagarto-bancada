export type BarMemberRole = 'admin' | 'bartender';

export interface BarWorkspace {
  id: string;
  name: string;
  ownerId: string;
  memberIds: string[];
  memberRoles: Record<string, BarMemberRole>;
  memberNames: Record<string, string>;
  allowTeamCmv: boolean;
  inviteCode: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BarInvitePreview {
  code: string;
  barId: string;
  barName: string;
  active: boolean;
}

export type ActiveWorkspaceSelection =
  | { kind: 'local' }
  | { kind: 'personal' }
  | { kind: 'bar'; barId: string };

export type CloudSyncStatus = 'local' | 'connecting' | 'synced' | 'offline' | 'error';

export function getUserBarRole(bar: BarWorkspace | null, uid: string | null): BarMemberRole | null {
  if (!bar || !uid) return null;
  if (bar.ownerId === uid) return 'admin';
  const role = bar.memberRoles[uid];
  if (role === 'admin' || role === 'bartender') return role;
  if (bar.memberIds.includes(uid)) return 'bartender';
  return null;
}

export function canAccessWorkspaceCmv(
  selection: ActiveWorkspaceSelection,
  activeBar: BarWorkspace | null,
  uid: string | null
): boolean {
  if (selection.kind !== 'bar') return true;
  if (!activeBar || !uid) return false;
  const role = getUserBarRole(activeBar, uid);
  if (!role) return false;
  if (role === 'admin') return true;
  return activeBar.allowTeamCmv === true;
}
