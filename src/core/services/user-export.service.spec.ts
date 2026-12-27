import { TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { UserExportService } from './user-export.service';

describe('UserExportService', () => {
    const base = `${environment.apiUrl}/exports/users`;
    let service: UserExportService;
    let http: HttpTestingController;
    let click: jasmine.Spy;
    let result: number | undefined;
    let error: Error | undefined;

    const start = (role = 'Consulting Firm', filters = {}) => {
        service.exportUsers(role, filters).subscribe({ next: r => (result = r), error: e => (error = e) });
        const request = http.expectOne(base);
        request.flush({ data: { job_id: 'job-1', status: 'PENDING' } });
        return request.request.body;
    };
    const status = (state: string, total_rows = 0) =>
        http.expectOne(`${base}/job-1`).flush({ data: { id: 'job-1', status: state, total_rows } });

    beforeEach(() => {
        result = error = undefined;
        click = spyOn(HTMLAnchorElement.prototype, 'click');
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        service = TestBed.inject(UserExportService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('waits for the job, then downloads one file with every record', fakeAsync(() => {
        start();
        tick(1000); status('PROCESSING');
        tick(2000); status('COMPLETED', 1247);
        const download = http.expectOne(`${base}/job-1/download`);
        expect(download.request.responseType).toBe('blob');
        download.flush(new Blob(['ID\r\n']));
        expect(result).toBe(1247);
        expect(click).toHaveBeenCalledTimes(1);
        expect((click.calls.mostRecent().object as HTMLAnchorElement).download).toMatch(/^consulting-firms-\d{4}-\d\d-\d\d\.csv$/);
    }));

    it('sends the active filters and drops empty ones', fakeAsync(() => {
        const body = start('Member', { searchTerm: ' ada ', status: 'Active', full_name: '', gender: null, state_of_practice: 'state-1' });
        expect(body).toEqual({ filters: { role: 'Member', search: 'ada', status: 'active', state_of_practice: 'state-1' } });
        tick(1000); status('COMPLETED', 0);
        expect(result).toBe(0);
        expect(click).not.toHaveBeenCalled();
    }));

    it('reports a failed job', fakeAsync(() => {
        start();
        tick(1000); status('FAILED');
        expect(error?.message).toContain('could not be generated');
    }));

    it('gives up after a bounded number of polls', fakeAsync(() => {
        start();
        let polls = 0;
        while (!error && polls < 50) { tick(10000); status('PENDING'); polls++; }
        expect(polls).toBe(20);
        expect(error?.message).toContain('taking too long');
        discardPeriodicTasks();
    }));
});
