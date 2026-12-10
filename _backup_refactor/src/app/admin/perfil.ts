import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../core/auth';
import { Staff } from '../core/tipos';
import { GestionDatos, urlStaff } from './gestion-datos';

/**
 * Nombre y foto del admin que inició sesión, para el pie del menú.
 * Sale de su ficha de Staff (si está vinculada a su usuario); si no, de los datos del usuario y su email.
 */
@Injectable({ providedIn: 'root' })
export class PerfilService {
  private readonly auth = inject(AuthService);
  private readonly gestion = inject(GestionDatos);

  readonly ficha = signal<Staff | null>(null);

  readonly nombre = computed(() => {
    const f = this.ficha();
    if (f) return f.nombre;
    const u = this.auth.session()?.user;
    const meta = (u?.user_metadata ?? {}) as Record<string, unknown>;
    const deMeta = [meta['full_name'], meta['name'], meta['nombre']].find((v) => typeof v === 'string' && v.trim());
    return (deMeta as string | undefined) ?? u?.email?.split('@')[0] ?? 'Administrador';
  });

  readonly detalle = computed(() => this.ficha()?.rol ?? this.auth.session()?.user.email ?? '');

  readonly foto = computed(() => {
    const f = this.ficha();
    if (f?.imagen_path) return urlStaff(f.imagen_path, f.actualizado_en);
    const meta = (this.auth.session()?.user.user_metadata ?? {}) as Record<string, unknown>;
    const avatar = meta['avatar_url'] ?? meta['picture'];
    return typeof avatar === 'string' && avatar ? avatar : null;
  });

  readonly iniciales = computed(() =>
    this.nombre()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join(''),
  );

  readonly userId = computed(() => this.auth.session()?.user.id ?? null);

  async recargar(): Promise<void> {
    await this.auth.iniciar();
    const id = this.auth.session()?.user.id;
    this.ficha.set(id ? await this.gestion.miPerfil(id) : null);
  }
}
