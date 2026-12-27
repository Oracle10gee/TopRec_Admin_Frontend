import { Injectable } from '@angular/core';
import { Observable, forkJoin, from, of, throwError, timer } from 'rxjs';
import { concatMap, map, switchMap, tap, toArray } from 'rxjs/operators';
import { ApiService } from './api.service';

interface ExportFile {
    count: number;
    file: Blob | null; // null when nothing matched
}

/**
 * Exports every user matching the filters (not just the visible page) as one CSV.
 * The backend builds the file in a background job, so this queues the job,
 * polls until it is done, downloads the file, then deletes the server's copy.
 */
@Injectable({ providedIn: 'root' })
export class UserExportService {
    // Delays grow to 10s because the API allows only 100 requests per 15 minutes per IP
    private readonly MAX_DELAY_MS = 10000;
    private readonly MAX_POLLS = 20; // about 3 minutes

    constructor(private apiService: ApiService) { }

    /**
     * Emits the number of exported records once the download starts.
     * Emits 0, without downloading, when nothing matches.
     */
    exportUsers(role: string, listFilters: any): Observable<number> {
        return this.runExport(role, listFilters).pipe(
            map(({ count, file }) => {
                if (file) this.save(file, `${role.toLowerCase().replace(/\s+/g, '-')}s`);
                return count;
            })
        );
    }

    /**
     * Exports all members and firms, unfiltered, as one CSV.
     * One job per account type, because the API filters by a single role and
     * leaving the role out would also export staff accounts.
     */
    exportMembersAndFirms(): Observable<number> {
        return from(['Member', 'Consulting Firm', 'Practice Firm']).pipe(
            concatMap((role) => this.runExport(role, {})),
            toArray(),
            switchMap((results) => {
                const files = results.flatMap(({ file }) => file ? [file] : []);
                if (!files.length) return of(0);
                return forkJoin(files.map((file) => file.text())).pipe(
                    map((texts) => {
                        // Keep the header row from the first file only
                        const rows = texts.map((text, i) => i ? text.slice(text.indexOf('\n') + 1) : text);
                        // Blob.text() drops the byte order mark Excel needs to read accented names
                        this.save(new Blob(['\ufeff', ...rows], { type: 'text/csv;charset=utf-8;' }), 'members-and-firms');
                        return results.reduce((sum, { count }) => sum + count, 0);
                    })
                );
            })
        );
    }

    private runExport(role: string, listFilters: any): Observable<ExportFile> {
        return this.apiService.post('/exports/users', { filters: this.toExportFilters(role, listFilters) }).pipe(
            switchMap((response) => this.waitForJob(response.data.job_id)),
            switchMap((job) => {
                if (!job.total_rows) {
                    this.deleteServerCopy(job.id);
                    return of({ count: 0, file: null });
                }
                return this.apiService.get(`/exports/users/${job.id}/download`, { responseType: 'blob' }).pipe(
                    tap(() => this.deleteServerCopy(job.id)),
                    map((file: Blob) => ({ count: job.total_rows, file }))
                );
            })
        );
    }

    /** The file holds personal data. Runs on its own, so a failure never affects the download. */
    private deleteServerCopy(jobId: string): void {
        this.apiService.delete(`/exports/users/${jobId}`).subscribe({
            error: (error) => console.error('Failed to delete the export file from the server:', error)
        });
    }

    private waitForJob(jobId: string, poll = 0): Observable<any> {
        if (poll >= this.MAX_POLLS) {
            return throwError(() => new Error('The export is taking too long. Please try again later.'));
        }
        return timer(Math.min(1000 * 2 ** poll, this.MAX_DELAY_MS)).pipe(
            switchMap(() => this.apiService.get(`/exports/users/${jobId}`)),
            switchMap(({ data: job }) => {
                if (job.status === 'COMPLETED') return of(job);
                if (job.status === 'PENDING' || job.status === 'PROCESSING') return this.waitForJob(jobId, poll + 1);
                return throwError(() => new Error('The export could not be generated. Please try again.'));
            })
        );
    }

    /** Map the list's filter form to the export API, which rejects empty values */
    private toExportFilters(role: string, listFilters: any): Record<string, string> {
        const { searchTerm, status, ...rest } = listFilters;
        const filters = { role, search: searchTerm, status: status?.toLowerCase(), ...rest };
        return Object.fromEntries(
            Object.entries(filters)
                .map(([key, value]) => [key, String(value ?? '').trim()])
                .filter(([, value]) => value)
        );
    }

    private save(file: Blob, name: string): void {
        const url = window.URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${name}-${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
        window.URL.revokeObjectURL(url);
    }
}
