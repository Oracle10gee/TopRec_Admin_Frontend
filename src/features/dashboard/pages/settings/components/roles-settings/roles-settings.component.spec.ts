import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../../../../core/services/auth.service';
import { NotificationService } from '../../../../../../core/services/notification.service';
import { RolesSettingsComponent } from './roles-settings.component';

describe('RolesSettingsComponent', () => {
    let auth: jasmine.SpyObj<AuthService>;
    let notify: jasmine.SpyObj<NotificationService>;

    const render = () => {
        const fixture = TestBed.createComponent(RolesSettingsComponent);
        fixture.detectChanges();
        tick(400);
        fixture.detectChanges();
        return fixture;
    };

    beforeEach(() => {
        auth = jasmine.createSpyObj('AuthService', ['getRoles', 'getUsers', 'assignRole', 'createStaff', 'getCurrentUserSync']);
        notify = jasmine.createSpyObj('NotificationService', ['success', 'error']);
        auth.getCurrentUserSync.and.returnValue({ id: 'me' } as any);
        auth.getRoles.and.returnValue(of({ data: { roles: [
            { role: 'Admin', is_staff: true, user_count: 2 }, { role: 'Member', is_staff: false, user_count: 900 },
        ] } }));
        auth.getUsers.and.callFake((params: any) => of({ data: { users:
            params.search ? [{ id: 'm1', full_name: 'Ada Obi', role: 'Member' }]
                : params.role === 'Superadmin' ? [{ id: 'me', full_name: 'Me', role: 'Superadmin' }] : [],
        } }));
        auth.assignRole.and.returnValue(of({}));
        TestBed.configureTestingModule({
            imports: [RolesSettingsComponent],
            providers: [{ provide: AuthService, useValue: auth }, { provide: NotificationService, useValue: notify }],
        });
    });

    it('lists staff, and does not offer to change your own role', fakeAsync(() => {
        const text = render().nativeElement.textContent;
        expect(text).toContain('Me');
        expect(text).not.toContain('Change role');
        expect(text).not.toContain('900');
    }));

    it('finds a user and changes their role', fakeAsync(() => {
        const fixture = render();
        const page = fixture.componentInstance;
        page.search.setValue('ada');
        tick(400);
        page.openChangeRole(page.users[0]);
        page.saveRole();
        expect(auth.assignRole).not.toHaveBeenCalled();
        page.newRole.setValue('Admin');
        page.saveRole();
        expect(auth.assignRole).toHaveBeenCalledOnceWith('m1', 'Admin');
        expect(page.selectedUser).toBeNull();
        expect(auth.getRoles).toHaveBeenCalledTimes(2);
    }));

    it('keeps the dialog open and shows the reason when it fails', fakeAsync(() => {
        const page = render().componentInstance;
        auth.assignRole.and.returnValue(throwError(() => new Error('Not allowed')));
        page.openChangeRole({ id: 'm1', role: 'Member' } as any);
        page.newRole.setValue('Admin');
        page.saveRole();
        expect(notify.error).toHaveBeenCalledWith('Not allowed');
        expect(page.selectedUser).not.toBeNull();
    }));

    it('keeps searching after a failed search', fakeAsync(() => {
        const page = render().componentInstance;
        auth.getUsers.and.returnValue(throwError(() => new Error('Offline')));
        page.search.setValue('x');
        tick(400);
        expect(page.isLoading).toBeFalse();
        auth.getUsers.and.returnValue(of({ data: { users: [{ id: 'm2', role: 'Member' }] } }));
        page.search.setValue('xy');
        tick(400);
        expect(page.users.length).toBe(1);
    }));

    describe('Add staff', () => {
        const staff = { full_name: 'Sam Staff', email: 'sam@example.com', phone_number: '08012345678', role: 'Executive Admin', password: 'secret123' };

        const open = () => {
            const fixture = render();
            const button = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button'))
                .find((el) => el.textContent?.trim() === 'Add staff')!;
            button.click();
            fixture.detectChanges();
            return fixture;
        };

        it('creates the account, then reloads the roles and the list', fakeAsync(() => {
            auth.createStaff.and.returnValue(of({}));
            const fixture = open();
            const page = fixture.componentInstance;
            page.staffForm.setValue({ ...staff, full_name: ' Sam Staff ' });
            auth.getUsers.calls.reset();
            fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
            expect(auth.createStaff).toHaveBeenCalledOnceWith(staff);
            expect(page.showAddStaff).toBeFalse();
            expect(auth.getRoles).toHaveBeenCalledTimes(2);
            expect(auth.getUsers).toHaveBeenCalledTimes(3);
        }));

        it('starts as Admin, offers only staff roles, and explains missing fields', fakeAsync(() => {
            const fixture = open();
            const select: HTMLSelectElement = fixture.nativeElement.querySelector('#staff-role');
            expect(select.value).toBe('Admin');
            expect(Array.from(select.options).map((option) => option.value).sort()).toEqual(['Admin', 'Executive Admin', 'Superadmin']);
            fixture.componentInstance.saveStaff();
            fixture.detectChanges();
            expect(auth.createStaff).not.toHaveBeenCalled();
            expect(fixture.nativeElement.textContent).toContain('Enter a valid email address.');
        }));

        [{ full_name: '  a ' }, { phone_number: '+2348012345678' }, { password: '12345' }].forEach((wrong) => {
            it(`does not send ${JSON.stringify(wrong)}`, fakeAsync(() => {
                const page = open().componentInstance;
                page.staffForm.setValue({ ...staff, ...wrong });
                page.saveStaff();
                expect(auth.createStaff).not.toHaveBeenCalled();
            }));
        });

        it('keeps the form and shows the reason when it fails', fakeAsync(() => {
            auth.createStaff.and.returnValue(throwError(() => new Error('Email already registered')));
            const page = open().componentInstance;
            page.staffForm.setValue(staff);
            page.saveStaff();
            expect(notify.error).toHaveBeenCalledWith('Email already registered');
            expect(page.showAddStaff).toBeTrue();
            expect(page.staffForm.value.email).toBe(staff.email);
        }));

        it('does not keep the last password when opened again', fakeAsync(() => {
            const page = open().componentInstance;
            page.staffForm.setValue(staff);
            page.openAddStaff();
            expect(page.staffForm.value.password).toBe('');
        }));
    });
});
