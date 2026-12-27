import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../../environments/environment';
import { ReportsComponent } from './reports.component';

describe('ReportsComponent', () => {
    const paymentsUrl = `${environment.apiUrl}/reports/payments`;
    const membersUrl = `${environment.apiUrl}/reports/members`;
    let http: HttpTestingController;
    let fixture: ComponentFixture<ReportsComponent>;

    const payments = {
        revenue: [
            { month: '2025-12', payment_type: 'license_renewal', currency: 'NGN', count: 2, amount: '50000.00' },
            { month: '2026-01', payment_type: 'license_renewal', currency: 'NGN', count: 1, amount: '25000.50' },
            { month: '2026-01', payment_type: 'late_fee', currency: 'NGN', count: 1, amount: '5000.00' },
        ],
        statuses: [
            { status: 'failed', currency: 'NGN', count: 1, amount: '25000.00' },
            { status: 'successful', currency: 'NGN', count: 4, amount: '80000.50' },
        ],
    };
    const members = {
        by_role: [
            { role: 'Practice Firm', status: 'active', count: 5 },
            { role: 'Member', status: 'inactive', count: 100 },
            { role: 'Member', status: 'active', count: 900 },
        ],
        by_state: [
            { state: null, role: 'Member', count: 700 },
            { state: 'Kano', role: 'Member', count: 100 },
            { state: 'Lagos', role: 'Member', count: 200 },
            { state: 'Lagos', role: 'Practice Firm', count: 5 },
        ],
    };
    const answer = (url: string, data: unknown) => {
        const request = http.expectOne((r) => r.url === url);
        request.flush({ data });
        fixture.detectChanges();
        const params = request.request.params;
        return Object.fromEntries(params.keys().map((key) => [key, params.get(key)]));
    };
    const tables = () => [...fixture.nativeElement.querySelectorAll('table')].map((table: HTMLTableElement) =>
        Array.from(table.rows).map((row) => Array.from(row.cells).map((cell) => cell.textContent!.trim()).filter(Boolean)));
    const text = () => fixture.nativeElement.textContent;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [ReportsComponent],
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(ReportsComponent);
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    it('totals revenue by month and type, and lists payments by status', () => {
        expect(answer(paymentsUrl, payments)).toEqual({ start_date: `${new Date().getFullYear()}-01-01` });
        answer(membersUrl, members);
        const [revenue, statuses] = tables();
        expect(revenue).toEqual([
            ['Month', 'Late Renewal Fee', 'License Renewal', 'Total'],
            ['Dec 2025', '₦0.00', '₦50,000.00', '₦50,000.00'],
            ['Jan 2026', '₦5,000.00', '₦25,000.50', '₦30,000.50'],
            ['Total', '₦5,000.00', '₦75,000.50', '₦80,000.50'],
        ]);
        expect(statuses.slice(1)).toEqual([['Successful', '4', '₦80,000.50'], ['Failed', '1', '₦25,000.00']]);
    });

    it('counts members by type and by state, largest state first and unset last', () => {
        answer(paymentsUrl, payments);
        answer(membersUrl, members);
        const [, , byRole, byState] = tables();
        expect(byRole).toEqual([
            ['Account type', 'Active', 'Inactive', 'Total'],
            ['Member', '900', '100', '1,000'],
            ['Practice Firm', '5', '0', '5'],
            ['Total', '905', '100', '1,005'],
        ]);
        expect(byState.slice(1).map((row) => [row[0], row[4]])).toEqual([
            ['Lagos', '205'], ['Kano', '100'], ['Not set', '700'], ['Total', '1,005'],
        ]);
    });

    it('reloads only payments for new dates, without empty dates', fakeAsync(() => {
        answer(paymentsUrl, payments);
        answer(membersUrl, members);
        fixture.componentInstance.dates.setValue({ start_date: '', end_date: '2025-06-30' });
        tick(300);
        expect(answer(paymentsUrl, { revenue: [], statuses: [] })).toEqual({ end_date: '2025-06-30' });
        expect(text()).toContain('No payments in these dates');
    }));

    it('never adds different currencies together', () => {
        const dollars = { month: '2026-01', payment_type: 'late_fee', currency: 'USD', count: 1, amount: '10.00' };
        answer(paymentsUrl, { ...payments, revenue: [...payments.revenue, dollars] });
        answer(membersUrl, members);
        const [naira, usd] = tables();
        expect(naira.at(-1)!.at(-1)).toBe('₦80,000.50');
        expect(usd.at(-1)!.at(-1)).toMatch(/\$10\.00$/);
    });

    it('scales the bars without the unset states', () => {
        answer(paymentsUrl, payments);
        answer(membersUrl, members);
        const table = fixture.nativeElement.querySelectorAll('table')[3];
        const bars = [...table.querySelectorAll('tbody tr td:last-child div')].map((bar) => Math.round(parseFloat(bar.style.width)));
        expect(bars).toEqual([100, 49, 0]);
    });

    it('explains dates in the wrong order instead of asking the API', fakeAsync(() => {
        answer(paymentsUrl, payments);
        answer(membersUrl, members);
        fixture.componentInstance.dates.setValue({ start_date: '2026-02-01', end_date: '2026-01-01' });
        tick(300);
        fixture.detectChanges();
        http.expectNone((r) => r.url === paymentsUrl);
        expect(text()).toContain('must not be after');
    }));

    it('keeps one report when the other fails, and can retry', () => {
        http.expectOne((r) => r.url === paymentsUrl).flush({}, { status: 500, statusText: 'Error' });
        answer(membersUrl, members);
        expect(tables().length).toBe(2);
        expect(text()).toContain('Try again');
        fixture.componentInstance.loadPayments();
        answer(paymentsUrl, payments);
        expect(tables().length).toBe(4);
    });
});
