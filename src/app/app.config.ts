import { ApplicationConfig, inject } from '@angular/core';
import { NavigationError, Router, provideRouter, withNavigationErrorHandler } from '@angular/router';
import { provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from '../core/interceptors/auth.interceptor.functional';
import { errorInterceptor } from '../core/interceptors/error.interceptor.functional';

/**
 * Every deploy renames the page files, so a tab opened before it asks for files
 * that are gone and stays where it is. Reload to get the new version, at the
 * page that was asked for. Not on the first page load, or it could repeat forever.
 */
function reloadAfterDeploy({ error, url }: NavigationError): void {
  const fileMissing = /dynamically imported module|importing a module script|MIME type/i.test(error?.message);
  if (fileMissing && inject(Router).navigated) {
    window.history.replaceState(null, '', url);
    window.location.reload();
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withNavigationErrorHandler(reloadAfterDeploy)),
    provideHttpClient(
      withXsrfConfiguration({
        cookieName: 'XSRF-TOKEN',
        headerName: 'X-XSRF-TOKEN',
      }),
      withInterceptors([authInterceptor, errorInterceptor])
    ),
  ]
};
