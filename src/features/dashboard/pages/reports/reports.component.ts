import { Component } from '@angular/core';
import { CommonModule, formatDate } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, throwError } from 'rxjs';
import { catchError, debounceTime, switchMap } from 'rxjs/operators';
import { ApiService } from '../../../../core/services/api.service';
import { formatPaymentType } from '../payment-report/payment-type-label';
import { CHART_COLORS, OTHER_COLOR, formatMoney, formatPercent, formatShortMoney } from './chart-format';
import { ColumnChartComponent } from './column-chart.component';
import { DonutChartComponent, Slice } from './donut-chart.component';
import { Pivot, pivot } from './pivot';
import { ReportTableComponent } from './report-table.component';

interface PaymentsReport {
    revenue: { month: string; payment_type: string; currency: string; count: number; amount: string }[];
    statuses: { status: string; currency: string; count: number; amount: string }[];
}

interface MembersReport {
    by_role: { role: string; status: string; count: number }[];
    by_state: { state: string | null; role: string; count: number }[];
}

interface RevenueView {
    currency: string;
    table: Pivot;
    colors: string[];
    slices: Slice[];
    format: (value: number) => string;
    formatShort: (value: number) => string;
}

interface PaymentsView {
    revenue: RevenueView[];
    statuses: { label: string; color: string; count: number; amount: string }[];
    successful: number;
    total: number;
}

interface MembersView {
    byRole: Pivot;
    byState: Pivot;
    roles: Slice[];
    topStates: { label: string; total: number; width: number }[];
    withoutState: number;
}

const ROLES = ['Member', 'Consulting Firm', 'Practice Firm'];
const NO_STATE = 'Not set';
const TOP_STATES = 10;

/** Known types come first so each keeps the same colour whatever the dates */
const PAYMENT_TYPES = ['license_renewal', 'new_registration', 'late_fee', 'verification_fee', 'penalty'];

const STATUS_COLORS: Record<string, string> = {
    successful: '#0aac23',
    pending: '#fbb315',
    processing: '#fbb315',
    failed: '#dc3c3d',
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Every month from the first to the last, so months without payments show as empty */
function monthsBetween(first: string, last: string): string[] {
    const months = [];
    for (let [year, month] = first.split('-').map(Number); ; month === 12 ? (year++, month = 1) : month++) {
        const key = `${year}-${String(month).padStart(2, '0')}`;
        months.push(key);
        if (key >= last) return months;
    }
}

@Component({
    standalone: true,
    selector: 'app-reports',
    imports: [CommonModule, ReactiveFormsModule, ReportTableComponent, ColumnChartComponent, DonutChartComponent],
    templateUrl: './reports.component.html'
})
export class ReportsComponent {
    readonly percent = formatPercent;

    // Starts on this year so the first view stays short
    dates = new FormGroup({
        start_date: new FormControl(`${new Date().getFullYear()}-01-01`, { nonNullable: true }),
        end_date: new FormControl('', { nonNullable: true }),
    });

    payments: PaymentsView | null = null;
    paymentsLoading = false;
    paymentsError = '';

    members: MembersView | null = null;
    membersError = '';

    showRevenueTable = false;
    showStateTable = false;

    private loadPayments$ = new Subject<void>();
    private loadMembers$ = new Subject<void>();

    constructor(private apiService: ApiService) {
        this.loadPayments$.pipe(
            switchMap(() => this.fetchPayments().pipe(
                catchError((error) => {
                    this.payments = null;
                    this.paymentsLoading = false;
                    this.paymentsError = error.message || 'Failed to load the payment reports';
                    return EMPTY;
                })
            )),
            takeUntilDestroyed()
        ).subscribe(({ data }) => {
            this.payments = this.toPaymentsView(data);
            this.paymentsLoading = false;
        });

        this.loadMembers$.pipe(
            switchMap(() => this.apiService.get('/reports/members').pipe(
                catchError((error) => {
                    this.membersError = error.message || 'Failed to load the member reports';
                    return EMPTY;
                })
            )),
            takeUntilDestroyed()
        ).subscribe(({ data }) => this.members = this.toMembersView(data));

        this.dates.valueChanges.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.loadPayments());

        this.loadPayments();
        this.loadMembers();
    }

    /** The previous charts stay visible, dimmed, until the new ones arrive */
    loadPayments(): void {
        this.paymentsLoading = true;
        this.paymentsError = '';
        this.loadPayments$.next();
    }

    loadMembers(): void {
        this.membersError = '';
        this.loadMembers$.next();
    }

    private fetchPayments() {
        const { start_date, end_date } = this.dates.getRawValue();
        if (start_date && end_date && start_date > end_date) {
            return throwError(() => new Error('"Date from" must not be after "Date to".'));
        }
        return this.apiService.get('/reports/payments', { params: this.getDateParams() });
    }

    private toPaymentsView({ revenue, statuses }: PaymentsReport): PaymentsView {
        // One set of charts per currency, so different currencies are never added together
        const currencies = [...new Set(revenue.map((item) => item.currency))];
        const count = (items: { count: number }[]) => items.reduce((sum, item) => sum + item.count, 0);
        return {
            revenue: currencies.map((currency) =>
                this.toRevenueView(currency, revenue.filter((item) => item.currency === currency))),
            statuses: statuses
                .map(({ status, currency, count, amount }) => ({
                    label: capitalize(status),
                    color: STATUS_COLORS[status] ?? OTHER_COLOR,
                    count,
                    amount: formatMoney(Number(amount), currency)
                }))
                .sort((a, b) => b.count - a.count),
            successful: count(statuses.filter(({ status }) => status === 'successful')),
            total: count(statuses),
        };
    }

    private toRevenueView(currency: string, items: PaymentsReport['revenue']): RevenueView {
        const others = [...new Set(items.map((item) => item.payment_type))]
            .filter((type) => !PAYMENT_TYPES.includes(type)).sort();
        const order = [...PAYMENT_TYPES, ...others];
        const named = order.slice(0, CHART_COLORS.length);
        const nameOf = (type: string) => named.includes(type) ? formatPaymentType(type) : 'Other';
        const present = order.filter((type) => items.some((item) => item.payment_type === type));
        const columns = [...new Set(present.map(nameOf))];
        const colors = columns.map((name) =>
            CHART_COLORS[named.findIndex((type) => formatPaymentType(type) === name)] ?? OTHER_COLOR);

        const months = monthsBetween(items[0].month, items[items.length - 1].month);
        const table = pivot(
            [...months.map((month) => ({ month, payment_type: present[0], amount: '0' })), ...items],
            ({ month }) => formatDate(`${month}-01`, 'MMM y', 'en-US'),
            ({ payment_type }) => nameOf(payment_type),
            ({ amount }) => Number(amount),
            columns
        );
        return {
            currency,
            table,
            colors,
            slices: columns
                .map((label, i) => ({ label, value: table.columnTotals[i], color: colors[i] }))
                .sort((a, b) => b.value - a.value),
            format: (value) => formatMoney(value, currency),
            formatShort: (value) => formatShortMoney(value, currency),
        };
    }

    private toMembersView({ by_role, by_state }: MembersReport): MembersView {
        const byRole = pivot(by_role, (r) => r.role, (r) => capitalize(r.status), (r) => r.count, ['Active', 'Inactive']);
        byRole.rows.sort((a, b) => ROLES.indexOf(a.label) - ROLES.indexOf(b.label));

        const byState = pivot(by_state, (r) => r.state ?? NO_STATE, (r) => r.role, (r) => r.count, ROLES);
        byState.rows.sort((a, b) =>
            Number(a.label === NO_STATE) - Number(b.label === NO_STATE) || b.total - a.total);
        const states = byState.rows.filter(({ label }) => label !== NO_STATE);

        return {
            byRole,
            byState,
            roles: byRole.rows.map(({ label, total }) => ({
                label, value: total, color: CHART_COLORS[ROLES.indexOf(label)]
            })),
            topStates: states.slice(0, TOP_STATES).map(({ label, total }) => ({
                label, total, width: (total / states[0].total) * 100
            })),
            withoutState: byState.rows.find(({ label }) => label === NO_STATE)?.total ?? 0,
        };
    }

    private getDateParams(): HttpParams {
        // The API rejects empty values
        return new HttpParams({
            fromObject: Object.fromEntries(Object.entries(this.dates.getRawValue()).filter(([, value]) => value))
        });
    }
}
