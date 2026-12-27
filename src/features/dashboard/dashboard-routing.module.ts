import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { memberOnly, requirePermission } from '../../core/guards/permission.guard';
import { DashboardComponent } from './dashboard.component';
import { DashboardHomeComponent } from './pages/home/home.component';
import { DashboardProfileComponent } from './pages/profile/profile.component';
import { DashboardLicenseComponent } from './pages/license/license.component';
import { DashboardPaymentsComponent } from './pages/payments/payments.component';
import { DashboardSettingsComponent } from './pages/settings/settings.component';
import { DashboardMemberComponent } from './pages/member/member.component';
import { PaymentReportComponent } from './pages/payment-report/payment-report.component';
import { ReportsComponent } from './pages/reports/reports.component';
import { ActivityLogComponent } from './pages/activity-log/activity-log.component';

const routes: Routes = [
    {
        path: '',
        component: DashboardComponent,
        children: [
            {
                path: 'home',
                canActivate: [memberOnly],
                component: DashboardHomeComponent
            },
            {
                path: 'profile',
                component: DashboardProfileComponent
            },
            {
                path: 'license',
                canActivate: [memberOnly],
                component: DashboardLicenseComponent
            },
            {
                path: 'member',
                canActivate: [requirePermission('members.read')],
                component: DashboardMemberComponent
            },
            {
                path: 'payments',
                canActivate: [memberOnly],
                component: DashboardPaymentsComponent
            },
            {
                path: 'payment-report',
                canActivate: [requirePermission('payments.report.read')],
                component: PaymentReportComponent
            },
            {
                path: 'reports',
                canActivate: [requirePermission('reports.read')],
                component: ReportsComponent
            },
            {
                path: 'activity-log',
                canActivate: [requirePermission('activity.read')],
                component: ActivityLogComponent
            },
            {
                path: 'settings',
                component: DashboardSettingsComponent
            },
            {
                path: '',
                redirectTo: 'home',
                pathMatch: 'full'
            }
        ]
    }
];

@NgModule({
    imports: [RouterModule.forChild(routes)],
    exports: [RouterModule],
})
export class DashboardRoutingModule { }
