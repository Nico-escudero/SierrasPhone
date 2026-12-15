import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminDatos, ColorEditable, MAX_ENTRADA, TIPOS_IMAGEN } from '../admin-datos';
import { procesarImagen } from '../procesar-imagen';
import { CATEGORIAS, COLOR_UNICO } from '../../core/tipos';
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
          <label class="a-interruptores">
            <input class="a-switch" type="checkbox" role="switch" [checked]="porVariante()" (change)="cambiarPorVariante($any($event.target).checked)" />
            <span><strong>Colores por modelo</strong> — para fundas y accesorios: cada modelo compatible (iPhone 15, iPhone 16…) tiene sus propios colores.</span>
          </label>
        </section>

        <section class="a-tarjeta a-paso">
          @if (porVariante()) {
            <h2>Modelos compatibles</h2>
            <p class="a-ayuda">Ej: iPhone 15, iPhone 16 Pro. Cada uno tiene sus colores abajo. En el inventario y en la tienda se elige el modelo y después el color.</p>
          } @else {
            <h2>Capacidades</h2>
            <p class="a-ayuda">Ej: 128 GB, 256 GB, 1 TB. Dejalo vacío si el modelo no tiene capacidad (accesorios, audio).</p>
          }
          <div class="a-etiquetas">
            @for (c of capacidades(); track c) {
              <span>{{ c }} <button type="button" [attr.aria-label]="'Quitar ' + c" (click)="quitarCapacidad(c)">×</button></span>
            }
          </div>
          <div style="display:flex;gap:8px">
            <input #nuevaCap class="a-input" type="text" [placeholder]="porVariante() ? 'iPhone 16 Pro' : '256 GB'"
              [attr.aria-label]="porVariante() ? 'Nuevo modelo compatible' : 'Nueva capacidad'"
              (keydown.enter)="$event.preventDefault(); agregarCapacidad(nuevaCap)" />
            <button class="a-btn a-btn--sec" type="button" (click)="agregarCapacidad(nuevaCap)">Agregar</button>
          </div>
          @if (errorCapacidad()) { <p class="a-error">{{ errorCapacidad() }}</p> }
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
          @if (porVariante() && !capacidades().length) {
            <p class="a-ayuda">Primero agregá los modelos compatibles. Después cargás los colores de cada uno.</p>
          }
          @for (g of grupos(); track g.clave) {
            <div class="a-grupo-colores">
              @if (porVariante()) {
                <h3>{{ g.variante ?? 'Sin modelo asignado' }} <small class="a-ayuda">· {{ g.cantidad }} {{ g.cantidad === 1 ? 'color' : 'colores' }}</small></h3>
              }
              @for (c of colores(); track c.clave; let i = $index) {
                @if (enGrupo(c, g.variante)) {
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
                          Nombre del color <small class="a-ayuda">(opcional)</small>
                          <input class="a-input" type="text" [placeholder]="'Plata · si queda vacío: ' + nombreFinal(i)" [value]="c.nombre"
                            (input)="editarColor(i, { nombre: $any($event.target).value })" />
                        </label>
                        <label class="a-campo">
                          Color <small class="a-ayuda">(opcional)</small>
                          <span style="display:flex;gap:6px;align-items:center">
                            <input type="color" [value]="c.hex ?? '#cccccc'" aria-label="Elegir color"
                              (input)="editarColor(i, { hex: $any($event.target).value.toUpperCase() })" />
                            <input class="a-input" type="text" maxlength="7" placeholder="#RRGGBB" [value]="c.hex ?? ''"
                              aria-label="Código hex" (change)="editarColor(i, { hex: hexValido($any($event.target).value) })" />
                          </span>
                        </label>
                      </div>
                      @if (porVariante()) {
                        <label class="a-campo">
                          Modelo
                          <select class="a-input" [value]="c.variante ?? ''" (change)="editarColor(i, { variante: $any($event.target).value || null })">
                            <option value="" disabled>Elegí el modelo…</option>
                            @for (v of capacidades(); track v) { <option [value]="v">{{ v }}</option> }
                          </select>
                        </label>
                      }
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
              }
              @if (!porVariante() || g.variante) {
                <button class="a-btn a-btn--sec" type="button" style="justify-self:start" (click)="agregarColor(g.variante)">
                  + Agregar color{{ g.variante ? ' a ' + g.variante : '' }}
                </button>
              }
            </div>
          }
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
  /** Fundas y similares: capacidades = modelos compatibles, y cada color es de uno */
  protected readonly porVariante = signal(false);
  protected readonly errorCapacidad = signal('');

  /** Grupos del editor de colores: uno por modelo compatible (+ los colores sin modelo, si hay) */
  protected readonly grupos = computed(() => {
    const colores = this.colores();
    if (!this.porVariante()) return [{ clave: '', variante: null as string | null, cantidad: colores.length }];
    const grupos = this.capacidades().map((v) => ({ clave: v, variante: v as string | null, cantidad: colores.filter((c) => c.variante === v).length }));
    const sueltos = colores.filter((c) => !c.variante || !this.capacidades().includes(c.variante)).length;
    if (sueltos) grupos.push({ clave: '\u0000sin', variante: null, cantidad: sueltos });
    return grupos;
  });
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
        this.porVariante.set(m.modelo_colores.some((c) => !!c.variante));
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

  // ---------- Capacidades / modelos compatibles ----------
  protected agregarCapacidad(campo: HTMLInputElement): void {
    const v = campo.value.trim().replace(/\s+/g, ' ').replace(/(\d)\s*(gb|tb)$/i, (_, n, u) => `${n} ${u.toUpperCase()}`);
    if (v && !this.capacidades().includes(v)) {
      // Los modelos compatibles quedan en el orden en que se cargan
      this.capacidades.update((l) => (this.porVariante() ? [...l, v] : ordenarCapacidades([...l, v])));
    }
    this.errorCapacidad.set('');
    campo.value = '';
    campo.focus();
  }

  protected quitarCapacidad(c: string): void {
    const usados = this.colores().filter((x) => x.variante === c).length;
    if (usados) {
      this.errorCapacidad.set(`"${c}" tiene ${usados} ${usados === 1 ? 'color' : 'colores'}. Quitalos o pasalos a otro modelo primero.`);
      return;
    }
    this.errorCapacidad.set('');
    this.capacidades.update((l) => l.filter((x) => x !== c));
  }

  protected cambiarPorVariante(activo: boolean): void {
    this.porVariante.set(activo);
    this.errorCapacidad.set('');
    // Al apagarlo, todos los colores pasan a valer para el modelo entero
    if (!activo) this.colores.update((l) => l.map((c) => ({ ...c, variante: null })));
  }

  protected enGrupo(c: ColorFila, variante: string | null): boolean {
    if (!this.porVariante()) return true;
    if (variante) return c.variante === variante;
    return !c.variante || !this.capacidades().includes(c.variante);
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
  protected agregarColor(variante: string | null = null): void {
    this.colores.update((l) => {
      const nuevo: ColorFila = { clave: siguienteClave++, nombre: '', hex: null, imagen_path: null, imagen_actualizada: null, orden: l.length + 1, variante, previa: null, subiendo: false, errorFoto: '' };
      // Se inserta después del último color de su modelo, así el orden de la lista sigue los grupos
      let pos = l.length;
      if (variante) {
        const ultimo = l.map((c) => c.variante).lastIndexOf(variante);
        if (ultimo >= 0) pos = ultimo + 1;
      }
      return [...l.slice(0, pos), nuevo, ...l.slice(pos)];
    });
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
    if (!this.marca().trim() || !this.nombre().trim()) {
      this.editarColor(i, { errorFoto: 'Completá marca y nombre del modelo antes de subir la foto.' });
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
      const path = await this.datos.subirImagen(this.marca(), this.nombre(), this.nombreFinal(i), blob, this.porVariante() ? c.variante : null);
      if (c.imagen_path && c.imagen_path !== path) this.fotosViejas.push(c.imagen_path);
      // el color pudo moverse de índice mientras subía: se busca por clave
      this.colores.update((l) => l.map((x) => (x.clave === c.clave ? { ...x, imagen_path: path, imagen_actualizada: new Date().toISOString(), subiendo: false } : x)));
    } catch (e) {
      this.colores.update((l) =>
        l.map((x) => (x.clave === c.clave ? { ...x, subiendo: false, previa: null, errorFoto: (e as Error).message } : x)),
      );
    }
  }

  /**
   * Nombre con el que se guarda el color: el escrito o, si quedó vacío, uno automático
   * ("Único" si es el único color de su grupo; si no, "Opción N" según su posición en el grupo).
   */
  protected nombreFinal(i: number): string {
    const colores = this.colores();
    const c = colores[i];
    if (!c) return '';
    if (c.nombre.trim()) return c.nombre.trim();
    const grupo = colores.filter((x) => !this.porVariante() || x.variante === c.variante);
    return grupo.length === 1 ? COLOR_UNICO : `Opción ${grupo.indexOf(c) + 1}`;
  }

  // ---------- Guardar ----------
  private validar(): string | null {
    if (!this.marca().trim()) return 'Completá la marca.';
    if (!this.nombre().trim()) return 'Completá el nombre del modelo.';
    if (!this.categoria().trim()) return 'Completá la categoría.';
    const colores = this.colores();
    if (this.porVariante()) {
      if (!this.capacidades().length) return 'Agregá al menos un modelo compatible.';
      if (colores.some((c) => !c.variante || !this.capacidades().includes(c.variante))) return 'Hay colores sin modelo asignado.';
    }
    const claves = colores.map((c, i) => `${this.porVariante() ? c.variante : ''}|${this.nombreFinal(i).toLowerCase()}`);
    if (new Set(claves).size !== claves.length) {
      return this.porVariante() ? 'Hay dos colores con el mismo nombre en un mismo modelo.' : 'Hay dos colores con el mismo nombre.';
    }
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
        this.colores().map((c, i) => ({
          id: c.id,
          nombre: this.nombreFinal(i),
          hex: c.hex,
          imagen_path: c.imagen_path,
          imagen_actualizada: c.imagen_actualizada,
          orden: i + 1,
          variante: this.porVariante() ? c.variante : null,
        })),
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
