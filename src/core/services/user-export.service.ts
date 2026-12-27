import { Injectable } from '@angular/core';
import { Observable, of, throwError, timer } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { ApiService } from './api.service';

/**
 * Exports every user matching the filters (not just the visible page) as one CSV.
 * The backend builds the file in a background job, so this queues the job,
 * polls until it is done, then downloads the file.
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
        return this.apiService.post('/exports/users', { filters: this.toExportFilters(role, listFilters) }).pipe(
            switchMap((response) => this.waitForJob(response.data.job_id)),
            switchMap((job) => {
                if (!job.total_rows) return of(0);
                return this.apiService.get(`/exports/users/${job.id}/download`, { responseType: 'blob' }).pipe(
                    map((file: Blob) => {
                        this.save(file, role);
                        return job.total_rows as number;
                    })
                );
            })
        );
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

    private save(file: Blob, role: string): void {
        const url = window.URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${role.toLowerCase().replace(/\s+/g, '-')}s-${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
        window.URL.revokeObjectURL(url);
    }
}
