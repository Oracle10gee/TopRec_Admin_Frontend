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

    const showTables = () => {
        fixture.componentInstance.showRevenueTable = fixture.componentInstance.showStateTable = true;
        fixture.detectChanges();
    };

    it('totals revenue by month and type, in a chart and a table', () => {
        expect(answer(paymentsUrl, payments)).toEqual({ start_date: `${new Date().getFullYear()}-01-01` });
        answer(membersUrl, members);
        const columns = [...fixture.nativeElement.querySelectorAll('app-column-chart [role=img]')];
        expect(columns.map((column) => column.getAttribute('aria-label'))).toEqual([
            'Dec 2025: ₦50,000.00. License Renewal ₦50,000.00, Late Renewal Fee ₦0.00',
            'Jan 2026: ₦30,000.50. License Renewal ₦25,000.50, Late Renewal Fee ₦5,000.00',
        ]);
        showTables();
        expect(tables()[0]).toEqual([
            ['Month', 'License Renewal', 'Late Renewal Fee', 'Total'],
            ['Dec 2025', '₦50,000.00', '₦0.00', '₦50,000.00'],
            ['Jan 2026', '₦25,000.50', '₦5,000.00', '₦30,000.50'],
            ['Total', '₦75,000.50', '₦5,000.00', '₦80,000.50'],
        ]);
    });

    it('shows the details of the month being pointed at', () => {
        answer(paymentsUrl, payments);
        answer(membersUrl, members);
        const january = fixture.nativeElement.querySelectorAll('app-column-chart [role=img]')[1];
        const chart = () => fixture.nativeElement.querySelector('app-column-chart').textContent;
        january.dispatchEvent(new Event('mouseenter'));
        fixture.detectChanges();
        expect(chart()).toContain('₦30,000.50');
        january.dispatchEvent(new Event('mouseleave'));
        fixture.detectChanges();
        expect(chart()).not.toContain('₦30,000.50');
    });

    it('shows the headline numbers and each status', () => {
        answer(paymentsUrl, payments);
        answer(membersUrl, members);
        expect(text()).toMatch(/Successful payments\s*4\s*out of 5 started/);
        expect(text()).toMatch(/Success rate\s*80%/);
        expect(text()).toMatch(/Failed\s*1\s*\(20%\) · ₦25,000\.00/);
    });

    it('includes months without payments, across a year end', () => {
        const [first] = payments.revenue;
        answer(paymentsUrl, { ...payments, revenue: [{ ...first, month: '2025-11' }, { ...first, month: '2026-02' }] });
        answer(membersUrl, members);
        expect(fixture.componentInstance.payments!.revenue[0].table.rows.map((row) => [row.label, row.total])).toEqual([
            ['Nov 2025', 50000], ['Dec 2025', 0], ['Jan 2026', 0], ['Feb 2026', 50000],
        ]);
    });

    it('keeps a colour per payment type and groups the extra types as Other', () => {
        const colorsFor = (types: string[]) => {
            const revenue = types.map((payment_type) => ({ ...payments.revenue[0], payment_type }));
            fixture.componentInstance.loadPayments();
            answer(paymentsUrl, { ...payments, revenue });
            const { table, colors } = fixture.componentInstance.payments!.revenue[0];
            return Object.fromEntries(table.columns.map((name, i) => [name, colors[i]]));
        };
        answer(paymentsUrl, payments);
        answer(membersUrl, members);
        const all = colorsFor(['license_renewal', 'late_fee', 'a_fee', 'b_fee', 'c_fee', 'd_fee']);
        expect(Object.keys(all)).toEqual(['License Renewal', 'Late Renewal Fee', 'A Fee', 'B Fee', 'Other']);
        expect(new Set(Object.values(all)).size).toBe(5);
        expect(colorsFor(['late_fee'])['Late Renewal Fee']).toBe(all['Late Renewal Fee']);
        expect(fixture.componentInstance.payments!.revenue[0].table.total).toBe(50000);
    });

    it('counts members by type and by state, largest state first and unset last', () => {
        answer(paymentsUrl, payments);
        answer(membersUrl, members);
        showTables();
        const [, byRole, byState] = tables();
        expect(byRole).toEqual([
            ['Type', 'Active', 'Inactive', 'Total'],
            ['Member', '900', '100', '1,000'],
            ['Practice Firm', '5', '0', '5'],
            ['Total', '905', '100', '1,005'],
        ]);
        expect(byState.slice(1).map((row) => [row[0], row[4]])).toEqual([
            ['Lagos', '205'], ['Kano', '100'], ['Not set', '700'], ['Total', '1,005'],
        ]);
    });

    it('leaves unset states out of the chart and says so', () => {
        answer(paymentsUrl, payments);
        answer(membersUrl, members);
        expect(fixture.componentInstance.members!.topStates.map(({ label, width }) => [label, Math.round(width)]))
            .toEqual([['Lagos', 100], ['Kano', 49]]);
        expect(text()).toContain('700 accounts have no state of practice set');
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
        const [naira, usd] = fixture.componentInstance.payments!.revenue;
        expect(naira.format(naira.table.total)).toBe('₦80,000.50');
        expect(usd.format(usd.table.total)).toMatch(/\$10\.00$/);
        expect(fixture.nativeElement.querySelectorAll('app-column-chart').length).toBe(2);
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
        expect(text()).toContain('Accounts by type');
        expect(text()).not.toContain('Revenue by month');
        expect(text()).toContain('Try again');
        fixture.componentInstance.loadPayments();
        answer(paymentsUrl, payments);
        expect(text()).toContain('Revenue by month');
        expect(text()).not.toContain('Try again');
    });
});
