import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Permission } from '../models/permission.model';
import { AuthService } from '../services/auth.service';

/** Allows only roles with the permission; others go to their own start page */
export const requirePermission = (permission: Permission): CanActivateFn => () => {
    const authService = inject(AuthService);
    return authService.can(permission) || inject(Router).parseUrl(authService.getStartRoute());
};

/** Pages for members and firms only; staff go to their own start page */
export const memberOnly: CanActivateFn = () => {
    const authService = inject(AuthService);
    return !authService.isStaff() || inject(Router).parseUrl(authService.getStartRoute());
};
