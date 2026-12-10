import { Injectable, inject, signal } from '@angular/core';
import { AuthError, Session } from '@supabase/supabase-js';
import { SupabaseService } from './supabase';

export type ResultadoLogin = { ok: true } | { ok: false; mensaje: string };

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly sb = inject(SupabaseService);

  readonly session = signal<Session | null>(null);

  private iniciado: Promise<void> | null = null;
  /** Cache de is_admin() por usuario, para no consultarlo en cada navegación */
  private adminCache: { userId: string; esAdmin: boolean } | null = null;

  /** Carga la sesión guardada y escucha cambios (login, logout, refresh del token) */
  iniciar(): Promise<void> {
    this.iniciado ??= (async () => {
      const { data } = await this.sb.cliente.auth.getSession();
      this.session.set(data.session);
      this.sb.cliente.auth.onAuthStateChange((_evento, session) => {
        this.session.set(session);
        if (!session) this.adminCache = null;
      });
    })();
    return this.iniciado;
  }

  async esAdmin(): Promise<boolean> {
    await this.iniciar();
    const userId = this.session()?.user.id;
    if (!userId) return false;
    if (this.adminCache?.userId === userId) return this.adminCache.esAdmin;

    const { data, error } = await this.sb.cliente.rpc('is_admin');
    if (error) return false; // ante la duda, sin acceso (no se cachea: se reintenta)
    this.adminCache = { userId, esAdmin: data === true };
    return this.adminCache.esAdmin;
  }

  async ingresar(email: string, password: string): Promise<ResultadoLogin> {
    await this.iniciar();
    const { error } = await this.sb.cliente.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return { ok: false, mensaje: mensajeError(error) };

    if (!(await this.esAdmin())) {
      await this.sb.cliente.auth.signOut();
      return { ok: false, mensaje: 'Este usuario no tiene acceso al panel.' };
    }
    return { ok: true };
  }

  async salir(): Promise<void> {
    await this.iniciar();
    this.adminCache = null;
    await this.sb.cliente.auth.signOut();
  }
}

function mensajeError(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'Email o contraseña incorrectos.';
    case 'email_not_confirmed':
      return 'Ese email todavía no está confirmado.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Demasiados intentos. Esperá unos minutos y probá de nuevo.';
    case 'user_banned':
      return 'Este usuario está bloqueado.';
  }
  if (error.status === 0 || error.name === 'AuthRetryableFetchError') {
    return 'No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.';
  }
  if (error.status === 400) return 'Email o contraseña incorrectos.';
  return 'No pudimos iniciar sesión. Intentá de nuevo.';
}
