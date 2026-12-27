import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { Permission, roleHasPermission } from '../../../../../core/models/permission.model';
import { AuthService } from '../../../../../core/services/auth.service';
import { NotificationService } from '../../../../../core/services/notification.service';
import { UserExportService } from '../../../../../core/services/user-export.service';
import { ConsultingFirmComponent } from './consulting-firm/consulting-firm.component';
import { MembersListComponent } from './members-list/members-list.component';
import { PracticeFirmComponent } from './practice-firm/practice-firm.component';

const cases = [
    { role: 'Member', component: MembersListComponent },
    { role: 'Consulting Firm', component: ConsultingFirmComponent },
    { role: 'Practice Firm', component: PracticeFirmComponent },
];

cases.forEach(({ role, component }) => {
    describe(`Export ${role} list`, () => {
        let job: Subject<number>;
        let exporter: jasmine.SpyObj<UserExportService>;
        let notify: jasmine.SpyObj<NotificationService>;

        const render = (userRole: string) => {
            job = new Subject<number>();
            exporter = jasmine.createSpyObj('UserExportService', { exportUsers: job });
            notify = jasmine.createSpyObj('NotificationService', ['success', 'error']);
            TestBed.configureTestingModule({
                imports: [component],
                providers: [
                    { provide: UserExportService, useValue: exporter },
                    { provide: NotificationService, useValue: notify },
                    { provide: AuthService, useValue: {
                        can: (permission: Permission) => roleHasPermission(userRole, permission),
                        getUsers: () => of({ data: { users: [{ id: 'u1', full_name: 'Ada Obi', role }] } }),
                        getStates: () => of({ data: { states: [] } }),
                    } },
                ],
            });
            const fixture = TestBed.createComponent<any>(component);
            fixture.detectChanges();
            const button = () => Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button'))
                .find(b => /Export/.test(b.textContent || ''));
            return { fixture, button };
        };

        it('exports the role with its filters and blocks double clicks', () => {
            const { fixture, button } = render('Superadmin');
            button()!.click();
            fixture.detectChanges();
            expect(exporter.exportUsers).toHaveBeenCalledOnceWith(role, fixture.componentInstance.filterForm.value);
            expect(button()!.disabled).toBeTrue();
            job.next(12);
            fixture.detectChanges();
            expect(button()!.disabled).toBeFalse();
            expect(notify.success).toHaveBeenCalledWith(jasmine.stringMatching(/^12 /));
        });

        it('shows the error and re-enables the button', () => {
            const { fixture, button } = render('Superadmin');
            button()!.click();
            job.error(new Error('Export failed'));
            fixture.detectChanges();
            expect(notify.error).toHaveBeenCalledWith('Export failed');
            expect(button()!.disabled).toBeFalse();
        });

        it('is view only for Admin', () => {
            const { fixture, button } = render('Admin');
            const titles = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('td button')).map(b => b.title);
            expect(button()).toBeUndefined();
            expect(titles).toEqual(['View']);
        });

        it('gives Executive Admin the same actions as Superadmin', () => {
            const { fixture, button } = render('Executive Admin');
            const titles = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('td button')).map(b => b.title);
            expect(button()).toBeDefined();
            expect(titles).toEqual(['View', 'Edit', 'Delete']);
        });
    });
});
