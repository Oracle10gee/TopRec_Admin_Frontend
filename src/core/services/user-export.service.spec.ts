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

    const serverDelete = () => http.expectOne({ method: 'DELETE', url: `${base}/job-1` });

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
        http.expectNone({ method: 'DELETE', url: `${base}/job-1` });
        download.flush(new Blob(['ID\r\n']));
        serverDelete().flush({});
        expect(result).toBe(1247);
        expect(click).toHaveBeenCalledTimes(1);
        expect((click.calls.mostRecent().object as HTMLAnchorElement).download).toMatch(/^consulting-firms-\d{4}-\d\d-\d\d\.csv$/);
    }));

    it('still saves the file when the server copy cannot be deleted', fakeAsync(() => {
        start();
        tick(1000); status('COMPLETED', 5);
        http.expectOne(`${base}/job-1/download`).flush(new Blob(['ID\r\n']));
        serverDelete().flush({}, { status: 500, statusText: 'Error' });
        expect(result).toBe(5);
        expect(error).toBeUndefined();
        expect(click).toHaveBeenCalledTimes(1);
    }));

    it('keeps the server copy when the download fails', fakeAsync(() => {
        start();
        tick(1000); status('COMPLETED', 5);
        http.expectOne(`${base}/job-1/download`).flush(new Blob(), { status: 500, statusText: 'Error' });
        http.expectNone({ method: 'DELETE', url: `${base}/job-1` });
        expect(error).toBeDefined();
        expect(click).not.toHaveBeenCalled();
    }));

    it('sends the active filters and drops empty ones', fakeAsync(() => {
        const body = start('Member', { searchTerm: ' ada ', status: 'Active', full_name: '', gender: null, state_of_practice: 'state-1' });
        expect(body).toEqual({ filters: { role: 'Member', search: 'ada', status: 'active', state_of_practice: 'state-1' } });
        tick(1000); status('COMPLETED', 0);
        serverDelete().flush({});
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

    describe('exportMembersAndFirms', () => {
        const roles = ['Member', 'Consulting Firm', 'Practice Firm'];

        /** Answers the three jobs in order; a null file means no matches */
        const answer = (files: (string | null)[]) => files.forEach((csv, i) => {
            const request = http.expectOne(base);
            expect(request.request.body).toEqual({ filters: { role: roles[i] } });
            request.flush({ data: { job_id: 'job-1' } });
            tick(1000);
            status('COMPLETED', csv ? csv.trim().split('\r\n').length - 1 : 0);
            if (csv) http.expectOne(`${base}/job-1/download`).flush(new Blob(['\ufeff' + csv]));
            serverDelete().flush({});
        });

        const run = () => new Promise<number>((resolve, reject) =>
            service.exportMembersAndFirms().subscribe({ next: resolve, error: reject }));

        it('joins all account types under one header', async () => {
            const saved = spyOn(URL, 'createObjectURL').and.returnValue('blob:test');
            let done!: Promise<number>;
            fakeAsync(() => {
                done = run();
                answer(['ID,Name\r\n1,Adé\r\n2,Bola\r\n', null, 'ID,Name\r\n3,Acme\r\n']);
            })();
            expect(await done).toBe(3);
            const bytes = new Uint8Array(await (saved.calls.mostRecent().args[0] as Blob).arrayBuffer());
            expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
            expect(new TextDecoder().decode(bytes)).toBe('ID,Name\r\n1,Adé\r\n2,Bola\r\n3,Acme\r\n');
            expect(click).toHaveBeenCalledTimes(1);
        });

        it('downloads nothing if one of the exports fails', fakeAsync(() => {
            service.exportMembersAndFirms().subscribe({ error: e => (error = e) });
            answer(['ID,Name\r\n1,Ada\r\n']);
            http.expectOne(base).flush({ data: { job_id: 'job-1' } });
            tick(1000); status('FAILED');
            expect(error).toBeDefined();
            expect(click).not.toHaveBeenCalled();
        }));
    });
});
