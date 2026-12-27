/**
 * Format payment type code for display
 */
export function formatPaymentType(paymentType: string): string {
    const typeMap: { [key: string]: string } = {
        'license_renewal': 'License Renewal',
        'new_registration': 'New Registration',
        'license_amount': 'License Amount Fee',
        'application_fee': 'Application Fee',
        'late_fee': 'Late Renewal Fee',
        'verification_fee': 'Verification Fee'
    };
    return typeMap[paymentType] || paymentType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}
