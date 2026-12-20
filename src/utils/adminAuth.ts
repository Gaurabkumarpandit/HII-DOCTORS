export type AdminRole = 'super_admin' | 'admin' | 'moderator' | 'support';

export interface AdminAccess {
  isAdmin: boolean;
  isModerator: boolean;
  isSuperAdmin: boolean;
  role: AdminRole | null;
}

export const DENIED_ADMIN_ACCESS: AdminAccess = {
  isAdmin: false,
  isModerator: false,
  isSuperAdmin: false,
  role: null,
};

const VALID_ROLES = new Set<string>(['super_admin', 'admin', 'moderator', 'support']);

export function resolveAdminAccess(raw: Record<string, unknown> | null | undefined): AdminAccess {
  if (!raw || typeof raw !== 'object') return DENIED_ADMIN_ACCESS;

  if ('isActive' in raw && raw.isActive !== true) {
    return DENIED_ADMIN_ACCESS;
  }

  let role: AdminRole;
  if (!('role' in raw) || raw.role === undefined) {
    role = 'admin';
  } else if (typeof raw.role === 'string' && VALID_ROLES.has(raw.role)) {
    role = raw.role as AdminRole;
  } else {
    return DENIED_ADMIN_ACCESS;
  }

  const isSuperAdmin = role === 'super_admin';
  const isAdmin = role === 'super_admin' || role === 'admin';
  const isModerator = isAdmin || role === 'moderator';

  return { isAdmin, isModerator, isSuperAdmin, role };
}
