import { Component, OnInit, Input, Output, EventEmitter, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { debounceTime } from 'rxjs/operators';
import { AuthService } from '../../../../../../core/services/auth.service';
import { NotificationService } from '../../../../../../core/services/notification.service';
import { UserExportService } from '../../../../../../core/services/user-export.service';
import { State } from '../../../../../../core/models/auth.model';
import { ConfirmDialogComponent } from '../../../../../../shared/components/confirm-dialog/confirm-dialog.component';

interface Member {
    id: string;
    name: string;
    mobile: string;
    email: string;
    membership_number: string;
    status: 'Active' | 'Inactive';
    role?: string;
    gender?: string;
    state_of_practice?: string;
    registration_date?: string;
    address?: string;
    current_financial_status?: string | null;
}

@Component({
    standalone: true,
    selector: 'app-members-list',
    imports: [CommonModule, ReactiveFormsModule, ConfirmDialogComponent],
    templateUrl: './members-list.component.html',
    styleUrls: ['./members-list.component.scss']
})
export class MembersListComponent implements OnInit, OnChanges {
    @Input() role: string = 'Member';
    @Output() countChange = new EventEmitter<number>();

    filterForm!: FormGroup;
    editForm!: FormGroup;
    addForm!: FormGroup;
    members: Member[] = [];
    filteredMembers: Member[] = [];
    isLoading = false;
    errorMessage = '';

    // Modal states
    showViewModal = false;
    showEditModal = false;
    selectedMember: Member | null = null;
    isSubmitting = false;

    // Edit modal role tracking (for conditional gender field)
    selectedEditRole = '';

    // Add Member modal (Superadmin and Executive Admin)
    canManage = false;
    canExport = false;
    showAddModal = false;
    isAddSubmitting = false;
    selectedAddRole = '';
    showAddPassword = false;
    showAddConfirmPassword = false;

    // Export
    isExporting = false;

    // Filter panel
    showFilterPanel = false;
    states: State[] = [];

    // Confirm dialog
    showConfirmDialog = false;
    isDeleting = false;
    memberToDelete: Member | null = null;

    // Pagination
    currentPage = 1;
    pageSize = 10;
    totalCount = 0;

    constructor(
        private fb: FormBuilder,
        private authService: AuthService,
        private notificationService: NotificationService,
        private userExportService: UserExportService
    ) { }

    ngOnInit(): void {
        this.canManage = this.authService.can('members.write');
        this.canExport = this.authService.can('members.export');
        this.initializeForm();
        this.loadMembers();
        this.loadStates();
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (changes['role'] && !changes['role'].firstChange) {
            this.currentPage = 1;
            this.loadMembers();
        }
    }

    private initializeForm(): void {
        this.filterForm = this.fb.group({
            searchTerm: [''],
            status: [''],
            full_name: [''],
            phone_number: [''],
            membership_number: [''],
            gender: [''],
            state_of_practice: ['']
        });

        this.editForm = this.fb.group({
            role: ['', Validators.required],
            full_name: ['', [Validators.required, Validators.minLength(3)]],
            email: ['', [Validators.required, Validators.email]],
            phone_number: ['', Validators.required],
            membership_number: ['', Validators.required],
            gender: [''],
            state_of_practice: [''],
            registration_date: [''],
            address: [''],
            current_financial_status: [null, Validators.min(0)],
            status: ['']
        });

        this.addForm = this.fb.group({
            role: ['', Validators.required],
            full_name: ['', [Validators.required, Validators.minLength(3)]],
            membership_number: ['', Validators.required],
            gender: [''],
            state_of_practice: ['', Validators.required],
            registration_date: ['', Validators.required],
            address: ['', [Validators.required, Validators.minLength(5)]],
            phone_number: ['', [Validators.required, Validators.pattern(/^[0-9]{10,15}$/)]],
            email: ['', [Validators.required, Validators.email]],
            password: ['', [Validators.required, Validators.minLength(6)]],
            confirm_password: ['', Validators.required]
        }, { validators: [this.passwordMatchValidator] });

        // Watch role changes in addForm to update field visibility and validators
        this.addForm.get('role')?.valueChanges.subscribe(role => {
            this.selectedAddRole = role;
            this.updateAddGenderValidation(role);

            if (role === 'Consulting Firm' || role === 'Practice Firm') {
                this.addForm.get('gender')?.setValue('prefer_not_to_say', { emitEvent: false });
            }
        });

        this.filterForm.get('searchTerm')?.valueChanges
            .pipe(debounceTime(400))
            .subscribe(() => {
                this.currentPage = 1;
                this.loadMembers();
            });

        this.filterForm.get('status')?.valueChanges.subscribe(() => {
            this.currentPage = 1;
            this.loadMembers();
        });
    }

    private updateAddGenderValidation(role: string): void {
        const ctrl = this.addForm.get('gender');
        if (role === 'Member') {
            ctrl?.setValidators([Validators.required]);
        } else {
            ctrl?.setValidators([]);
            ctrl?.reset();
        }
        ctrl?.updateValueAndValidity();
    }

    private loadStates(): void {
        this.authService.getStates().subscribe({
            next: (response) => {
                this.states = response?.data?.states || [];
            },
            error: (error) => {
                console.error('Failed to load states:', error);
            }
        });
    }

    /**
     * Load members from API
     */
    private loadMembers(): void {
        this.isLoading = true;
        this.errorMessage = '';

        const fv = this.filterForm.value;
        const params = {
            page: this.currentPage,
            limit: this.pageSize,
            role: this.role,
            search: fv.searchTerm || '',
            status: fv.status || '',
            full_name: fv.full_name || '',
            phone_number: fv.phone_number || '',
            membership_number: fv.membership_number || '',
            gender: fv.gender || '',
            state_of_practice: fv.state_of_practice || ''
        };

        this.authService.getUsers(params).subscribe({
            next: (response) => {
                console.log('Users response:', response);

                if (response.data?.users && Array.isArray(response.data.users)) {
                    this.members = response.data.users.map((user: any) => ({
                        id: user.id || '',
                        name: user.full_name || '',
                        mobile: user.phone_number || '',
                        email: user.email || '',
                        membership_number: user.membership_number || '',
                        status: user.status === 'active' ? 'Active' : 'Inactive',
                        role: user.role,
                        gender: user.gender || '',
                        state_of_practice: user.state_of_practice || '',
                        registration_date: user.registration_date ? user.registration_date.split('T')[0] : '',
                        address: user.address || '',
                        current_financial_status: user.current_financial_status
                    }));
                    this.totalCount = response.data?.pagination?.total || this.members.length;
                } else if (response.data && Array.isArray(response.data)) {
                    this.members = response.data.map((user: any) => ({
                        id: user.id || user.membership_number || '',
                        name: user.full_name || user.name || '',
                        mobile: user.phone_number || user.mobile || '',
                        email: user.email || '',
                        membership_number: user.membership_number || '',
                        status: user.status === 'active' || user.status === 'Active' ? 'Active' : 'Inactive',
                        role: user.role,
                        gender: user.gender || '',
                        state_of_practice: user.state_of_practice || '',
                        registration_date: user.registration_date ? user.registration_date.split('T')[0] : '',
                        address: user.address || '',
                        current_financial_status: user.current_financial_status
                    }));
                    this.totalCount = response.meta?.total || this.members.length;
                }

                this.filteredMembers = [...this.members];
                this.isLoading = false;
                this.countChange.emit(this.totalCount);
            },
            error: (error) => {
                console.error('Error loading members:', error);
                this.errorMessage = error.message || 'Failed to load members. Please try again.';
                this.isLoading = false;
                this.loadMockData();
            }
        });
    }

    /**
     * Load mock data as fallback
     */
    private loadMockData(): void {
        const mockMembers: Member[] = [
            {
                id: 'RTP/2528',
                name: 'Ibrahim Peters Omituntun',
                mobile: '070 1234 5678',
                email: 'ibrahimpeters@gmail.com',
                membership_number: 'RTP/2528',
                status: 'Active',
                role: 'Member'
            },
            {
                id: 'RTP/2529',
                name: 'Aisha Mohammed Bello',
                mobile: '080 2345 6789',
                email: 'aisha.mohammed@toprecng.org',
                membership_number: 'RTP/2529',
                status: 'Active',
                role: 'Member'
            },
            {
                id: 'RTP/2530',
                name: 'Chinedu Okeke Francis',
                mobile: '090 3456 7890',
                email: 'chinedu.okeke@gmail.com',
                membership_number: 'RTP/2530',
                status: 'Inactive',
                role: 'Member'
            },
            {
                id: 'RTP/2531',
                name: 'Fatima Abdullahi Yusuf',
                mobile: '070 4567 8901',
                email: 'fatima.abdullahi@toprecng.org',
                membership_number: 'RTP/2531',
                status: 'Active',
                role: 'Member'
            }
        ];

        this.members = mockMembers.filter(m => m.role === this.role);
        this.filteredMembers = [...this.members];
        this.totalCount = this.members.length;
    }

    // ── Filter Panel ──────────────────────────────────────────────────────────

    get activeFilterCount(): number {
        const fv = this.filterForm.value;
        return [fv.full_name, fv.phone_number, fv.membership_number, fv.gender, fv.state_of_practice]
            .filter(v => !!v).length;
    }

    openFilter(): void {
        this.showFilterPanel = true;
    }

    closeFilter(): void {
        this.showFilterPanel = false;
    }

    applyFilter(): void {
        this.currentPage = 1;
        this.loadMembers();
        this.closeFilter();
    }

    clearFilters(): void {
        this.filterForm.patchValue({
            full_name: '',
            phone_number: '',
            membership_number: '',
            gender: '',
            state_of_practice: ''
        });
        this.currentPage = 1;
        this.loadMembers();
        this.closeFilter();
    }

    // ── Add Member (Superadmin and Executive Admin) ──────────────────────────────────────────

    isAddGenderVisible(): boolean {
        return this.selectedAddRole === 'Member';
    }

    openAddModal(): void {
        this.addForm.reset();
        this.selectedAddRole = '';
        this.showAddPassword = false;
        this.showAddConfirmPassword = false;
        this.showAddModal = true;
    }

    closeAddModal(): void {
        this.showAddModal = false;
        this.addForm.reset();
        this.selectedAddRole = '';
        this.showAddPassword = false;
        this.showAddConfirmPassword = false;
    }

    toggleAddPasswordVisibility(): void {
        this.showAddPassword = !this.showAddPassword;
    }

    toggleAddConfirmPasswordVisibility(): void {
        this.showAddConfirmPassword = !this.showAddConfirmPassword;
    }

    saveNewMember(): void {
        if (!this.addForm.valid) {
            this.addForm.markAllAsTouched();
            return;
        }

        this.isAddSubmitting = true;
        this.authService.createUser(this.addForm.value).subscribe({
            next: () => {
                this.isAddSubmitting = false;
                this.notificationService.success('Member created successfully');
                this.closeAddModal();
                this.loadMembers();
            },
            error: (error) => {
                this.isAddSubmitting = false;
                this.notificationService.error(error.message || 'Failed to create member');
            }
        });
    }

    /** Cross-field validator: passwords must match */
    private passwordMatchValidator(group: FormGroup): { [key: string]: any } | null {
        const password = group.get('password')?.value;
        const confirmPassword = group.get('confirm_password')?.value;
        if (password && confirmPassword && password !== confirmPassword) {
            return { passwordMismatch: true };
        }
        return null;
    }

    // ── Confirm Dialog ────────────────────────────────────────────────────────

    deleteMember(member: Member): void {
        this.memberToDelete = member;
        this.showConfirmDialog = true;
    }

    onDeleteConfirmed(): void {
        if (!this.memberToDelete) return;
        this.isDeleting = true;

        this.authService.deleteUser(this.memberToDelete.id).subscribe({
            next: () => {
                this.isDeleting = false;
                this.notificationService.success('Member deleted successfully');
                this.filteredMembers = this.filteredMembers.filter(m => m.id !== this.memberToDelete!.id);
                this.members = this.members.filter(m => m.id !== this.memberToDelete!.id);
                this.showConfirmDialog = false;
                this.memberToDelete = null;
            },
            error: (error) => {
                this.isDeleting = false;
                const errorMsg = error.error?.message || 'Failed to delete member';
                this.notificationService.error(errorMsg);
                this.showConfirmDialog = false;
                this.memberToDelete = null;
            }
        });
    }

    onDeleteCancelled(): void {
        this.showConfirmDialog = false;
        this.memberToDelete = null;
    }

    // ── Pagination ────────────────────────────────────────────────────────────

    get totalPages(): number {
        return Math.ceil(this.totalCount / this.pageSize);
    }

    get pageEnd(): number {
        return Math.min(this.currentPage * this.pageSize, this.totalCount);
    }

    get visiblePages(): number[] {
        const total = this.totalPages;
        const current = this.currentPage;
        const pages: number[] = [];
        const start = Math.max(1, current - 2);
        const end = Math.min(total, current + 2);
        for (let i = start; i <= end; i++) pages.push(i);
        return pages;
    }

    nextPage(): void {
        if (this.currentPage < this.totalPages) {
            this.currentPage++;
            this.loadMembers();
        }
    }

    previousPage(): void {
        if (this.currentPage > 1) {
            this.currentPage--;
            this.loadMembers();
        }
    }

    goToPage(page: number): void {
        if (page >= 1 && page <= this.totalPages && page !== this.currentPage) {
            this.currentPage = page;
            this.loadMembers();
        }
    }

    // ─────────────────────────────────────────────────────────────────────────

    getInitials(name: string): string {
        const parts = name.split(' ');
        if (parts.length >= 2) {
            return (parts[0][0] + parts[1][0]).toUpperCase();
        }
        return name.substring(0, 2).toUpperCase();
    }

    addNewMember(): void {
        console.log('Add new member');
    }

    importMembers(): void {
        console.log('Import members');
    }

    exportMembers(): void {
        this.isExporting = true;
        this.userExportService.exportUsers(this.role, this.filterForm.value).subscribe({
            next: (count) => {
                this.isExporting = false;
                if (count) {
                    this.notificationService.success(`${count} members exported successfully`);
                } else {
                    this.notificationService.error('No members to export');
                }
            },
            error: (error) => {
                this.isExporting = false;
                this.notificationService.error(error.message || 'Failed to export members. Please try again.');
            }
        });
    }

    /**
     * View member details
     */
    viewMember(member: Member): void {
        this.selectedMember = member;
        this.showViewModal = true;
    }

    closeViewModal(): void {
        this.showViewModal = false;
        this.selectedMember = null;
    }

    isEditGenderVisible(): boolean {
        return this.selectedEditRole === 'Member';
    }

    editMember(member: Member): void {
        this.selectedMember = member;
        this.selectedEditRole = member.role || '';
        this.editForm.patchValue({
            role: member.role || '',
            full_name: member.name,
            email: member.email,
            phone_number: member.mobile,
            membership_number: member.membership_number,
            gender: member.gender || '',
            state_of_practice: member.state_of_practice || '',
            registration_date: member.registration_date || '',
            address: member.address || '',
            // Some old accounts hold text here instead of an amount: leave those blank
            current_financial_status: isNaN(Number(member.current_financial_status)) ? null : Number(member.current_financial_status),
            status: member.status
        });
        // Update gender visibility based on role
        this.editForm.get('role')?.valueChanges.subscribe(role => {
            this.selectedEditRole = role;
        });
        this.showEditModal = true;
    }

    closeEditModal(): void {
        this.showEditModal = false;
        this.selectedMember = null;
        this.selectedEditRole = '';
        this.editForm.reset();
    }

    saveMember(): void {
        if (!this.editForm.valid || !this.selectedMember) {
            this.editForm.markAllAsTouched();
            return;
        }

        this.isSubmitting = true;
        const fv = this.editForm.value;
        const updates: any = {
            role: fv.role,
            full_name: fv.full_name,
            email: fv.email,
            phone_number: fv.phone_number,
            membership_number: fv.membership_number,
            state_of_practice: fv.state_of_practice,
            address: fv.address,
            status: fv.status
        };
        if (fv.registration_date) updates.registration_date = fv.registration_date;
        if (fv.gender)            updates.gender = fv.gender;
        // Only when edited: a payment may have changed it since this list was loaded
        if (this.editForm.controls['current_financial_status'].dirty) {
            updates.current_financial_status = String(this.editForm.value.current_financial_status ?? 0);
        }

        this.authService.updateUser(this.selectedMember.id, updates).subscribe({
            next: () => {
                this.isSubmitting = false;
                this.notificationService.success('Member updated successfully');
                this.closeEditModal();
                this.loadMembers();
            },
            error: (error) => {
                this.isSubmitting = false;
                const errorMsg = error.error?.message || 'Failed to update member';
                this.notificationService.error(errorMsg);
            }
        });
    }
}
