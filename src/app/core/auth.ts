import { Injectable, inject, signal } from '@angular/core';
import { AuthError, Session } from '@supabase/supabase-js';
import { SupabaseService } from './supabase';

export type ResultadoLogin = { ok: true } | { ok: false; mensaje: string };

/**
 * Vencimiento de la sesión del panel (además del token de Supabase, que se renueva solo):
 *  - por inactividad: sin tocar nada durante este tiempo, se cierra (también si se cerró el navegador y se vuelve después);
 *  - máxima: aunque se use sin parar, pasado este tiempo desde el login hay que volver a entrar.
 * Las marcas se guardan en localStorage, así todas las pestañas comparten la misma actividad.
 */
const INACTIVIDAD_MS = 30 * 60_000;
const MAXIMA_MS = 12 * 60 * 60_000;
const CLAVE_INICIO = 'sp-admin-inicio';
const CLAVE_ACTIVIDAD = 'sp-admin-actividad';
/** Cada cuánto se guarda la actividad como mucho (mover el mouse dispara muchos eventos) */
const GUARDAR_CADA_MS = 15_000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly sb = inject(SupabaseService);

  readonly session = signal<Session | null>(null);
  /** Por qué se cerró la sesión sola (se muestra en el login); vacío si la cerró el usuario */
  readonly motivoCierre = signal('');

  private iniciado: Promise<void> | null = null;
  /** Cache de is_admin() por usuario, para no consultarlo en cada navegación */
  private adminCache: { userId: string; esAdmin: boolean } | null = null;

  /** Carga la sesión guardada y escucha cambios (login, logout, refresh del token) */
  iniciar(): Promise<void> {
    this.iniciado ??= (async () => {
      const { data } = await this.sb.cliente.auth.getSession();
      // Sesión guardada pero vencida (inactiva o demasiado vieja): se cierra antes de usarla
      const motivo = data.session ? this.motivoVencimiento() : null;
      if (motivo) {
        await this.cerrarVencida(motivo);
      } else {
        this.session.set(data.session);
      }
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
    const ahora = String(Date.now());
    localStorage.setItem(CLAVE_INICIO, ahora);
    localStorage.setItem(CLAVE_ACTIVIDAD, ahora);
    this.motivoCierre.set('');
    return { ok: true };
  }

  async salir(): Promise<void> {
    await this.iniciar();
    this.adminCache = null;
    this.borrarMarcas();
    await this.sb.cliente.auth.signOut();
  }

  // ---------- Vencimiento ----------

  private vigilando = false;
  private ultimoGuardado = 0;

  /**
   * Lo llama el panel al abrirse: anota la actividad (mouse, teclado, toques, scroll) y revisa cada 30 s,
   * y al volver a la pestaña, si la sesión venció. Si venció, la cierra (el panel manda al login).
   */
  vigilar(): () => void {
    if (this.vigilando) return () => undefined;
    this.vigilando = true;
    const eventos = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
    const actividad = () => {
      const ahora = Date.now();
      if (ahora - this.ultimoGuardado < GUARDAR_CADA_MS) return;
      // si ya venció mientras no se miraba, no se "revive" con el primer movimiento
      if (this.revisar()) return;
      this.ultimoGuardado = ahora;
      localStorage.setItem(CLAVE_ACTIVIDAD, String(ahora));
    };
    const alVolver = () => {
      if (document.visibilityState === 'visible') this.revisar();
    };
    eventos.forEach((e) => window.addEventListener(e, actividad, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', alVolver);
    const id = setInterval(() => this.revisar(), 30_000);
    return () => {
      this.vigilando = false;
      eventos.forEach((e) => window.removeEventListener(e, actividad, { capture: true }));
      document.removeEventListener('visibilitychange', alVolver);
      clearInterval(id);
    };
  }

  /** true si la sesión venció (y en ese caso la cierra) */
  private revisar(): boolean {
    if (!this.session()) return false;
    const motivo = this.motivoVencimiento();
    if (motivo) void this.cerrarVencida(motivo);
    return !!motivo;
  }

  /** Mensaje para el login si la sesión venció; null si sigue vigente */
  private motivoVencimiento(): string | null {
    const inicio = Number(localStorage.getItem(CLAVE_INICIO));
    const actividad = Number(localStorage.getItem(CLAVE_ACTIVIDAD));
    const ahora = Date.now();
    // Sin marcas (sesión de antes de este control, o borradas a mano): se pide entrar de nuevo
    if (!inicio || !actividad) return 'Por seguridad, volvé a iniciar sesión.';
    if (ahora - inicio > MAXIMA_MS) return 'Por seguridad, la sesión dura como máximo 12 horas. Volvé a iniciar sesión.';
    if (ahora - actividad > INACTIVIDAD_MS) return 'Cerramos tu sesión después de 30 minutos sin actividad. Volvé a iniciar sesión.';
    return null;
  }

  private async cerrarVencida(motivo: string): Promise<void> {
    this.motivoCierre.set(motivo);
    this.adminCache = null;
    this.borrarMarcas();
    // scope local: cierra esta sesión en este navegador aunque no haya conexión
    await this.sb.cliente.auth.signOut({ scope: 'local' });
    this.session.set(null);
  }

  private borrarMarcas(): void {
    localStorage.removeItem(CLAVE_INICIO);
    localStorage.removeItem(CLAVE_ACTIVIDAD);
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
