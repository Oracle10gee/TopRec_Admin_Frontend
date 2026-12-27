/** Fixed order, checked for colour-blind readers. Items keep their colour when the dates change. */
export const CHART_COLORS = ['#22804a', '#f2a600', '#257de0', '#ee7fac', '#6a4ce2', '#f47230', '#00b894'];
export const OTHER_COLOR = '#9ca3af';

export const formatMoney = (value: number, currency: string): string =>
    value.toLocaleString('en-NG', { style: 'currency', currency });

/** For example ₦12.5M, for axes and other tight spaces */
export const formatShortMoney = (value: number, currency: string): string =>
    value.toLocaleString('en-NG', { style: 'currency', currency, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 });

export const formatPercent = (part: number, whole: number): string =>
    whole ? (part / whole).toLocaleString('en-NG', { style: 'percent', maximumFractionDigits: 1 }) : '0%';
