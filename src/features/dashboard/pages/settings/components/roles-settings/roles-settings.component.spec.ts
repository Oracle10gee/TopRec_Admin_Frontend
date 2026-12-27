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
        auth = jasmine.createSpyObj('AuthService', ['getRoles', 'getUsers', 'assignRole', 'getCurrentUserSync']);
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
});
