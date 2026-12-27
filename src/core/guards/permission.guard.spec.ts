import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { memberOnly, requirePermission } from './permission.guard';

@Component({ standalone: true, template: '' })
class PageComponent { }

describe('Page access by role', () => {
    const page = (path: string, guard: any) => ({ path: `dashboard/${path}`, component: PageComponent, canActivate: [guard] });

    const visit = async (role: string, path: string) => {
        const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }));
        localStorage.setItem('auth_token', `h.${payload}.s`);
        localStorage.setItem('current_user', JSON.stringify({ id: 'u1', role }));
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideRouter([
                page('home', memberOnly),
                page('member', requirePermission('members.read')),
                page('payment-report', requirePermission('payments.report.read')),
                page('reports', requirePermission('reports.read')),
                page('activity', requirePermission('activity.read')),
            ])],
        });
        const router = TestBed.inject(Router);
        await router.navigateByUrl(`/dashboard/${path}`);
        return router.url.replace('/dashboard/', '');
    };

    afterEach(() => ['auth_token', 'current_user'].forEach(key => localStorage.removeItem(key)));

    const expected: [string, string, string][] = [
        ['Superadmin', 'member', 'member'],
        ['Superadmin', 'activity', 'member'],
        ['Superadmin', 'reports', 'reports'],
        ['Executive Admin', 'reports', 'reports'],
        ['Admin', 'reports', 'member'],
        ['Member', 'reports', 'home'],
        ['Executive Admin', 'activity', 'activity'],
        ['Admin', 'member', 'member'],
        ['Admin', 'payment-report', 'payment-report'],
        ['Admin', 'activity', 'member'],
        ['Admin', 'home', 'member'],
        ['Member', 'home', 'home'],
        ['Member', 'member', 'home'],
        ['Consulting Firm', 'payment-report', 'home'],
    ];
    expected.forEach(([role, path, landsOn]) =>
        it(`${role} opening ${path} lands on ${landsOn}`, async () => {
            expect(await visit(role, path)).toBe(landsOn);
        })
    );
});
