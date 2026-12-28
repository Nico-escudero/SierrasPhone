import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminDatos } from '../admin-datos';
import { Condicion, ESTADOS_ESTETICOS, EstadoEstetico, ModeloConColores } from '../../core/tipos';
import { urlImagen } from '../../core/imagenes';
import { normalizar } from '../../core/texto';
import { Icono } from '../icono';
import { AYUDA_SERIE, limpiarSerie, requiereSerie } from '../serie';

export interface ProductoGuardado {
  /** "iPhone 12 128 GB · Negro (Usado) · S/N 3567…" */
  descripcion: string;
  costo: number | null;
  costoMoneda: 'USD' | 'ARS';
}

@Component({
  selector: 'app-admin-producto-form',
  imports: [RouterLink, Icono],
  template: `
    @if (!enDialogo()) {
      <div class="a-cabecera">
        <h1>{{ id() ? 'Editar producto' : 'Nuevo producto' }}</h1>
        <a class="a-btn a-btn--sec" routerLink="/admin/productos">Volver</a>
      </div>
    }

    @if (cargando()) {
      <p class="a-vacio">Cargando…</p>
    } @else {
      <form (submit)="$event.preventDefault(); guardar()" novalidate>
        <div class="a-form-prod">
          <!-- Bloque 1: código de serie, modelo y color -->
          <section class="a-tarjeta a-paso">
            <h2><span>1</span> Producto</h2>

            <!-- Código de serie (dato interno: nunca se muestra en la tienda) -->
            <div class="a-subpaso">
              <h3>Código de serie</h3>
              @if (muestraSerie()) {
                <label class="a-campo">
                  IMEI o número de serie {{ pideSerie() ? '' : '(opcional)' }}
                  <input #campoSerie class="a-input a-input--serie" type="text" autocomplete="off" autocapitalize="characters"
                    spellcheck="false" maxlength="64" placeholder="Escaneá o escribí el código"
                    [attr.aria-required]="pideSerie()" aria-describedby="ayuda-serie"
                    [value]="serie()" (input)="serie.set($any($event.target).value)"
                    (keydown.enter)="$event.preventDefault(); irAModelo()" />
                </label>
                <p id="ayuda-serie" class="a-ayuda">{{ ayudaSerie }} Solo se ve en el panel.</p>
              } @else {
                <p class="a-ayuda">Este producto no lleva código de serie.</p>
              }
            </div>

            <!-- Modelo, color y capacidad -->
            <div class="a-subpaso">
              <h3>Modelo y color</h3>
              @if (modelo(); as m) {
                <div class="a-elegido">
                  <span>{{ m.nombre }} <small class="a-ayuda">· {{ m.marca }} · {{ m.categoria }}</small></span>
                  <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="cambiarModelo()">Cambiar</button>
                </div>

                <!-- Fundas y similares: primero el modelo compatible, después sus colores -->
                @if (porVariante() && m.capacidades.length) {
                  <div class="a-campo">
                    Modelo compatible
                    <div class="a-opciones" role="group" aria-label="Modelo compatible">
                      @for (cap of m.capacidades; track cap) {
                        <button type="button" [attr.aria-pressed]="capacidad() === cap" (click)="elegirVariante(cap)">{{ cap }}</button>
                      }
                    </div>
                  </div>
                }

                @if (porVariante() && !capacidad()) {
                  <p class="a-ayuda">Elegí el modelo compatible para ver sus colores.</p>
                } @else if (coloresVisibles().length) {
                  <div class="a-colores a-colores--compacto" role="group" aria-label="Color">
                    @for (c of coloresVisibles(); track c.id) {
                      <button type="button" [attr.aria-pressed]="colorId() === c.id" (click)="colorId.set(c.id)">
                        @if (img(c.imagen_path, c.imagen_actualizada); as src) {
                          <img [src]="src" alt="" width="56" height="56" loading="lazy" />
                        } @else {
                          <span class="a-colores__sin"><span class="a-punto" [style.background]="c.hex ?? 'transparent'"></span></span>
                        }
                        {{ c.nombre }}
                      </button>
                    }
                  </div>
                } @else {
                  <p class="a-error">{{ porVariante() ? 'Este modelo compatible' : 'Este modelo' }} no tiene colores cargados. Agregalos en “Plantillas”.</p>
                }

                @if (!porVariante() && m.capacidades.length) {
                  <div class="a-campo">
                    Capacidad
                    <div class="a-opciones" role="group" aria-label="Capacidad">
                      @for (cap of m.capacidades; track cap) {
                        <button type="button" [attr.aria-pressed]="capacidad() === cap" (click)="capacidad.set(cap)">{{ cap }}</button>
                      }
                    </div>
                  </div>
                }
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
                  <p class="a-ayuda">No hay modelos activos con ese nombre. Crealo en “Plantillas”.</p>
                }
              }
            </div>
          </section>

          <!-- Bloque 2: condición y, adentro, precio, stock y notas -->
          <section class="a-tarjeta a-paso">
            <h2><span>2</span> Condición</h2>
            <div class="a-opciones" role="group" aria-label="Condición">
              @for (c of condiciones; track c) {
                <button type="button" [attr.aria-pressed]="condicion() === c" (click)="condicion.set(c)">{{ c }}</button>
              }
            </div>

            <!-- Datos del usado -->
            @if (condicion() === 'Usado') {
              <div class="a-fila a-fila--usado a-revelar">
                <label class="a-campo">
                  Batería (%)
                  <input class="a-input" type="number" inputmode="numeric" min="0" max="100" placeholder="Ej: 87"
                    [value]="bateria() ?? ''" (input)="bateria.set(numero($any($event.target).value))" />
                </label>
                <div class="a-campo">
                  Estado estético
                  <div class="a-opciones a-opciones--estado" role="group" aria-label="Estado estético">
                    @for (e of estados; track e) {
                      <button type="button" [attr.aria-pressed]="estado() === e" (click)="estado.set(e)">{{ e }}</button>
                    }
                  </div>
                </div>
              </div>
            }

            <!-- Sub-bloque: precio, stock y notas -->
            <div class="a-subbloque">
              <h3>Precio, stock y notas</h3>
              <div class="a-fila a-fila--montos">
                <div class="a-campo">
                  <label for="precio-producto">Precio <small class="a-ayuda">(no se muestra)</small></label>
                  <div class="a-precio">
                    <input id="precio-producto" class="a-input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00"
                      [value]="precio() ?? ''" (input)="precio.set(decimal($any($event.target).value))" />
                    <div class="a-opciones a-opciones--moneda" role="group" aria-label="Moneda del precio">
                      <button type="button" [attr.aria-pressed]="precioMoneda() === 'USD'" (click)="precioMoneda.set('USD')">US$</button>
                      <button type="button" [attr.aria-pressed]="precioMoneda() === 'ARS'" (click)="precioMoneda.set('ARS')">$ ARS</button>
                    </div>
                  </div>
                </div>
                <div class="a-campo">
                  <label for="costo-producto">Costo <small class="a-ayuda">(solo panel)</small></label>
                  <div class="a-precio">
                    <input id="costo-producto" class="a-input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00"
                      [value]="costo() ?? ''" (input)="costo.set(decimal($any($event.target).value))" />
                    <div class="a-opciones a-opciones--moneda" role="group" aria-label="Moneda del costo">
                      <button type="button" [attr.aria-pressed]="costoMoneda() === 'USD'" (click)="costoMoneda.set('USD')">US$</button>
                      <button type="button" [attr.aria-pressed]="costoMoneda() === 'ARS'" (click)="costoMoneda.set('ARS')">$ ARS</button>
                    </div>
                  </div>
                </div>
              </div>
              <div class="a-fila a-fila--stock">
                <label class="a-campo a-campo--cantidad">
                  Stock
                  <input class="a-input" type="number" inputmode="numeric" min="0"
                    [value]="cantidad()" (input)="cantidad.set(numero($any($event.target).value) ?? 0)" />
                </label>
                <label class="a-campo">
                  <span>Notas internas <small class="a-ayuda">(no se muestran en la tienda)</small></span>
                  <textarea class="a-input" rows="2" [value]="notas()" (input)="notas.set($any($event.target).value)"
                    [attr.placeholder]="enTecnico() ? 'Qué tiene y qué hay que hacerle (se ve en Servicio técnico)' : null"></textarea>
                </label>
              </div>
              @if (enDescuento()) {
                <div class="a-campo a-campo--descuento a-revelar">
                  <label for="precio-descuento">Precio con descuento <small class="a-ayuda">(precio final, en {{ precioMoneda() === 'USD' ? 'US$' : '$ ARS' }})</small></label>
                  <input id="precio-descuento" class="a-input" type="number" inputmode="decimal" min="0" step="0.01"
                    [attr.placeholder]="precio() !== null ? 'Menos de ' + precio() : '0,00'"
                    [value]="precioDescuento() ?? ''" (input)="precioDescuento.set(decimal($any($event.target).value))" />
                </div>
              }
              <div class="a-interruptores a-interruptores--fila">
                <label title="Visible en la tienda"><input class="a-switch" type="checkbox" role="switch" [checked]="visible()"
                  (change)="visible.set($any($event.target).checked)" /><span><app-icono nombre="ojo" [tam]="14" />Visible</span></label>
                <label title="Destacado en la tienda"><input class="a-switch" type="checkbox" role="switch" [checked]="destacado()"
                  (change)="destacado.set($any($event.target).checked)" /><span><app-icono nombre="estrella" [tam]="14" />Destacado</span></label>
                <label title="En descuento"><input class="a-switch" type="checkbox" role="switch" [checked]="enDescuento()"
                  (change)="enDescuento.set($any($event.target).checked)" /><span><app-icono nombre="etiqueta" [tam]="14" />Descuento</span></label>
                <label title="Va al técnico"><input class="a-switch" type="checkbox" role="switch" [checked]="enTecnico()"
                  (change)="enTecnico.set($any($event.target).checked)" /><span><app-icono nombre="tecnico" [tam]="14" />Técnico</span></label>
                @if (condicion() === 'Usado') {
                  <label title="Ofrecer al gremio (precio mayorista, va en la Lista Gremio)"><input class="a-switch" type="checkbox" role="switch" [checked]="enGremio()"
                    (change)="enGremio.set($any($event.target).checked)" /><span><app-icono nombre="maletin" [tam]="14" />Gremio</span></label>
                }
              </div>
              @if (condicion() === 'Usado' && enGremio()) {
                <div class="a-campo a-campo--descuento a-revelar">
                  <label for="precio-gremio">Precio gremio <small class="a-ayuda">(mayorista, en {{ precioMoneda() === 'USD' ? 'US$' : '$ ARS' }} · interno, solo va en la Lista Gremio)</small></label>
                  <input id="precio-gremio" class="a-input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00"
                    [value]="precioGremio() ?? ''" (input)="precioGremio.set(decimal($any($event.target).value))" />
                </div>
              }
              @if (enTecnico()) {
                <p class="a-ayuda">Va a aparecer en “Servicio técnico” con lo que escribas en las notas internas. Mientras esté en el técnico no se muestra en la tienda.</p>
              }
            </div>
          </section>
        </div>

        @if (error()) {
          <p class="a-error" role="alert" style="margin-top:16px">{{ error() }}</p>
        }

        <div class="a-acciones-form">
          @if (enDialogo()) {
            <button class="a-btn a-btn--sec" type="button" (click)="cancelar.emit()">Cancelar</button>
          } @else {
            <a class="a-btn a-btn--sec" routerLink="/admin/productos">Cancelar</a>
          }
          <button class="a-btn" type="submit" [disabled]="guardando() || !modelo()">
            {{ guardando() ? 'Guardando…' : id() ? 'Guardar cambios' : enDialogo() ? 'Cargar al stock' : 'Publicar' }}
          </button>
        </div>
      </form>
    }
  `,
})
export class ProductoForm {
  private readonly datos = inject(AdminDatos);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  /** Viene de la ruta /admin/productos/:id (vacío en "nuevo") */
  readonly id = input<string>();
  /** Dentro de un pop up (ej: equipo recibido en canje): sin cabecera ni navegación; avisa con "guardado" */
  readonly enDialogo = input(false);
  /** Condición con la que arranca un producto nuevo (sin ella no viene ninguna marcada: hay que elegir) */
  readonly condicionInicial = input<Condicion | null>(null);
  /** En pop up: producto cargado (descripción lista para mostrar, y su costo) */
  readonly guardado = output<ProductoGuardado>();
  readonly cancelar = output<void>();

  protected readonly condiciones: Condicion[] = ['Nuevo', 'Usado'];
  protected readonly estados = ESTADOS_ESTETICOS;

  protected readonly modelos = signal<ModeloConColores[]>([]);
  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly error = signal('');

  protected readonly busqueda = signal('');
  protected readonly abierto = signal(false);
  protected readonly resaltado = signal(0);

  protected readonly ayudaSerie = AYUDA_SERIE;
  private readonly campoSerie = viewChild<ElementRef<HTMLInputElement>>('campoSerie');
  private readonly buscador = viewChild<ElementRef<HTMLInputElement>>('buscador');

  protected readonly serie = signal('');
  /** El código que tenía al abrirlo (en edición) */
  private readonly serieOriginal = signal<string | null>(null);

  protected readonly modeloId = signal<string | null>(null);
  protected readonly colorId = signal<string | null>(null);
  protected readonly capacidad = signal<string | null>(null);
  protected readonly condicion = signal<Condicion | null>(null);
  protected readonly bateria = signal<number | null>(null);
  protected readonly estado = signal<EstadoEstetico | null>(null);
  protected readonly cantidad = signal(1);
  protected readonly precio = signal<number | null>(null);
  protected readonly precioMoneda = signal<'USD' | 'ARS'>('USD');
  protected readonly costo = signal<number | null>(null);
  protected readonly costoMoneda = signal<'USD' | 'ARS'>('USD');
  protected readonly notas = signal('');
  protected readonly visible = signal(true);
  protected readonly destacado = signal(false);
  protected readonly enDescuento = signal(false);
  protected readonly precioDescuento = signal<number | null>(null);
  protected readonly enTecnico = signal(false);
  protected readonly enGremio = signal(false);
  protected readonly precioGremio = signal<number | null>(null);

  protected readonly modelo = computed(() => this.modelos().find((m) => m.id === this.modeloId()) ?? null);

  /** La plantilla tiene colores por modelo compatible (fundas): la capacidad es el modelo compatible */
  protected readonly porVariante = computed(() => this.modelo()?.modelo_colores.some((c) => !!c.variante) ?? false);

  /** Colores que se pueden elegir: con variantes, los del modelo compatible elegido + los comunes */
  protected readonly coloresVisibles = computed(() => {
    const m = this.modelo();
    if (!m) return [];
    if (!this.porVariante()) return m.modelo_colores;
    return m.modelo_colores.filter((c) => !c.variante || c.variante === this.capacidad());
  });

  /** Celulares, usados, tablets, compus, AirPods y cables/cargadores Apple */
  protected readonly pideSerie = computed(() => requiereSerie(this.modelo(), this.condicion()));
  /** Al empezar (sin modelo) se pide siempre; después, solo si corresponde o si ya tenía uno */
  protected readonly muestraSerie = computed(() => !this.modelo() || this.pideSerie() || !!this.serieOriginal());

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

  /** Enter en el código de serie: pasa al buscador de modelo (los lectores de código mandan Enter al final) */
  protected irAModelo(): void {
    this.buscador()?.nativeElement.focus();
  }

  private async cargar(): Promise<void> {
    try {
      this.modelos.set(await this.datos.modelos());
      const id = this.id();
      // El router (bindToComponentInputs) pasa undefined a los inputs que no vienen en la URL
      if (!id) this.condicion.set(this.condicionInicial() ?? null);
      if (id) {
        const p = await this.datos.producto(id);
        this.serie.set(p.codigo_serie ?? '');
        this.serieOriginal.set(p.codigo_serie);
        this.modeloId.set(p.modelo_id);
        this.colorId.set(p.color_id);
        this.capacidad.set(p.capacidad);
        this.condicion.set(p.condicion);
        this.bateria.set(p.bateria);
        this.estado.set(p.estado_estetico);
        this.cantidad.set(p.cantidad);
        this.precio.set(p.precio);
        this.precioMoneda.set(p.precio_moneda);
        this.costo.set(p.costo);
        this.costoMoneda.set(p.costo_moneda);
        this.notas.set(p.notas ?? '');
        this.visible.set(p.visible);
        this.destacado.set(p.destacado);
        this.precioDescuento.set(p.precio_descuento);
        this.enDescuento.set(p.precio_descuento !== null);
        this.enTecnico.set(p.en_tecnico);
        this.precioGremio.set(p.precio_gremio);
        this.enGremio.set(p.precio_gremio !== null);
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
      // Producto nuevo: el cursor arranca en el código de serie
      if (!this.id()) afterNextRender(() => this.campoSerie()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  protected img(path: string | null, version: string | null) {
    return urlImagen(path, version);
  }

  /** Número con decimales (precio); vacío = sin precio */
  protected decimal(valor: string): number | null {
    if (valor === '') return null;
    const n = Math.round(Number(valor) * 100) / 100;
    return Number.isFinite(n) ? n : null;
  }

  protected numero(valor: string): number | null {
    if (valor === '') return null;
    const n = Math.round(Number(valor));
    return Number.isFinite(n) ? n : null;
  }

  protected elegirModelo(m: ModeloConColores): void {
    this.modeloId.set(m.id);
    this.colorId.set(null);
    this.capacidad.set(null);
    if (m.capacidades.length === 1) this.elegirVariante(m.capacidades[0]);
    else if (!this.porVariante() && m.modelo_colores.length === 1) this.colorId.set(m.modelo_colores[0].id);
    this.abierto.set(false);
    this.busqueda.set('');
    this.error.set('');
  }

  /** Al cambiar de modelo compatible, el color elegido se descarta si no es de ese modelo */
  protected elegirVariante(cap: string): void {
    this.capacidad.set(cap);
    const visibles = this.coloresVisibles();
    if (!visibles.some((c) => c.id === this.colorId())) this.colorId.set(visibles.length === 1 ? visibles[0].id : null);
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
      this.verResaltado();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.resaltado.update((i) => (i - 1 + total) % total);
      this.verResaltado();
    } else if (e.key === 'Enter' && this.abierto()) {
      e.preventDefault();
      this.elegirModelo(this.sugerencias()[this.resaltado()]);
    } else if (e.key === 'Escape') {
      this.abierto.set(false);
    }
  }

  /** Con las flechas, la lista se desplaza para que la sugerencia resaltada quede a la vista */
  private verResaltado(): void {
    afterNextRender(() => document.getElementById(`sug-${this.resaltado()}`)?.scrollIntoView({ block: 'nearest' }), {
      injector: this.injector,
    });
  }

  private validar(): string | null {
    const m = this.modelo();
    const serie = limpiarSerie(this.serie());
    if (this.pideSerie() && !serie) return 'Cargá el código de serie (IMEI o número de serie).';
    if (serie && serie.length < 4) return 'El código de serie es demasiado corto.';
    if (!m) return 'Elegí un modelo.';
    if (this.porVariante() && !this.capacidad()) return 'Elegí el modelo compatible.';
    if (!this.colorId()) return 'Elegí un color.';
    if (m.capacidades.length && !this.capacidad()) return 'Elegí una capacidad.';
    if (!this.condicion()) return 'Elegí la condición (Nuevo o Usado).';
    if (this.condicion() === 'Usado') {
      const b = this.bateria();
      if (b === null || b < 0 || b > 100) return 'Cargá la batería (de 0 a 100 %).';
      if (!this.estado()) return 'Elegí el estado estético.';
    }
    if (this.cantidad() < 0) return 'La cantidad no puede ser negativa.';
    const precio = this.precio();
    if (precio !== null && precio < 0) return 'El precio no puede ser negativo.';
    const costo = this.costo();
    if (costo !== null && costo < 0) return 'El costo no puede ser negativo.';
    if (this.enDescuento()) {
      const d = this.precioDescuento();
      if (precio === null) return 'Cargá el precio antes de ponerle descuento.';
      if (d === null) return 'Cargá el precio con descuento.';
      if (d < 0 || d >= precio) return 'El precio con descuento tiene que ser menor que el precio.';
    }
    if (this.condicion() === 'Usado' && this.enGremio()) {
      const g = this.precioGremio();
      if (g === null) return 'Cargá el precio para el gremio.';
      if (g < 0) return 'El precio gremio no puede ser negativo.';
    }
    if (this.enTecnico() && !this.notas().trim()) return 'Contá en las notas internas qué hay que hacerle en el técnico.';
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
        codigo_serie: this.muestraSerie() ? limpiarSerie(this.serie()) || null : null,
        modelo_id: m.id,
        color_id: this.colorId()!,
        capacidad: m.capacidades.length ? this.capacidad() : null,
        condicion: this.condicion()!,
        bateria: usado ? this.bateria() : null,
        estado_estetico: usado ? this.estado() : null,
        cantidad: this.cantidad(),
        precio: this.precio(),
        precio_moneda: this.precioMoneda(),
        costo: this.costo(),
        costo_moneda: this.costoMoneda(),
        notas: this.notas().trim() || null,
        visible: this.visible(),
        destacado: this.destacado(),
        precio_descuento: this.enDescuento() ? this.precioDescuento() : null,
        en_tecnico: this.enTecnico(),
        precio_gremio: usado && this.enGremio() ? this.precioGremio() : null,
      });
      if (this.enDialogo()) {
        const color = m.modelo_colores.find((c) => c.id === this.colorId());
        const serie = limpiarSerie(this.serie());
        const nombre = [m.nombre, m.capacidades.length ? this.capacidad() : null].filter(Boolean).join(' ');
        this.guardado.emit({
          descripcion: `${nombre}${color ? ' · ' + color.nombre : ''}${usado ? ' (Usado)' : ''}${serie ? ' · S/N ' + serie : ''}`,
          costo: this.costo(),
          costoMoneda: this.costoMoneda(),
        });
      } else {
        this.router.navigateByUrl('/admin/productos');
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.guardando.set(false);
    }
  }
}
