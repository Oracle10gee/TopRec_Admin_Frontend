import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

describe('AuthService user management', () => {
    const keys = ['auth_token', 'current_user'];
    let service: AuthService;
    let api: jasmine.SpyObj<ApiService>;

    beforeEach(() => {
        const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }));
        localStorage.setItem('auth_token', `h.${payload}.s`);
        localStorage.setItem('current_user', JSON.stringify({ id: 'admin', role: 'Superadmin' }));
        api = jasmine.createSpyObj('ApiService', ['patch', 'post']);
        TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
        service = TestBed.inject(AuthService);
    });

    afterEach(() => keys.forEach(key => localStorage.removeItem(key)));

    it('keeps the session when another user is edited', () => {
        api.patch.and.returnValue(of({ data: { user: { id: 'firm-1', role: 'Practice Firm' } } }));
        service.updateUser('firm-1', {}).subscribe();
        expect(service.getCurrentUserRole()).toBe('Superadmin');
        expect(JSON.parse(localStorage.getItem('current_user')!).id).toBe('admin');
    });

    it('updates the session when users edit themselves', () => {
        api.patch.and.returnValue(of({ data: { user: { id: 'admin', role: 'Superadmin', full_name: 'New Name' } } }));
        service.updateUser('admin', {}).subscribe();
        expect(service.getCurrentUserName()).toBe('New Name');
    });

    it('adds members through the staff-only route and keeps the session', () => {
        const member = { full_name: 'New Member' } as any;
        api.post.and.returnValue(of({ data: { user: { id: 'm1', role: 'Member' } } }));
        service.createUser(member).subscribe();
        expect(api.post).toHaveBeenCalledOnceWith('/auth/users', member);
        expect(service.getCurrentUserRole()).toBe('Superadmin');
    });
});
