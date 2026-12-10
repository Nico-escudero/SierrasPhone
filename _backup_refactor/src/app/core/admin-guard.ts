import { Injector, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CanActivateFn, Router } from '@angular/router';

/**
 * Todas las rutas /admin/** (menos el login): sesión iniciada y usuario en la tabla admins.
 * AuthService (y supabase-js) se cargan recién acá, así no pesan en la home.
 */
export const adminGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const injector = inject(Injector);
  const login = router.parseUrl('/admin/login');
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return login;

  const { AuthService } = await import('./auth');
  return (await injector.get(AuthService).esAdmin()) ? true : login;
};
