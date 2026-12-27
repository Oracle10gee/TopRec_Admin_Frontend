/**
 * What each staff role can do in the UI. The backend enforces its own copy of
 * these rules; this one only decides what to show.
 */
export type Permission =
    | 'members.read'
    | 'members.write'
    | 'members.export'
    | 'payments.report.read'
    | 'payments.export'
    | 'payments.types.manage'
    | 'reports.read'
    | 'roles.assign'
    | 'activity.read';

const SUPER_ADMIN: Permission[] = [
    'members.read',
    'members.write',
    'members.export',
    'payments.report.read',
    'payments.export',
    'payments.types.manage',
    'reports.read',
    'roles.assign',
];

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
    'Superadmin': SUPER_ADMIN,
    'Executive Admin': [...SUPER_ADMIN, 'activity.read'],
    // View only
    'Admin': ['members.read', 'payments.report.read'],
};

export const STAFF_ROLES = Object.keys(ROLE_PERMISSIONS);

export const roleHasPermission = (role: string, permission: Permission): boolean =>
    ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
