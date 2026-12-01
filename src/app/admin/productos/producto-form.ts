import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminDatos } from '../admin-datos';
import { Condicion, ESTADOS_ESTETICOS, EstadoEstetico, ModeloConColores } from '../../core/tipos';
import { urlImagen } from '../../core/imagenes';
import { normalizar } from '../../core/texto';

@Component({
  selector: 'app-admin-producto-form',
  imports: [RouterLink],
  template: `
    <div class="a-cabecera">
      <h1>{{ id() ? 'Editar producto' : 'Nuevo producto' }}</h1>
      <a class="a-btn a-btn--sec" routerLink="/admin/productos">Volver</a>
    </div>

    @if (cargando()) {
      <p class="a-vacio">Cargando…</p>
    } @else {
      <form (submit)="$event.preventDefault(); guardar()" novalidate>
        <!-- 1. Modelo -->
        <section class="a-tarjeta a-paso">
          <h2><span>1</span> Modelo</h2>
          @if (modelo(); as m) {
            <div class="a-elegido">
              <span>{{ m.nombre }} <small class="a-ayuda">· {{ m.marca }} · {{ m.categoria }}</small></span>
              <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="cambiarModelo()">Cambiar</button>
            </div>
          } @else {
            <div class="a-buscador">
              <input #buscador class="a-input" type="text" role="combobox" autocomplete="off"
                placeholder="Escribí el modelo: iPhone 15, AirPods…" aria-label="Buscar modelo"
                aria-controls="sugerencias-modelo" aria-autocomplete="list"
                [attr.aria-expanded]="abierto() && sugerencias().length > 0"
                [attr.aria-activedescendant]="abierto() && sugerencias().length ? 'sug-' + resaltado() : null"
                [value]="busqueda()"
                (input)="busqueda.set($any($event.target).value); abierto.set(true); resaltado.set(0)"
                (focus)="abierto.set(true)"
                (blur)="cerrarSugerencias()"
                (keydown)="teclaBuscador($event)" />
              @if (abierto() && sugerencias().length) {
                <ul id="sugerencias-modelo" class="a-sugerencias" role="listbox" aria-label="Modelos">
                  @for (m of sugerencias(); track m.id; let i = $index) {
                    <li [id]="'sug-' + i" role="option" [attr.aria-selected]="i === resaltado()"
                      (mousedown)="$event.preventDefault(); elegirModelo(m)" (mouseenter)="resaltado.set(i)">
                      <span>{{ m.nombre }}</span><small>{{ m.categoria }}</small>
                    </li>
                  }
                </ul>
              }
            </div>
            @if (busqueda() && !sugerencias().length) {
              <p class="a-ayuda">No hay modelos activos con ese nombre. Crealo en “Modelos”.</p>
            }
          }
        </section>

        @if (modelo(); as m) {
          <!-- 2. Color -->
          <section class="a-tarjeta a-paso">
            <h2><span>2</span> Color</h2>
            @if (m.modelo_colores.length) {
              <div class="a-colores" role="group" aria-label="Color">
                @for (c of m.modelo_colores; track c.id) {
                  <button type="button" [attr.aria-pressed]="colorId() === c.id" (click)="colorId.set(c.id)">
                    @if (img(c.imagen_path, c.imagen_actualizada); as src) {
                      <img [src]="src" alt="" width="80" height="80" loading="lazy" />
                    } @else {
                      <span class="a-colores__sin"><span class="a-punto" [style.background]="c.hex ?? 'transparent'"></span></span>
                    }
                    {{ c.nombre }}
                  </button>
                }
              </div>
            } @else {
              <p class="a-error">Este modelo no tiene colores cargados. Agregalos en “Modelos”.</p>
            }
          </section>

          <!-- 3. Capacidad -->
          @if (m.capacidades.length) {
            <section class="a-tarjeta a-paso">
              <h2><span>3</span> Capacidad</h2>
              <div class="a-opciones" role="group" aria-label="Capacidad">
                @for (cap of m.capacidades; track cap) {
                  <button type="button" [attr.aria-pressed]="capacidad() === cap" (click)="capacidad.set(cap)">{{ cap }}</button>
                }
              </div>
            </section>
          }

          <!-- 4. Condición -->
          <section class="a-tarjeta a-paso">
            <h2><span>{{ m.capacidades.length ? 4 : 3 }}</span> Condición</h2>
            <div class="a-opciones" role="group" aria-label="Condición">
              @for (c of condiciones; track c) {
                <button type="button" [attr.aria-pressed]="condicion() === c" (click)="condicion.set(c)">{{ c }}</button>
              }
            </div>

            <!-- 5. Datos del usado -->
            @if (condicion() === 'Usado') {
              <div class="a-fila a-revelar">
                <label class="a-campo">
                  Batería (%)
                  <input class="a-input" type="number" inputmode="numeric" min="0" max="100" placeholder="Ej: 87"
                    [value]="bateria() ?? ''" (input)="bateria.set(numero($any($event.target).value))" />
                </label>
              </div>
              <div class="a-campo a-revelar">
                Estado estético
                <div class="a-opciones" role="group" aria-label="Estado estético">
                  @for (e of estados; track e) {
                    <button type="button" [attr.aria-pressed]="estado() === e" (click)="estado.set(e)">{{ e }}</button>
                  }
                </div>
              </div>
            }
          </section>

          <!-- 6. Stock y publicación -->
          <section class="a-tarjeta a-paso">
            <h2><span>{{ m.capacidades.length ? 5 : 4 }}</span> Stock y notas</h2>
            <div class="a-fila">
              <label class="a-campo">
                Cantidad
                <input class="a-input" type="number" inputmode="numeric" min="0"
                  [value]="cantidad()" (input)="cantidad.set(numero($any($event.target).value) ?? 0)" />
              </label>
            </div>
            <label class="a-campo">
              Notas internas (no se muestran en la tienda)
              <textarea class="a-input" [value]="notas()" (input)="notas.set($any($event.target).value)"></textarea>
            </label>
            <div class="a-interruptores">
              <label><input class="a-switch" type="checkbox" role="switch" [checked]="visible()"
                (change)="visible.set($any($event.target).checked)" /> Visible en la tienda</label>
              <label><input class="a-switch" type="checkbox" role="switch" [checked]="destacado()"
                (change)="destacado.set($any($event.target).checked)" /> Destacado</label>
            </div>
          </section>
        }

        @if (error()) {
          <p class="a-error" role="alert" style="margin-top:16px">{{ error() }}</p>
        }

        <div class="a-acciones-form">
          <a class="a-btn a-btn--sec" routerLink="/admin/productos">Cancelar</a>
          <button class="a-btn" type="submit" [disabled]="guardando() || !modelo()">
            {{ guardando() ? 'Guardando…' : id() ? 'Guardar cambios' : 'Publicar' }}
          </button>
        </div>
      </form>
    }
  `,
})
export class ProductoForm {
  private readonly datos = inject(AdminDatos);
  private readonly router = inject(Router);

  /** Viene de la ruta /admin/productos/:id (vacío en "nuevo") */
  readonly id = input<string>();

  protected readonly condiciones: Condicion[] = ['Nuevo', 'Usado'];
  protected readonly estados = ESTADOS_ESTETICOS;

  protected readonly modelos = signal<ModeloConColores[]>([]);
  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly error = signal('');

  protected readonly busqueda = signal('');
  protected readonly abierto = signal(false);
  protected readonly resaltado = signal(0);

  protected readonly modeloId = signal<string | null>(null);
  protected readonly colorId = signal<string | null>(null);
  protected readonly capacidad = signal<string | null>(null);
  protected readonly condicion = signal<Condicion>('Nuevo');
  protected readonly bateria = signal<number | null>(null);
  protected readonly estado = signal<EstadoEstetico | null>(null);
  protected readonly cantidad = signal(1);
  protected readonly notas = signal('');
  protected readonly visible = signal(true);
  protected readonly destacado = signal(false);

  protected readonly modelo = computed(() => this.modelos().find((m) => m.id === this.modeloId()) ?? null);

  protected readonly sugerencias = computed(() => {
    const terminos = normalizar(this.busqueda()).split(/\s+/).filter(Boolean);
    return this.modelos()
      .filter((m) => m.activo)
      .filter((m) => {
        const texto = normalizar(`${m.marca} ${m.nombre} ${m.categoria}`);
        return terminos.every((t) => texto.includes(t));
      })
      .slice(0, 12);
  });

  constructor() {
    queueMicrotask(() => this.cargar());
  }

  private async cargar(): Promise<void> {
    try {
      this.modelos.set(await this.datos.modelos());
      const id = this.id();
      if (id) {
        const p = await this.datos.producto(id);
        this.modeloId.set(p.modelo_id);
        this.colorId.set(p.color_id);
        this.capacidad.set(p.capacidad);
        this.condicion.set(p.condicion);
        this.bateria.set(p.bateria);
        this.estado.set(p.estado_estetico);
        this.cantidad.set(p.cantidad);
        this.notas.set(p.notas ?? '');
        this.visible.set(p.visible);
        this.destacado.set(p.destacado);
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  protected img(path: string | null, version: string | null) {
    return urlImagen(path, version);
  }

  protected numero(valor: string): number | null {
    if (valor === '') return null;
    const n = Math.round(Number(valor));
    return Number.isFinite(n) ? n : null;
  }

  protected elegirModelo(m: ModeloConColores): void {
    this.modeloId.set(m.id);
    this.colorId.set(m.modelo_colores.length === 1 ? m.modelo_colores[0].id : null);
    this.capacidad.set(m.capacidades.length === 1 ? m.capacidades[0] : null);
    this.abierto.set(false);
    this.busqueda.set('');
    this.error.set('');
  }

  protected cambiarModelo(): void {
    this.modeloId.set(null);
    this.colorId.set(null);
    this.capacidad.set(null);
  }

  protected cerrarSugerencias(): void {
    setTimeout(() => this.abierto.set(false), 120);
  }

  protected teclaBuscador(e: KeyboardEvent): void {
    const total = this.sugerencias().length;
    if (!total) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.abierto.set(true);
      this.resaltado.update((i) => (i + 1) % total);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.resaltado.update((i) => (i - 1 + total) % total);
    } else if (e.key === 'Enter' && this.abierto()) {
      e.preventDefault();
      this.elegirModelo(this.sugerencias()[this.resaltado()]);
    } else if (e.key === 'Escape') {
      this.abierto.set(false);
    }
  }

  private validar(): string | null {
    const m = this.modelo();
    if (!m) return 'Elegí un modelo.';
    if (!this.colorId()) return 'Elegí un color.';
    if (m.capacidades.length && !this.capacidad()) return 'Elegí una capacidad.';
    if (this.condicion() === 'Usado') {
      const b = this.bateria();
      if (b === null || b < 0 || b > 100) return 'Cargá la batería (de 0 a 100 %).';
      if (!this.estado()) return 'Elegí el estado estético.';
    }
    if (this.cantidad() < 0) return 'La cantidad no puede ser negativa.';
    return null;
  }

  protected async guardar(): Promise<void> {
    const problema = this.validar();
    if (problema) {
      this.error.set(problema);
      return;
    }
    const m = this.modelo()!;
    const usado = this.condicion() === 'Usado';
    this.guardando.set(true);
    this.error.set('');
    try {
      await this.datos.guardarProducto(this.id() ?? null, {
        modelo_id: m.id,
        color_id: this.colorId()!,
        capacidad: m.capacidades.length ? this.capacidad() : null,
        condicion: this.condicion(),
        bateria: usado ? this.bateria() : null,
        estado_estetico: usado ? this.estado() : null,
        cantidad: this.cantidad(),
        notas: this.notas().trim() || null,
        visible: this.visible(),
        destacado: this.destacado(),
      });
      this.router.navigateByUrl('/admin/productos');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.guardando.set(false);
    }
  }
}
