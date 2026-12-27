import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, of } from 'rxjs';
import { catchError, debounceTime, map, switchMap } from 'rxjs/operators';
import { User } from '../../../../core/models/auth.model';
import { ApiService } from '../../../../core/services/api.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { describeActivity } from './activity-label';

interface Activity {
    id: string;
    user_id: string | null;
    user_email: string | null;
    user_full_name: string | null;
    user_role: string | null;
    method: string;
    path: string;
    query_params: unknown;
    request_body: unknown;
    status_code: number;
    ip_address: string | null;
    user_agent: string | null;
    error_message: string | null;
    created_at: string;
}

@Component({
    standalone: true,
    selector: 'app-activity-log',
    imports: [CommonModule, ReactiveFormsModule],
    templateUrl: './activity-log.component.html'
})
export class ActivityLogComponent {
    readonly describe = describeActivity;
    readonly pageSize = 20;

    /** The API filters by one method and part of the path */
    readonly activityTypes: { label: string; method?: string; path?: string }[] = [
        { label: 'All activity' },
        { label: 'Logins', method: 'POST', path: '/auth/login' },
        { label: 'Sign-ups', method: 'POST', path: '/auth/register' },
        { label: 'Members added by staff', method: 'POST', path: '/auth/users' },
        { label: 'Staff added', method: 'POST', path: '/auth/staff' },
        { label: 'Member updates', method: 'PATCH', path: '/auth/users/' },
        { label: 'Role changes', method: 'PATCH', path: '/role' },
        { label: 'Deleted members', method: 'DELETE', path: '/auth/users/' },
        { label: 'Member exports', method: 'POST', path: '/exports/users' },
        { label: 'Payment report exports', method: 'GET', path: '/payments/export' },
        { label: 'Payments started', method: 'POST', path: '/payments/initiate' },
        { label: 'Password resets', path: '/password-reset/' },
    ];

    filters = new FormGroup({
        type: new FormControl(0, { nonNullable: true }),
        from: new FormControl('', { nonNullable: true }),
        to: new FormControl('', { nonNullable: true }),
        onlyChanges: new FormControl(true, { nonNullable: true }),
        onlyErrors: new FormControl(false, { nonNullable: true }),
    });

    personSearch = new FormControl('', { nonNullable: true });
    people: User[] | null = null;
    person: { id: string; name: string } | null = null;

    activities: Activity[] = [];
    openId: string | null = null;
    isLoading = false;
    errorMessage = '';
    currentPage = 1;
    totalPages = 0;
    total = 0;

    private load$ = new Subject<void>();

    constructor(
        private apiService: ApiService,
        private authService: AuthService,
        private notificationService: NotificationService
    ) {
        this.load$.pipe(
            switchMap(() => this.apiService.get('/activity', { params: this.getParams() }).pipe(
                catchError((error) => {
                    this.isLoading = false;
                    this.errorMessage = error.message || 'Failed to load the activity log';
                    return EMPTY;
                })
            )),
            takeUntilDestroyed()
        ).subscribe(({ data }) => {
            this.isLoading = false;
            this.activities = data.activities;
            this.total = data.pagination.total;
            this.totalPages = data.pagination.totalPages;
        });

        this.filters.valueChanges.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.load());

        this.personSearch.valueChanges.pipe(
            debounceTime(400),
            map((term) => term.trim()),
            switchMap((term) => term ? this.findPeople(term) : of(null)),
            takeUntilDestroyed()
        ).subscribe((people) => this.people = people);

        this.load();
    }

    load(page = 1): void {
        this.currentPage = page;
        this.isLoading = true;
        this.errorMessage = '';
        this.activities = [];
        this.openId = null;
        this.load$.next();
    }

    selectPerson(id: string, name: string): void {
        this.person = { id, name };
        this.personSearch.setValue('');
        this.people = null;
        this.load();
    }

    clearPerson(): void {
        this.person = null;
        this.load();
    }

    toggleDetails(id: string): void {
        this.openId = this.openId === id ? null : id;
    }

    private findPeople(term: string) {
        return this.authService.getUsers({ search: term, limit: 10 }).pipe(
            map((response) => response.data.users as User[]),
            catchError((error) => {
                this.notificationService.error(error.message || 'Failed to search people');
                return of(null);
            })
        );
    }

    private getParams(): HttpParams {
        const { type, from, to, onlyChanges, onlyErrors } = this.filters.getRawValue();
        const { method, path } = this.activityTypes[type];
        const params = {
            page: this.currentPage,
            limit: this.pageSize,
            method,
            path,
            user_id: this.person?.id,
            // Times are stored in UTC; the dates picked are whole days on this computer's clock
            from: from && new Date(`${from}T00:00:00`).toISOString(),
            to: to && new Date(`${to}T23:59:59.999`).toISOString(),
            // Payment report exports are GET requests, which this would hide
            only_changes: onlyChanges && method !== 'GET',
            only_errors: onlyErrors
        };
        // The API rejects empty values
        return new HttpParams({
            fromObject: Object.fromEntries(
                Object.entries(params).filter(([, value]) => value)
            ) as Record<string, string | number | boolean>
        });
    }
}
