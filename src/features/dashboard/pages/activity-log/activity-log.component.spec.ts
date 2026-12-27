import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { describeActivity } from './activity-label';
import { ActivityLogComponent } from './activity-log.component';

describe('describeActivity', () => {
    const cases: [string, string, string][] = [
        ['POST', '/api/v1/auth/login', 'Log in'],
        ['PATCH', '/api/v1/auth/users/abc', 'Update member details'],
        ['PATCH', '/api/v1/auth/users/abc/role', 'Change role'],
        ['GET', '/api/v1/auth/users/', 'View members list'],
        ['GET', '/api/v1/payments/all', 'View payment report'],
        ['GET', '/api/v1/payments/abc', 'View payment'],
        ['GET', '/api/v1/exports/users/abc/download', 'Download member export'],
        ['PATCH', '/api/v1/notifications/read-all', 'Mark notifications as read'],
        ['GET', '/api/v1/states', 'Load states'],
        ['GET', '/wp-login.php', 'GET /wp-login.php'],
    ];
    cases.forEach(([method, path, label]) =>
        it(`${method} ${path} is "${label}"`, () => expect(describeActivity(method, path)).toBe(label)));
});

describe('ActivityLogComponent', () => {
    const url = `${environment.apiUrl}/activity`;
    let http: HttpTestingController;
    let fixture: ComponentFixture<ActivityLogComponent>;
    let getUsers: jasmine.Spy;

    const entry = (over = {}) => ({
        id: 'a1', user_id: 'u1', user_email: 'ada@example.test', user_full_name: 'Ada Obi', user_role: 'Superadmin',
        method: 'PATCH', path: '/api/v1/auth/users/x', query_params: null, request_body: { status: 'active' },
        status_code: 200, ip_address: '10.0.0.1', user_agent: 'Test', error_message: null,
        created_at: '2026-12-01T10:00:00.000Z', ...over
    });
    const answer = (activities = [entry()], totalPages = 3) => {
        const request = http.expectOne((r) => r.url === url);
        request.flush({ data: { activities, pagination: { page: 1, limit: 20, total: 50, totalPages } } });
        fixture.detectChanges();
        const params = request.request.params;
        return Object.fromEntries(params.keys().map((key) => [key, params.get(key)]));
    };
    const text = () => (fixture.nativeElement as HTMLElement).textContent!;

    beforeEach(() => {
        getUsers = jasmine.createSpy('getUsers').and.returnValue(of({ data: { users: [{ id: 'u2', full_name: 'Bola' }] } }));
        TestBed.configureTestingModule({
            imports: [ActivityLogComponent],
            providers: [
                provideHttpClient(), provideHttpClientTesting(),
                { provide: AuthService, useValue: { getUsers } },
                { provide: NotificationService, useValue: { error: () => { } } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(ActivityLogComponent);
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    it('hides page views by default, sends no empty filters, and shows failed and logged-out requests as such', () => {
        const params = answer([
            entry(),
            entry({ id: 'a2', user_id: null, path: '/api/v1/auth/login', method: 'POST', status_code: 401, error_message: 'Invalid credentials' }),
        ]);
        expect(params).toEqual({ page: '1', limit: '20', only_changes: 'true' });
        const rows = [...fixture.nativeElement.querySelectorAll('tbody tr')].map((row) => row.textContent);
        expect(rows[0]).toMatch(/Ada Obi.*Superadmin.*Update member details.*Success/s);
        expect(rows[1]).toMatch(/Not logged in.*Log in.*Failed.*Invalid credentials/s);
    });

    it('sends every filter, covers whole local days and goes back to page 1', fakeAsync(() => {
        answer();
        const page = fixture.componentInstance;
        page.load(2);
        expect(answer()['page']).toBe('2');

        const type = page.activityTypes.findIndex(({ label }) => label === 'Role changes');
        page.filters.setValue({ type, from: '2026-12-01', to: '2026-12-01', onlyChanges: true, onlyErrors: true });
        tick(300);
        expect(answer()).toEqual({
            page: '1', limit: '20', method: 'PATCH', path: '/role', only_changes: 'true', only_errors: 'true',
            from: new Date(2026, 11, 1).toISOString(),
            to: new Date(2026, 11, 1, 23, 59, 59, 999).toISOString(),
        });
    }));

    it('can show page views, and never hides the payment report exports that were asked for', fakeAsync(() => {
        answer();
        const page = fixture.componentInstance;
        page.filters.patchValue({ type: page.activityTypes.findIndex(({ label }) => label === 'Payment report exports') });
        tick(300);
        expect(answer()).toEqual({ page: '1', limit: '20', method: 'GET', path: '/payments/export' });
        page.filters.patchValue({ type: 0, onlyChanges: false });
        tick(300);
        expect(answer()).toEqual({ page: '1', limit: '20' });
    }));

    it('finds a person, filters by them and clears', fakeAsync(() => {
        answer();
        const page = fixture.componentInstance;
        page.personSearch.setValue(' bola ');
        tick(400);
        expect(getUsers).toHaveBeenCalledOnceWith({ search: 'bola', limit: 10 });
        page.selectPerson(page.people![0].id, 'Bola');
        expect(answer()['user_id']).toBe('u2');
        tick(400);
        expect(page.people).toBeNull();
        page.clearPerson();
        expect(answer()['user_id']).toBeUndefined();
    }));

    it('ignores a slow answer to an older request', () => {
        const older = http.expectOne((r) => r.url === url);
        fixture.componentInstance.load(2);
        expect(older.cancelled).toBeTrue();
        expect(answer()['page']).toBe('2');
    });

    it('shows an error with a retry instead of an empty list', () => {
        http.expectOne((r) => r.url === url).flush({}, { status: 500, statusText: 'Error' });
        fixture.detectChanges();
        expect(text()).toContain('Try again');
        expect(text()).not.toContain('No activity matches');
        fixture.componentInstance.load();
        answer([]);
        expect(text()).toContain('No activity matches');
    });
});
