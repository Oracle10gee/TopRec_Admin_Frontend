import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, Observable, forkJoin } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, startWith, switchMap } from 'rxjs/operators';
import { STAFF_ROLES } from '../../../../../../core/models/permission.model';
import { User } from '../../../../../../core/models/auth.model';
import { AuthService } from '../../../../../../core/services/auth.service';
import { NotificationService } from '../../../../../../core/services/notification.service';

interface RoleSummary {
    role: string;
    is_staff: boolean;
    user_count: number;
}

@Component({
    standalone: true,
    selector: 'app-roles-settings',
    imports: [CommonModule, ReactiveFormsModule],
    templateUrl: './roles-settings.component.html'
})
export class RolesSettingsComponent implements OnInit {
    readonly assignableRoles = ['Member', 'Consulting Firm', 'Practice Firm', ...STAFF_ROLES];
    readonly staffRoleNames = STAFF_ROLES;
    readonly descriptions: Record<string, string> = {
        'Superadmin': 'Manages members, firms, payments and settings.',
        'Executive Admin': 'Everything a Superadmin can do, plus the system activity log.',
        'Admin': 'Can only view members and the payment report.',
    };

    staffRoles: RoleSummary[] = [];
    users: User[] = [];
    search = new FormControl('', { nonNullable: true });
    isLoading = false;

    selectedUser: User | null = null;
    newRole = new FormControl('', { nonNullable: true });
    isSaving = false;

    showAddStaff = false;
    showPassword = false;
    staffForm = new FormGroup({
        full_name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\s*\S.+\S\s*$/)] }),
        email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
        phone_number: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[0-9]{10,15}$/)] }),
        role: new FormControl('Admin', { nonNullable: true }),
        password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(6)] }),
    });

    constructor(
        private authService: AuthService,
        private notificationService: NotificationService
    ) { }

    ngOnInit(): void {
        this.loadRoles();
        this.search.valueChanges.pipe(
            startWith(''),
            debounceTime(400),
            map((term) => term.trim()),
            distinctUntilChanged(),
            switchMap((term) => this.fetchUsers(term))
        ).subscribe((users) => this.showUsers(users));
    }

    isCurrentUser(user: User): boolean {
        return user.id === this.authService.getCurrentUserSync()?.id;
    }

    openChangeRole(user: User): void {
        this.selectedUser = user;
        this.newRole.setValue(user.role);
    }

    closeChangeRole(): void {
        this.selectedUser = null;
    }

    saveRole(): void {
        const user = this.selectedUser;
        const role = this.newRole.value;
        if (!user || role === user.role) return;

        this.isSaving = true;
        this.authService.assignRole(user.id, role).subscribe({
            next: () => {
                this.isSaving = false;
                this.closeChangeRole();
                this.notificationService.success(
                    `${user.full_name} is now ${role}. They need to log in again to see the change.`
                );
                this.loadRoles();
                this.fetchUsers(this.search.value.trim()).subscribe((users) => this.showUsers(users));
            },
            error: (error) => {
                this.isSaving = false;
                this.notificationService.error(error.message || 'Failed to change role. Please try again.');
            }
        });
    }

    openAddStaff(): void {
        this.staffForm.reset();
        this.showPassword = false;
        this.showAddStaff = true;
    }

    hasError(field: string): boolean {
        const control = this.staffForm.get(field);
        return !!control && control.invalid && control.touched;
    }

    saveStaff(): void {
        if (this.staffForm.invalid) {
            this.staffForm.markAllAsTouched();
            return;
        }
        if (this.isSaving) return;

        this.isSaving = true;
        const staff = this.staffForm.getRawValue();
        this.authService.createStaff({ ...staff, full_name: staff.full_name.trim() }).subscribe({
            next: () => {
                this.isSaving = false;
                this.showAddStaff = false;
                this.notificationService.success(`${staff.full_name.trim()} was added as ${staff.role}.`);
                this.loadRoles();
                this.fetchUsers(this.search.value.trim()).subscribe((users) => this.showUsers(users));
            },
            error: (error) => {
                this.isSaving = false;
                this.notificationService.error(error.message || 'Failed to add staff. Please try again.');
            }
        });
    }

    private loadRoles(): void {
        this.authService.getRoles().subscribe({
            next: (response) => {
                this.staffRoles = (response.data.roles as RoleSummary[]).filter(({ is_staff }) => is_staff);
            },
            error: (error) => this.notificationService.error(error.message || 'Failed to load roles')
        });
    }

    /** Matching users of any role, or every staff account when there is no search term */
    private fetchUsers(term: string): Observable<User[]> {
        this.isLoading = true;
        const request: Observable<User[]> = term
            ? this.authService.getUsers({ search: term, limit: 20 }).pipe(map((response) => response.data.users))
            : forkJoin(STAFF_ROLES.map((role) => this.authService.getUsers({ role, limit: 100 }))).pipe(
                map((responses) => responses.flatMap((response) => response.data.users))
            );

        return request.pipe(
            catchError((error) => {
                this.isLoading = false;
                this.notificationService.error(error.message || 'Failed to load users');
                return EMPTY;
            })
        );
    }

    private showUsers(users: User[]): void {
        this.users = users;
        this.isLoading = false;
    }
}
