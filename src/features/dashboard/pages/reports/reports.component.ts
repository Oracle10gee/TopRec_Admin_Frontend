import { Component } from '@angular/core';
import { CommonModule, formatDate } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, throwError } from 'rxjs';
import { catchError, debounceTime, switchMap } from 'rxjs/operators';
import { ApiService } from '../../../../core/services/api.service';
import { formatPaymentType } from '../payment-report/payment-type-label';
import { Pivot, pivot } from './pivot';
import { ReportTableComponent, formatMoney } from './report-table.component';

interface PaymentsReport {
    revenue: { month: string; payment_type: string; currency: string; count: number; amount: string }[];
    statuses: { status: string; currency: string; count: number; amount: string }[];
}

interface MembersReport {
    by_role: { role: string; status: string; count: number }[];
    by_state: { state: string | null; role: string; count: number }[];
}

const ROLES = ['Member', 'Consulting Firm', 'Practice Firm'];
const NO_STATE = 'Not set';
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

@Component({
    standalone: true,
    selector: 'app-reports',
    imports: [CommonModule, ReactiveFormsModule, ReportTableComponent],
    templateUrl: './reports.component.html'
})
export class ReportsComponent {
    readonly noState = NO_STATE;

    // Starts on this year so the first view stays short
    dates = new FormGroup({
        start_date: new FormControl(`${new Date().getFullYear()}-01-01`, { nonNullable: true }),
        end_date: new FormControl('', { nonNullable: true }),
    });

    /** One table per currency, so different currencies are never added together */
    revenue: { currency: string; table: Pivot }[] | null = null;
    statuses: { label: string; count: number; amount: string }[] = [];
    paymentsError = '';

    membersByRole: Pivot | null = null;
    membersByState: Pivot | null = null;
    membersError = '';

    private loadPayments$ = new Subject<void>();
    private loadMembers$ = new Subject<void>();

    constructor(private apiService: ApiService) {
        this.loadPayments$.pipe(
            switchMap(() => this.fetchPayments().pipe(
                catchError((error) => {
                    this.paymentsError = error.message || 'Failed to load the payment reports';
                    return EMPTY;
                })
            )),
            takeUntilDestroyed()
        ).subscribe(({ data }) => this.showPayments(data));

        this.loadMembers$.pipe(
            switchMap(() => this.apiService.get('/reports/members').pipe(
                catchError((error) => {
                    this.membersError = error.message || 'Failed to load the member reports';
                    return EMPTY;
                })
            )),
            takeUntilDestroyed()
        ).subscribe(({ data }) => this.showMembers(data));

        this.dates.valueChanges.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.loadPayments());

        this.loadPayments();
        this.loadMembers();
    }

    loadPayments(): void {
        this.revenue = null;
        this.paymentsError = '';
        this.loadPayments$.next();
    }

    loadMembers(): void {
        this.membersByRole = this.membersByState = null;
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

    private showPayments({ revenue, statuses }: PaymentsReport): void {
        this.revenue = [...new Set(revenue.map((item) => item.currency))].map((currency) => ({
            currency,
            table: pivot(
                revenue.filter((item) => item.currency === currency),
                ({ month }) => formatDate(`${month}-01`, 'MMM y', 'en-US'),
                ({ payment_type }) => formatPaymentType(payment_type),
                ({ amount }) => Number(amount)
            )
        }));
        this.statuses = statuses
            .map(({ status, currency, count, amount }) => ({
                label: capitalize(status), count, amount: formatMoney(Number(amount), currency)
            }))
            .sort((a, b) => b.count - a.count);
    }

    private showMembers({ by_role, by_state }: MembersReport): void {
        this.membersByRole = pivot(by_role, (r) => r.role, (r) => capitalize(r.status), (r) => r.count, ['Active', 'Inactive']);
        this.membersByRole.rows.sort((a, b) => ROLES.indexOf(a.label) - ROLES.indexOf(b.label));

        this.membersByState = pivot(by_state, (r) => r.state ?? NO_STATE, (r) => r.role, (r) => r.count, ROLES);
        this.membersByState.rows.sort((a, b) =>
            Number(a.label === NO_STATE) - Number(b.label === NO_STATE) || b.total - a.total);
    }

    private getDateParams(): HttpParams {
        // The API rejects empty values
        return new HttpParams({
            fromObject: Object.fromEntries(Object.entries(this.dates.getRawValue()).filter(([, value]) => value))
        });
    }
}
