import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { PaymentReportComponent } from './payment-report.component';

describe('PaymentReportComponent', () => {
    const list = `${environment.apiUrl}/payments/all`;
    const exportUrl = `${environment.apiUrl}/payments/export`;
    let http: HttpTestingController;
    let notify: jasmine.SpyObj<NotificationService>;
    let click: jasmine.Spy;

    const payment = { id: 'p1', amount: '25000.00', date: '2026-12-01', status: 'successful', payment_type: 'license_renewal' };
    const query = (url: string) => {
        const request = http.expectOne(r => r.url === url);
        const params = Object.fromEntries(request.request.params.keys().map(k => [k, request.request.params.get(k)]));
        return { request, params };
    };

    const render = (canExport = true) => {
        TestBed.overrideProvider(AuthService, { useValue: { can: () => canExport, getPaymentTypes: () => of({ data: { paymentTypes: [] } }) } });
        http = TestBed.inject(HttpTestingController);
        const fixture = TestBed.createComponent(PaymentReportComponent);
        fixture.detectChanges();
        const first = query(list);
        first.request.flush({ data: { payments: [payment], pagination: { total: 40, total_pages: 3 } } });
        fixture.detectChanges();
        return { fixture, page: fixture.componentInstance, params: first.params };
    };

    beforeEach(() => {
        click = spyOn(HTMLAnchorElement.prototype, 'click');
        notify = jasmine.createSpyObj('NotificationService', ['success', 'error']);
        TestBed.configureTestingModule({
            imports: [PaymentReportComponent],
            providers: [provideHttpClient(), provideHttpClientTesting(), { provide: NotificationService, useValue: notify }],
        });
    });

    it('sends no empty filters and exports without page or limit', () => {
        const { page, params } = render();
        expect(params).toEqual({ page: '1', limit: '15' });
        page.exportReport();
        const file = query(exportUrl);
        expect(file.params).toEqual({});
        file.request.flush(new Blob(['Date,Amount\r\n']));
        expect(click).toHaveBeenCalledTimes(1);
        expect(page.isExporting).toBeFalse();
    });

    it('uses the same filters for the list and the export', () => {
        const { page } = render();
        const filters = { payer_name: ' Ada & Sons ', start_date: '2026-01-01', end_date: '2026-06-30', payment_type: 'license_renewal' };
        const expected = { ...filters, payer_name: 'Ada & Sons', status: 'successful' };
        page.filterForm.patchValue(filters);
        page.filterByStatus('successful');
        const filtered = query(list);
        expect(filtered.params).toEqual({ ...expected, page: '1', limit: '15' });
        filtered.request.flush({ data: { payments: [payment], pagination: {} } });
        page.exportReport();
        expect(query(exportUrl).params).toEqual(expected);
    });

    it('saves nothing when the download fails', () => {
        const { page } = render();
        page.exportReport();
        query(exportUrl).request.error(new ProgressEvent('error'));
        expect(click).not.toHaveBeenCalled();
        expect(notify.error).toHaveBeenCalled();
        expect(page.isExporting).toBeFalse();
    });

    it('hides the export from view-only roles', () => {
        expect(render(false).fixture.nativeElement.textContent).not.toContain('Export CSV');
    });
});
