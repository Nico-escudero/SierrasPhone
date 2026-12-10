import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { ROLES_STAFF, RolStaff, Staff } from '../../core/tipos';
import { GestionDatos, urlStaff } from '../gestion-datos';
import { MAX_ENTRADA, TIPOS_IMAGEN } from '../admin-datos';
import { PerfilService } from '../perfil';
import { Icono } from '../icono';

const LADO_FOTO = 600;

/** Recorta al centro en cuadrado y exporta WebP 600×600 (foto de perfil) */
async function fotoCuadrada(archivo: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(archivo).catch(() => {
    throw new Error('No se pudo leer la imagen. Probá con otro archivo (WEBP, PNG o JPG).');
  });
  const lado = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = LADO_FOTO;
  canvas.height = LADO_FOTO;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, LADO_FOTO, LADO_FOTO);
  bmp.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/webp', 0.85));
  if (!blob || blob.type !== 'image/webp') {
    throw new Error('Este navegador no puede convertir a WebP. Usá Chrome, Edge o Firefox para subir fotos.');
  }
  return blob;
}

@Component({
  selector: 'app-admin-staff',
  imports: [Icono],
  template: `
    <div class="a-encabezado">
      <div>
        <h1>Staff</h1>
        <p>Quienes atienden el local. Se usan como vendedores en las ventas.</p>
      </div>
      <div class="a-encabezado__acciones">
        <button class="a-btn" type="button" (click)="abrir(null)"><app-icono nombre="mas" /> Nueva persona</button>
      </div>
    </div>

    @if (error()) {
      <p class="a-error" role="alert" style="margin-bottom:14px">{{ error() }}</p>
    }

    @if (cargando()) {
      <p class="a-vacio" role="status">Cargando…</p>
    } @else if (personas().length === 0) {
      <p class="a-vacio">Todavía no hay personas cargadas. Sumá la primera con “Nueva persona”.</p>
    } @else {
      @for (g of grupos(); track g.rol) {
        @if (g.personas.length) {
          <h2 class="a-staff__grupo">{{ g.titulo }} <span>{{ g.personas.length }}</span></h2>
          <ul class="a-staff">
            @for (p of g.personas; track p.id) {
              <li class="a-staff__tarjeta" [class.a-staff__tarjeta--duenio]="p.rol === 'Dueño'">
                <span class="a-staff__avatar">
                  @if (foto(p); as src) {
                    <img [src]="src" alt="" width="72" height="72" loading="lazy" />
                  } @else {
                    <span aria-hidden="true">{{ iniciales(p.nombre) }}</span>
                  }
                  @if (p.rol === 'Dueño') {
                    <span class="a-staff__sello" aria-hidden="true"><app-icono nombre="estrella" [tam]="10" /></span>
                  }
                </span>
                <div class="a-staff__texto">
                  <strong>{{ p.nombre }}</strong>
                  <span class="a-rol" [class.a-rol--duenio]="p.rol === 'Dueño'">{{ p.rol }}</span>
                  @if (p.user_id && p.user_id === perfil.userId()) { <small>Sos vos</small> }
                </div>
                <div class="a-staff__acciones">
                  <button class="a-staff__accion" type="button" (click)="abrir(p)" title="Editar"
                    [attr.aria-label]="'Editar a ' + p.nombre"><app-icono nombre="editar" [tam]="14" /></button>
                  <button class="a-staff__accion a-staff__accion--peligro" type="button" (click)="pedirBorrado(p)" title="Borrar"
                    [attr.aria-label]="'Borrar a ' + p.nombre"><app-icono nombre="borrar" [tam]="14" /></button>
                </div>
              </li>
            }
          </ul>
        }
      }
    }

    <button class="a-fab" type="button" (click)="abrir(null)"><app-icono nombre="mas" /> Nueva</button>

    <!-- Alta / edición -->
    <dialog #dialogo class="a-dialogo a-dialogo--form" aria-labelledby="staff-titulo">
      <div class="a-dialogo__cabeza">
        <h2 id="staff-titulo">{{ editando() ? 'Editar persona' : 'Nueva persona' }}</h2>
        <button class="a-icono-btn" type="button" aria-label="Cerrar" (click)="dialogo.close()"><app-icono nombre="cerrar" /></button>
      </div>
      <form class="a-cliente-form" (submit)="$event.preventDefault(); guardar()" novalidate>
        <label class="a-campo">
          Nombre *
          <input class="a-input" type="text" autocomplete="off" maxlength="80" placeholder="Ej: Lucas Pérez"
            [value]="nombre()" (input)="nombre.set($any($event.target).value)" />
        </label>

        <div class="a-campo">
          Rol *
          <div class="a-opciones" role="group" aria-label="Rol">
            @for (r of roles; track r) {
              <button type="button" [attr.aria-pressed]="rol() === r" (click)="rol.set(r)">{{ r }}</button>
            }
          </div>
        </div>

        <div class="a-campo">
          Imagen *
          <div class="a-staff__subir">
            <span class="a-staff__foto a-staff__foto--chica" [class.a-staff__foto--vacia]="!vista()">
              @if (vista(); as src) { <img [src]="src" alt="Vista previa" /> } @else { {{ inicial(nombre()) || '?' }} }
            </span>
            <label class="a-btn a-btn--sec a-btn--chico">
              {{ vista() ? 'Cambiar foto' : 'Elegir foto' }}
              <input class="a-oculto" type="file" accept="image/webp,image/png,image/jpeg" (change)="elegirFoto($event)" />
            </label>
          </div>
          <p class="a-ayuda">Se recorta en cuadrado. WEBP, PNG o JPG.</p>
        </div>

        <div class="a-interruptores">
          <label><input class="a-switch" type="checkbox" role="switch" [checked]="soyYo()"
            (change)="soyYo.set($any($event.target).checked)" /> Soy yo (mostrar mi nombre y foto en el panel)</label>
        </div>

        @if (errorForm()) {
          <p class="a-error" role="alert">{{ errorForm() }}</p>
        }

        <div class="a-cliente-form__acciones">
          <button class="a-btn a-btn--sec" type="button" (click)="dialogo.close()">Cancelar</button>
          <button class="a-btn" type="submit" [disabled]="guardando()">{{ guardando() ? 'Guardando…' : 'Guardar' }}</button>
        </div>
      </form>
    </dialog>

    <!-- Confirmar borrado -->
    <dialog #dialogoBorrar class="a-dialogo" aria-labelledby="staff-borrar">
      <h2 id="staff-borrar">¿Borrar a {{ aBorrar()?.nombre }}?</h2>
      <p>Deja de aparecer en el staff. Las ventas que tenga registradas se conservan, sin vendedor.</p>
      <div>
        <button class="a-btn a-btn--sec" type="button" (click)="dialogoBorrar.close()">Cancelar</button>
        <button class="a-btn a-btn--peligro" type="button" (click)="borrar()">Borrar</button>
      </div>
    </dialog>
  `,
})
export class StaffLista {
  private readonly datos = inject(GestionDatos);
  protected readonly perfil = inject(PerfilService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly dialogoBorrar = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoBorrar');

  protected readonly roles = ROLES_STAFF;
  protected readonly personas = signal<Staff[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal('');

  protected readonly grupos = computed(() => [
    { rol: 'Dueño', titulo: 'Dueños', personas: this.personas().filter((p) => p.rol === 'Dueño') },
    { rol: 'Empleado', titulo: 'Empleados', personas: this.personas().filter((p) => p.rol === 'Empleado') },
  ]);

  // Formulario
  protected readonly editando = signal<Staff | null>(null);
  protected readonly nombre = signal('');
  protected readonly rol = signal<RolStaff | null>(null);
  protected readonly soyYo = signal(false);
  protected readonly archivo = signal<Blob | null>(null);
  protected readonly vista = signal<string | null>(null);
  protected readonly guardando = signal(false);
  protected readonly errorForm = signal('');
  protected readonly aBorrar = signal<Staff | null>(null);

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    try {
      this.personas.set(await this.datos.staff());
      this.error.set('');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  protected foto(p: Staff): string | null {
    return urlStaff(p.imagen_path, p.actualizado_en);
  }

  /** "Joaquín Belocchi Landeyro" → "JB" */
  protected iniciales(nombre: string): string {
    return nombre
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join('');
  }

  protected inicial(nombre: string): string {
    return nombre.trim().charAt(0).toUpperCase();
  }

  protected abrir(p: Staff | null): void {
    this.soltarVista();
    this.editando.set(p);
    this.nombre.set(p?.nombre ?? '');
    this.rol.set(p?.rol ?? null);
    this.soyYo.set(!!p?.user_id && p.user_id === this.perfil.userId());
    this.archivo.set(null);
    this.vista.set(p ? this.foto(p) : null);
    this.errorForm.set('');
    this.dialogo().nativeElement.showModal();
  }

  protected async elegirFoto(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    if (!TIPOS_IMAGEN.includes(f.type)) return this.errorForm.set('La foto tiene que ser WEBP, PNG o JPG.');
    if (f.size > MAX_ENTRADA) return this.errorForm.set('La foto es demasiado pesada (máximo 20 MB).');
    try {
      const webp = await fotoCuadrada(f);
      this.soltarVista();
      this.archivo.set(webp);
      this.vista.set(URL.createObjectURL(webp));
      this.errorForm.set('');
    } catch (err) {
      this.errorForm.set((err as Error).message);
    }
  }

  private soltarVista(): void {
    const v = this.vista();
    if (v?.startsWith('blob:')) URL.revokeObjectURL(v);
  }

  protected async guardar(): Promise<void> {
    const nombre = this.nombre().trim().replace(/\s+/g, ' ');
    const rol = this.rol();
    const actual = this.editando();
    if (!nombre) return this.errorForm.set('Cargá el nombre.');
    if (!rol) return this.errorForm.set('Elegí el rol.');
    if (!this.archivo() && !actual?.imagen_path) return this.errorForm.set('Elegí una imagen.');

    const yo = this.perfil.userId();
    // "Soy yo" vincula esta ficha con el usuario actual; destildarlo solo desvincula si era la propia
    const userId = this.soyYo() ? yo : actual?.user_id === yo ? null : (actual?.user_id ?? null);

    this.guardando.set(true);
    this.errorForm.set('');
    let subida: string | null = null;
    try {
      const archivo = this.archivo();
      if (archivo) subida = await this.datos.subirFotoStaff(archivo);
      const guardado = await this.datos.guardarStaff(actual?.id ?? null, {
        nombre,
        rol,
        imagen_path: subida ?? actual?.imagen_path ?? null,
        user_id: userId,
        activo: actual?.activo ?? true,
      });
      // la foto anterior ya no se usa
      if (subida && actual?.imagen_path) this.datos.borrarFotoStaff(actual.imagen_path);
      this.personas.update((l) => [...l.filter((x) => x.id !== guardado.id), guardado].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
      this.dialogo().nativeElement.close();
      this.perfil.recargar();
    } catch (e) {
      if (subida) this.datos.borrarFotoStaff(subida);
      this.errorForm.set((e as Error).message);
    } finally {
      this.guardando.set(false);
    }
  }

  protected pedirBorrado(p: Staff): void {
    this.aBorrar.set(p);
    this.dialogoBorrar().nativeElement.showModal();
  }

  protected async borrar(): Promise<void> {
    const p = this.aBorrar();
    this.dialogoBorrar().nativeElement.close();
    if (!p) return;
    try {
      await this.datos.borrarStaff(p.id);
      if (p.imagen_path) this.datos.borrarFotoStaff(p.imagen_path);
      this.personas.update((l) => l.filter((x) => x.id !== p.id));
      this.error.set('');
      this.perfil.recargar();
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
