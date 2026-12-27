import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../../../../core/services/auth.service';
import { NotificationService } from '../../../../../core/services/notification.service';
import { UserExportService } from '../../../../../core/services/user-export.service';
import { MembersListComponent } from './members-list/members-list.component';

describe('Edit member outstanding balance', () => {
    let auth: jasmine.SpyObj<AuthService>;

    const open = () => {
        const fixture = TestBed.createComponent(MembersListComponent);
        fixture.detectChanges();
        fixture.componentInstance.editMember(fixture.componentInstance.members[0]);
        fixture.detectChanges();
        return fixture;
    };

    beforeEach(() => {
        auth = jasmine.createSpyObj('AuthService', ['getUsers', 'getStates', 'updateUser', 'can']);
        auth.getStates.and.returnValue(of({ data: { states: [] } } as any));
        auth.updateUser.and.returnValue(of({}));
        auth.getUsers.and.returnValue(of({ data: { users: [{
            id: 'm1', full_name: 'Ada Obi', email: 'ada@example.com', phone_number: '08012345678',
            membership_number: 'RTP/1', role: 'Member', status: 'active', current_financial_status: '2500',
        }], pagination: { total: 1 } } }));
        TestBed.configureTestingModule({
            imports: [MembersListComponent],
            providers: [
                { provide: AuthService, useValue: auth },
                { provide: NotificationService, useValue: jasmine.createSpyObj('NotificationService', ['success', 'error']) },
                { provide: UserExportService, useValue: {} },
            ],
        });
    });

    it('is shown, and left out when it was not edited', () => {
        const fixture = open();
        expect(fixture.nativeElement.querySelector('#edit-balance').value).toBe('2500');
        fixture.componentInstance.saveMember();
        expect('current_financial_status' in auth.updateUser.calls.mostRecent().args[1]).toBeFalse();
    });

    it('is sent as text when edited', () => {
        const fixture = open();
        const input = fixture.nativeElement.querySelector('#edit-balance');
        input.value = '0';
        input.dispatchEvent(new Event('input'));
        fixture.componentInstance.saveMember();
        expect(auth.updateUser.calls.mostRecent().args[1].current_financial_status).toBe('0');
    });
});
