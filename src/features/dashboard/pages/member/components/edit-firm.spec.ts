import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../../../core/services/auth.service';
import { NotificationService } from '../../../../../core/services/notification.service';
import { UserExportService } from '../../../../../core/services/user-export.service';
import { ConsultingFirmComponent } from './consulting-firm/consulting-firm.component';
import { PracticeFirmComponent } from './practice-firm/practice-firm.component';

const cases = [
    { name: 'Consulting Firm', component: ConsultingFirmComponent },
    { name: 'Practice Firm', component: PracticeFirmComponent },
];

cases.forEach(({ name, component }) => {
    describe(`Edit ${name}`, () => {
        let auth: jasmine.SpyObj<AuthService>;
        let notify: jasmine.SpyObj<NotificationService>;

        const firm = {
            id: 'firm-1', full_name: 'Acme Planning', email: 'a@acme.test', phone_number: '08012345678',
            address: '12 Marina Road, Lagos', membership_number: 'CF/001', state_of_practice: 'state-1',
            status: 'active', role: name,
        };

        const open = (overrides = {}) => {
            auth.getUsers.and.returnValue(of({ data: { users: [{ ...firm, ...overrides }], pagination: { total: 1 } } }));
            const fixture = TestBed.createComponent<any>(component);
            fixture.detectChanges();
            fixture.componentInstance.editFirm(fixture.componentInstance.firms[0]);
            fixture.detectChanges();
            return fixture;
        };

        beforeEach(() => {
            auth = jasmine.createSpyObj('AuthService', ['getUsers', 'getStates', 'updateUser', 'can']);
            notify = jasmine.createSpyObj('NotificationService', ['success', 'error']);
            auth.getStates.and.returnValue(of({ data: { states: [{ id: 'state-1', name: 'Lagos' }, { id: 'state-2', name: 'Kano' }] } }));
            auth.updateUser.and.returnValue(of({}));
            TestBed.configureTestingModule({
                imports: [component],
                providers: [
                    { provide: AuthService, useValue: auth },
                    { provide: NotificationService, useValue: notify },
                    { provide: UserExportService, useValue: {} },
                ],
            });
        });

        it('prefills account type, registration number and state', () => {
            const el: HTMLElement = open().nativeElement;
            const value = (control: string) => (el.querySelector(`form [formControlName="${control}"]`) as HTMLInputElement).value;
            expect(value('role')).toBe(name);
            expect(value('membership_number')).toBe('CF/001');
            const state = el.querySelector('form select[formControlName="state_of_practice"]') as HTMLSelectElement;
            expect(state.selectedOptions[0].textContent?.trim()).toBe('Lagos');
        });

        it('sends the edited fields and reloads the list', () => {
            const page = open().componentInstance;
            page.editForm.patchValue({ role: 'Member', membership_number: 'RTP/9', state_of_practice: 'state-2', status: 'Inactive' });
            auth.getUsers.calls.reset();
            page.saveFirm();
            expect(auth.updateUser).toHaveBeenCalledOnceWith('firm-1', jasmine.objectContaining({
                role: 'Member', membership_number: 'RTP/9', state_of_practice: 'state-2', status: 'inactive',
            }));
            expect(auth.getUsers).toHaveBeenCalledTimes(1);
            expect(page.showEditModal).toBeFalse();
        });

        it('leaves out the state when the firm has none', () => {
            const page = open({ state_of_practice: null }).componentInstance;
            page.saveFirm();
            expect(auth.updateUser.calls.mostRecent().args[1].state_of_practice).toBeUndefined();
        });

        it('shows the outstanding balance, and leaves it out when it was not edited', () => {
            const fixture = open({ current_financial_status: '2500.50' });
            expect(fixture.nativeElement.querySelector('#edit-balance').value).toBe('2500.5');
            fixture.componentInstance.saveFirm();
            expect('current_financial_status' in auth.updateUser.calls.mostRecent().args[1]).toBeFalse();
        });

        [['4000', '4000'], ['0', '0'], ['', '0']].forEach(([typed, sent]) => {
            it(`sends an outstanding balance edited to "${typed}" as ${sent}`, () => {
                const fixture = open({ current_financial_status: '2500' });
                const input = fixture.nativeElement.querySelector('#edit-balance');
                input.value = typed;
                input.dispatchEvent(new Event('input'));
                fixture.componentInstance.saveFirm();
                expect(auth.updateUser.calls.mostRecent().args[1].current_financial_status).toBe(sent);
            });
        });

        it('does not save a negative outstanding balance', () => {
            const page = open().componentInstance;
            page.editForm.patchValue({ current_financial_status: -1 });
            page.saveFirm();
            expect(auth.updateUser).not.toHaveBeenCalled();
        });

        it('shows 0 when nothing is owed and blank for old text values', () => {
            const shown = (value: string | null) =>
                open({ current_financial_status: value }).nativeElement.querySelector('#edit-balance').value;
            expect(shown(null)).toBe('0');
            expect(shown('')).toBe('0');
            expect(shown('Paid')).toBe('');
        });

        it('requires a registration number', () => {
            const page = open({ membership_number: '' }).componentInstance;
            page.saveFirm();
            expect(auth.updateUser).not.toHaveBeenCalled();
        });

        it('shows the server message and keeps the form open on failure', () => {
            const page = open().componentInstance;
            auth.updateUser.and.returnValue(throwError(() => new Error('Membership number already in use')));
            page.saveFirm();
            expect(notify.error).toHaveBeenCalledWith('Membership number already in use');
            expect(page.showEditModal).toBeTrue();
        });
    });
});
