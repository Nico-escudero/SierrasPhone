import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminDatos, ColorEditable, MAX_ENTRADA, TIPOS_IMAGEN } from '../admin-datos';
import { procesarImagen } from '../procesar-imagen';
import { CATEGORIAS } from '../../core/tipos';
import { urlImagen } from '../../core/imagenes';
import { ordenarCapacidades } from '../../core/texto';

interface ColorFila extends ColorEditable {
  /** clave local para el @for (los colores nuevos no tienen id) */
  clave: number;
  /** vista previa local de la foto recién subida */
  previa: string | null;
  subiendo: boolean;
  errorFoto: string;
}

let siguienteClave = 1;

@Component({
  selector: 'app-admin-modelo-form',
  imports: [RouterLink],
  template: `
    <div class="a-cabecera">
      <h1>{{ id() ? 'Editar modelo' : 'Nuevo modelo' }}</h1>
      <a class="a-btn a-btn--sec" routerLink="/admin/modelos">Volver</a>
    </div>

    @if (cargando()) {
      <p class="a-vacio">Cargando…</p>
    } @else {
      <form (submit)="$event.preventDefault(); guardar()" novalidate>
        <section class="a-tarjeta a-paso">
          <h2>Datos</h2>
          <div class="a-fila">
            <label class="a-campo">
              Marca
              <input class="a-input" type="text" placeholder="Apple" [value]="marca()" (input)="marca.set($any($event.target).value)" />
            </label>
            <label class="a-campo">
              Nombre
              <input class="a-input" type="text" placeholder="iPhone 17 Pro" [value]="nombre()" (input)="nombre.set($any($event.target).value)" />
            </label>
            <label class="a-campo">
              Categoría
              <input class="a-input" type="text" list="categorias" placeholder="iPhone, Mac, Audio…"
                [value]="categoria()" (input)="categoria.set($any($event.target).value)" />
              <datalist id="categorias">
                @for (c of categorias; track c) { <option [value]="c"></option> }
              </datalist>
            </label>
          </div>
          <label class="a-interruptores">
            <input class="a-switch" type="checkbox" role="switch" [checked]="activo()" (change)="activo.set($any($event.target).checked)" />
            <span><strong>Activo</strong> — si lo apagás, sus productos dejan de verse en la tienda (no se borra nada).</span>
          </label>
        </section>

        <section class="a-tarjeta a-paso">
          <h2>Capacidades</h2>
          <p class="a-ayuda">Ej: 128 GB, 256 GB, 1 TB. Dejalo vacío si el modelo no tiene capacidad (accesorios, audio).</p>
          <div class="a-etiquetas">
            @for (c of capacidades(); track c) {
              <span>{{ c }} <button type="button" [attr.aria-label]="'Quitar ' + c" (click)="quitarCapacidad(c)">×</button></span>
            }
          </div>
          <div style="display:flex;gap:8px">
            <input #nuevaCap class="a-input" type="text" placeholder="256 GB" aria-label="Nueva capacidad"
              (keydown.enter)="$event.preventDefault(); agregarCapacidad(nuevaCap)" />
            <button class="a-btn a-btn--sec" type="button" (click)="agregarCapacidad(nuevaCap)">Agregar</button>
          </div>
        </section>

        <section class="a-tarjeta a-paso">
          <h2>Specs</h2>
          <p class="a-ayuda">La primera se muestra en la tarjeta del catálogo. Una por línea.</p>
          @for (s of specs(); track $index; let i = $index) {
            <div style="display:flex;gap:8px">
              <input class="a-input" type="text" [value]="s" [attr.aria-label]="'Spec ' + (i + 1)"
                (input)="editarSpec(i, $any($event.target).value)" />
              <button class="a-btn a-btn--sec a-btn--chico" type="button" [disabled]="i === 0" (click)="moverSpec(i, -1)" aria-label="Subir">↑</button>
              <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="quitarSpec(i)" [attr.aria-label]="'Quitar spec ' + (i + 1)">×</button>
            </div>
          }
          <button class="a-btn a-btn--sec" type="button" style="justify-self:start" (click)="specs.update(l => [...l, ''])">+ Agregar spec</button>
        </section>

        <section class="a-tarjeta a-paso">
          <h2>Colores</h2>
          <p class="a-ayuda">Foto genérica por color: WEBP, PNG o JPG. Se recorta, se centra en 1200×1200 y se convierte a WebP automáticamente. Ideal: fondo transparente.</p>
          @for (c of colores(); track c.clave; let i = $index) {
            <div class="a-color-fila">
              <div class="a-foto">
                @if (c.previa || img(c.imagen_path, c.imagen_actualizada); as src) {
                  <img [src]="src" alt="" width="96" height="96" />
                } @else {
                  Sin foto
                }
              </div>
              <div class="a-paso" style="gap:8px">
                <div class="a-fila">
                  <label class="a-campo">
                    Nombre del color
                    <input class="a-input" type="text" placeholder="Plata" [value]="c.nombre"
                      (input)="editarColor(i, { nombre: $any($event.target).value })" />
                  </label>
                  <label class="a-campo">
                    Color
                    <span style="display:flex;gap:6px;align-items:center">
                      <input type="color" [value]="c.hex ?? '#cccccc'" aria-label="Elegir color"
                        (input)="editarColor(i, { hex: $any($event.target).value.toUpperCase() })" />
                      <input class="a-input" type="text" maxlength="7" placeholder="#RRGGBB" [value]="c.hex ?? ''"
                        aria-label="Código hex" (change)="editarColor(i, { hex: hexValido($any($event.target).value) })" />
                    </span>
                  </label>
                </div>
                <label class="a-btn a-btn--sec a-btn--chico" style="justify-self:start" [class.disabled]="c.subiendo">
                  {{ c.subiendo ? 'Subiendo…' : (c.imagen_path ? 'Reemplazar foto' : 'Subir foto') }}
                  <input class="a-oculto" type="file" accept=".webp,.png,.jpg,.jpeg,image/webp,image/png,image/jpeg"
                    [disabled]="c.subiendo" (change)="subirFoto(i, $event)" />
                </label>
                @if (c.errorFoto) { <p class="a-error">{{ c.errorFoto }}</p> }
              </div>
              <div>
                <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="quitarColor(i)">Quitar</button>
              </div>
            </div>
          }
          <button class="a-btn a-btn--sec" type="button" style="justify-self:start" (click)="agregarColor()">+ Agregar color</button>
        </section>

        @if (error()) {
          <p class="a-error" role="alert" style="margin-top:16px">{{ error() }}</p>
        }

        <div class="a-acciones-form">
          <a class="a-btn a-btn--sec" routerLink="/admin/modelos">Cancelar</a>
          <button class="a-btn" type="submit" [disabled]="guardando() || subiendo()">
            {{ guardando() ? 'Guardando…' : 'Guardar modelo' }}
          </button>
        </div>
      </form>
    }
  `,
})
export class ModeloForm {
  private readonly datos = inject(AdminDatos);
  private readonly router = inject(Router);

  readonly id = input<string>();

  protected readonly categorias = CATEGORIAS;
  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly error = signal('');

  protected readonly marca = signal('Apple');
  protected readonly nombre = signal('');
  protected readonly categoria = signal('');
  protected readonly activo = signal(true);
  protected readonly capacidades = signal<string[]>([]);
  protected readonly specs = signal<string[]>([]);
  protected readonly colores = signal<ColorFila[]>([]);
  /** ids de colores guardados que se quitaron (se borran al guardar) */
  private quitados: { id: string; imagen_path: string | null }[] = [];
  /** fotos que quedaron huérfanas al reemplazar con otra extensión */
  private fotosViejas: string[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.colores().forEach((c) => c.previa && URL.revokeObjectURL(c.previa)));
    queueMicrotask(() => this.cargar());
  }

  private async cargar(): Promise<void> {
    const id = this.id();
    try {
      if (id) {
        const m = await this.datos.modelo(id);
        this.marca.set(m.marca);
        this.nombre.set(m.nombre);
        this.categoria.set(m.categoria);
        this.activo.set(m.activo);
        this.capacidades.set(m.capacidades);
        this.specs.set(m.specs);
        this.colores.set(
          m.modelo_colores.map((c) => ({ ...c, clave: siguienteClave++, previa: null, subiendo: false, errorFoto: '' })),
        );
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  protected subiendo(): boolean {
    return this.colores().some((c) => c.subiendo);
  }

  protected img(path: string | null, version: string | null) {
    return urlImagen(path, version);
  }

  protected hexValido(valor: string): string | null {
    const v = valor.trim().toUpperCase();
    const conNumeral = v.startsWith('#') ? v : `#${v}`;
    return /^#[0-9A-F]{6}$/.test(conNumeral) ? conNumeral : null;
  }

  // ---------- Capacidades ----------
  protected agregarCapacidad(campo: HTMLInputElement): void {
    const v = campo.value.trim().replace(/\s+/g, ' ').replace(/(\d)\s*(gb|tb)$/i, (_, n, u) => `${n} ${u.toUpperCase()}`);
    if (v && !this.capacidades().includes(v)) {
      this.capacidades.update((l) => ordenarCapacidades([...l, v]));
    }
    campo.value = '';
    campo.focus();
  }

  protected quitarCapacidad(c: string): void {
    this.capacidades.update((l) => l.filter((x) => x !== c));
  }

  // ---------- Specs ----------
  protected editarSpec(i: number, valor: string): void {
    this.specs.update((l) => l.map((s, j) => (j === i ? valor : s)));
  }

  protected moverSpec(i: number, delta: number): void {
    this.specs.update((l) => {
      const copia = [...l];
      [copia[i + delta], copia[i]] = [copia[i], copia[i + delta]];
      return copia;
    });
  }

  protected quitarSpec(i: number): void {
    this.specs.update((l) => l.filter((_, j) => j !== i));
  }

  // ---------- Colores ----------
  protected agregarColor(): void {
    this.colores.update((l) => [
      ...l,
      { clave: siguienteClave++, nombre: '', hex: null, imagen_path: null, imagen_actualizada: null, orden: l.length + 1, previa: null, subiendo: false, errorFoto: '' },
    ]);
  }

  protected editarColor(i: number, cambios: Partial<ColorFila>): void {
    this.colores.update((l) => l.map((c, j) => (j === i ? { ...c, ...cambios } : c)));
  }

  protected quitarColor(i: number): void {
    const c = this.colores()[i];
    if (c.id) this.quitados.push({ id: c.id, imagen_path: c.imagen_path });
    else if (c.imagen_path) this.fotosViejas.push(c.imagen_path);
    if (c.previa) URL.revokeObjectURL(c.previa);
    this.colores.update((l) => l.filter((_, j) => j !== i));
  }

  protected async subirFoto(i: number, evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const archivo = campo.files?.[0];
    campo.value = '';
    if (!archivo) return;

    const c = this.colores()[i];
    if (!this.marca().trim() || !this.nombre().trim() || !c.nombre.trim()) {
      this.editarColor(i, { errorFoto: 'Completá marca, nombre del modelo y nombre del color antes de subir la foto.' });
      return;
    }
    if (!TIPOS_IMAGEN.includes(archivo.type)) {
      this.editarColor(i, { errorFoto: 'Solo se aceptan imágenes WEBP, PNG o JPG.' });
      return;
    }
    if (archivo.size > MAX_ENTRADA) {
      this.editarColor(i, { errorFoto: `La imagen pesa ${(archivo.size / 1048576).toFixed(1)} MB. El máximo es 20 MB.` });
      return;
    }

    if (c.previa) URL.revokeObjectURL(c.previa);
    this.editarColor(i, { subiendo: true, errorFoto: '', previa: null });
    try {
      // Recorta, centra en 1200×1200 y convierte a WebP; la vista previa muestra el resultado final
      const { blob } = await procesarImagen(archivo);
      this.colores.update((l) => l.map((x) => (x.clave === c.clave ? { ...x, previa: URL.createObjectURL(blob) } : x)));
      const path = await this.datos.subirImagen(this.marca(), this.nombre(), c.nombre, blob);
      if (c.imagen_path && c.imagen_path !== path) this.fotosViejas.push(c.imagen_path);
      // el color pudo moverse de índice mientras subía: se busca por clave
      this.colores.update((l) => l.map((x) => (x.clave === c.clave ? { ...x, imagen_path: path, imagen_actualizada: new Date().toISOString(), subiendo: false } : x)));
    } catch (e) {
      this.colores.update((l) =>
        l.map((x) => (x.clave === c.clave ? { ...x, subiendo: false, previa: null, errorFoto: (e as Error).message } : x)),
      );
    }
  }

  // ---------- Guardar ----------
  private validar(): string | null {
    if (!this.marca().trim()) return 'Completá la marca.';
    if (!this.nombre().trim()) return 'Completá el nombre del modelo.';
    if (!this.categoria().trim()) return 'Completá la categoría.';
    const nombres = this.colores().map((c) => c.nombre.trim().toLowerCase());
    if (nombres.some((n) => !n)) return 'Hay un color sin nombre.';
    if (new Set(nombres).size !== nombres.length) return 'Hay dos colores con el mismo nombre.';
    return null;
  }

  protected async guardar(): Promise<void> {
    const problema = this.validar();
    if (problema) {
      this.error.set(problema);
      return;
    }
    this.guardando.set(true);
    this.error.set('');
    try {
      const modeloId = await this.datos.guardarModelo(this.id() ?? null, {
        marca: this.marca().trim(),
        nombre: this.nombre().trim(),
        categoria: this.categoria().trim(),
        activo: this.activo(),
        capacidades: this.capacidades(),
        specs: this.specs().map((s) => s.trim()).filter(Boolean),
      });
      await this.datos.guardarColores(
        modeloId,
        this.colores().map((c, i) => ({ id: c.id, nombre: c.nombre.trim(), hex: c.hex, imagen_path: c.imagen_path, imagen_actualizada: c.imagen_actualizada, orden: i + 1 })),
        this.quitados.map((q) => q.id),
      );
      // Limpieza de fotos que ya no usa nadie (si falla, no es grave)
      const huerfanas = [...this.fotosViejas, ...this.quitados.map((q) => q.imagen_path).filter((p): p is string => !!p)];
      const enUso = new Set(this.colores().map((c) => c.imagen_path));
      await Promise.all(huerfanas.filter((p) => !enUso.has(p)).map((p) => this.datos.borrarImagen(p).catch(() => {})));
      this.router.navigateByUrl('/admin/modelos');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.guardando.set(false);
    }
  }
}
