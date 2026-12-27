const ID = '[^/]+';

/** Checked in order, so fixed paths come before the ones that end in an id */
const LABELS: [method: string, path: string, label: string][] = [
    ['POST', '/auth/login', 'Log in'],
    ['POST', '/auth/logout', 'Log out'],
    ['POST', '/auth/register', 'Create account'],
    ['GET', '/auth/profile', 'View own profile'],
    ['GET', '/auth/qualifications', 'Load qualifications'],
    ['POST', '/auth/users', 'Add member'],
    ['POST', '/auth/staff', 'Add staff'],
    ['GET', '/auth/users', 'View members list'],
    ['GET', `/auth/users/${ID}/details`, 'View member details'],
    ['PATCH', `/auth/users/${ID}/status`, 'Change member status'],
    ['PATCH', `/auth/users/${ID}/role`, 'Change role'],
    ['PATCH', `/auth/users/${ID}`, 'Update member details'],
    ['DELETE', `/auth/users/${ID}`, 'Delete member'],

    ['GET', '/bulk-import/template', 'Download import template'],
    ['POST', '/bulk-import/upload', 'Import members from a file'],
    ['GET', `/bulk-import/status/${ID}`, 'Check import progress'],
    ['GET', `/bulk-import/errors/${ID}`, 'View import errors'],

    ['POST', '/exports/users', 'Export members'],
    ['GET', '/exports/users', 'View member exports'],
    ['GET', `/exports/users/${ID}/download`, 'Download member export'],
    ['GET', `/exports/users/${ID}`, 'Check export progress'],
    ['DELETE', `/exports/users/${ID}`, 'Delete member export'],

    ['GET', '/payments/all', 'View payment report'],
    ['GET', '/payments/export', 'Export payment report'],
    ['GET', '/payments/history', 'View own payments'],
    ['GET', '/payments/types', 'Load payment types'],
    ['POST', '/payments/calculate', 'Calculate a payment'],
    ['POST', '/payments/initiate', 'Start a payment'],
    ['POST', '/payments/webhook/remita', 'Payment update from Remita'],
    ['GET', '/payments/payment-types', 'View payment types'],
    ['POST', '/payments/payment-types', 'Add payment type'],
    ['GET', `/payments/payment-types/${ID}`, 'View payment type'],
    ['PUT', `/payments/payment-types/${ID}`, 'Update payment type'],
    ['PATCH', `/payments/payment-types/${ID}/toggle`, 'Turn payment type on or off'],
    ['DELETE', `/payments/payment-types/${ID}`, 'Delete payment type'],
    ['GET', `/payments/${ID}/status`, 'Check payment status'],
    ['GET', `/payments/${ID}`, 'View payment'],

    ['GET', '/licenses/all', 'View all licenses'],
    ['GET', `/licenses/verify/${ID}`, 'Verify a license'],
    ['GET', `/licenses/${ID}/download`, 'Download license certificate'],
    ['GET', `/licenses/${ID}/renewal-eligibility`, 'Check license renewal'],
    ['GET', '/licenses', 'View own licenses'],
    ['POST', '/licenses', 'Add license'],
    ['GET', `/licenses/${ID}`, 'View license'],
    ['PUT', `/licenses/${ID}`, 'Update license'],
    ['GET', `/verify/${ID}`, 'Verify a member'],

    ['GET', '/settings/roles', 'View roles'],
    ['POST', '/settings/password-reset/request', 'Request password reset'],
    ['POST', '/settings/password-reset/verify', 'Verify password reset code'],
    ['POST', '/settings/password-reset/reset', 'Reset password'],
    ['GET', '/settings/notification-preferences', 'View notification settings'],
    ['PATCH', '/settings/notification-preferences', 'Update notification settings'],

    ['GET', '/profile/image', 'Load profile photo'],
    ['POST', '/profile/image', 'Upload profile photo'],
    ['DELETE', '/profile/image', 'Remove profile photo'],

    ['GET', '/notifications(/.*)?', 'View notifications'],
    ['PATCH', '/notifications/.*', 'Mark notifications as read'],
    ['DELETE', '/notifications/.*', 'Delete notifications'],
    ['GET', '/service-types(/.*)?', 'Load service types'],
    ['GET', '/states(/.*)?', 'Load states'],
];

const RULES = LABELS.map(([method, path, label]) => ({ method, pattern: new RegExp(`^${path}$`), label }));

/** Plain wording for a logged request; anything unknown shows as the raw request */
export function describeActivity(method: string, path: string): string {
    const endpoint = path.replace(/^\/api\/v\d+/, '').replace(/\/+$/, '');
    const rule = RULES.find((r) => r.method === method && r.pattern.test(endpoint));
    return rule?.label ?? `${method} ${path}`;
}
