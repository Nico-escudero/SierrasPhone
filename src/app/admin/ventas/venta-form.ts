import { Component, ElementRef, OnInit, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AdminDatos, ProductoConModelo } from '../admin-datos';
import { GestionDatos, ItemNuevo, PagoNuevo, VentaCompleta, VentaNueva } from '../gestion-datos';
import { DolarService } from '../dolar';
import { PerfilService } from '../perfil';
import { Cliente, CuentaCobro, METODOS_PAGO, MetodoPago, Moneda, MonedaPago, Staff } from '../../core/tipos';
import { normalizar } from '../../core/texto';
import { Icono } from '../icono';
import { ClienteForm } from '../clientes/cliente-form';
import { filtrarClientes } from '../clientes/clientes-lista';
import { limpiarSerie } from '../serie';
import { aLocalInput, descripcionProducto, dinero } from './ventas-util';

interface ItemCarrito {
  /** Clave estable para la lista */
  clave: string;
  /** Producto del inventario (null si ya no existe o la venta se cargó sin vincular) */
  producto: ProductoConModelo | null;
  productoId: string | null;
  descripcion: string;
  codigoSerie: string | null;
  precioLista: number | null;
  costo: number | null;
  costoMoneda: Moneda;
  categoria: string | null;
  precio: number | null;
  moneda: Moneda;
  cantidad: number;
  /** Máximo que se puede vender (stock + lo que esta venta ya había descontado) */
  max: number;
}

interface PagoCarga {
  clave: number;
  metodo: MetodoPago;
  moneda: MonedaPago;
  monto: number | null;
  /** Solo transferencias: cuenta donde entra */
  cuentaId: string | null;
  /** Solo canje: equipo recibido */
  detalle: string;
}

@Component({
  selector: 'app-admin-venta-form',
  imports: [RouterLink, Icono, ClienteForm],
  template: `
    <div class="a-cabecera">
      <div>
        <h1>{{ id() ? 'Editar venta' + (numeroVenta() ? ' #' + numeroVenta() : '') : 'Nueva venta' }}</h1>
        <p class="a-ayuda">
          @if (id()) { Corregí lo que haga falta. Si la venta ya descontó stock, se ajusta solo. }
          @else { Buscá productos y completá la orden. }
        </p>
      </div>
      <a class="a-btn a-btn--sec" routerLink="/admin/ventas">Volver</a>
    </div>

    @if (cargando()) {
      <p class="a-vacio" role="status">Cargando…</p>
    } @else {
      <form class="a-venta" (submit)="$event.preventDefault()" novalidate>
        <!-- Columna izquierda: buscador de productos -->
        <div class="a-venta__izq">
          <section class="a-tarjeta a-venta__bloque">
            <div class="a-venta__titulo">
              <h2><app-icono nombre="buscar" /> Buscar producto</h2>
              <label class="a-venta__auto" title="Agrega el producto apenas el código de serie coincide (para lector de códigos)">
                Auto-agregar
                <input class="a-switch" type="checkbox" role="switch" [checked]="autoAgregar()"
                  (change)="autoAgregar.set($any($event.target).checked)" />
              </label>
            </div>
            <p class="a-ayuda">Nombre, código de serie, color o capacidad.</p>
            <label class="a-busqueda a-busqueda--ancha">
              <app-icono nombre="buscar" />
              <input #buscador class="a-input" type="search" autocomplete="off" placeholder="Ej: iPhone 15, AirPods, 3567…"
                aria-label="Buscar producto" [value]="busqueda()" (input)="buscar($any($event.target).value)"
                (keydown.enter)="$event.preventDefault(); agregarPrimero()" />
            </label>

            @if (busqueda().trim()) {
              @if (resultados().length) {
                <ul class="a-resultados" aria-label="Productos encontrados">
                  <li class="a-resultados__cabeza" aria-hidden="true"><span>Producto</span><span>S/N</span><span>Precio</span><span></span></li>
                  @for (p of resultados(); track p.id) {
                    <li>
                      <button type="button" (click)="agregar(p)" [disabled]="disponible(p) <= 0">
                        <span>
                          {{ descripcion(p) }}
                          <small [class.a-resultados__agotado]="disponible(p) <= 0">
                            ({{ disponible(p) > 0 ? disponible(p) + ' disponible' + (disponible(p) === 1 ? '' : 's') : 'ya en el carrito' }})
                          </small>
                        </span>
                        <span class="a-serie">{{ p.codigo_serie ?? '—' }}</span>
                        <span class="a-resultados__precio">{{ p.precio !== null ? dinero(p.precio, p.precio_moneda) : 'Sin precio' }}</span>
                        <span class="a-resultados__mas" aria-hidden="true"><app-icono nombre="mas" [tam]="14" /></span>
                      </button>
                    </li>
                  }
                </ul>
              } @else {
                <p class="a-ayuda" style="margin-top:10px">No hay productos en stock que coincidan.</p>
              }
            } @else {
              <p class="a-ayuda" style="margin-top:10px">{{ enStock().length }} productos con stock.</p>
            }
          </section>
        </div>

        <!-- Columna derecha: la orden -->
        <div class="a-venta__der">
          <!-- Fecha -->
          <section class="a-tarjeta a-venta__bloque">
            <h2 class="a-venta__titulo"><span><app-icono nombre="calendario" /> Fecha y hora</span></h2>
            <div class="a-opciones a-opciones--mitad" role="group" aria-label="Fecha">
              <button type="button" [attr.aria-pressed]="!conFecha()" (click)="conFecha.set(false)">Sin fecha</button>
              <button type="button" [attr.aria-pressed]="conFecha()" (click)="conFecha.set(true)">Con fecha</button>
            </div>
            @if (conFecha()) {
              <label class="a-campo">
                Elegí fecha y hora
                <input class="a-input" type="datetime-local" [value]="fecha()" (input)="fecha.set($any($event.target).value)" />
              </label>
              <div class="a-chips">
                <button type="button" (click)="moverDia(0)">Hoy</button>
                <button type="button" (click)="moverDia(1)">Mañana</button>
                <button type="button" (click)="moverDia(2)">Pasado mañana</button>
              </div>
            } @else {
              <p class="a-ayuda">Se registra con la fecha y hora en que la guardes.</p>
            }
          </section>

          <!-- Carrito -->
          <section class="a-tarjeta a-venta__bloque">
            <h2 class="a-venta__titulo">
              <span><app-icono nombre="carrito" /> Carrito @if (carrito().length) { <b class="a-contador">{{ carrito().length }}</b> }</span>
            </h2>
            @if (!carrito().length) {
              <p class="a-vacio a-vacio--chico">Aún no hay productos en el carrito.</p>
            } @else {
              <ul class="a-carrito">
                <li class="a-carrito__cabeza" aria-hidden="true">
                  <span>Producto</span><span>Precio</span><span>Cant.</span><span>Subtotal</span><span></span>
                </li>
                @for (it of carrito(); track it.clave; let i = $index) {
                  <li>
                    <div class="a-carrito__prod">
                      <strong>{{ it.descripcion }}</strong>
                      @if (it.codigoSerie) { <span class="a-serie">S/N {{ it.codigoSerie }}</span> }
                      @if (it.precioLista && it.precio !== null && it.precio < it.precioLista && it.moneda === it.producto?.precio_moneda) {
                        <span class="a-ayuda">Lista {{ dinero(it.precioLista, it.moneda) }} · desc. {{ dinero(it.precioLista - it.precio, it.moneda) }}</span>
                      }
                    </div>
                    <div class="a-carrito__precio">
                      <input class="a-input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0"
                        [attr.aria-label]="'Precio de ' + it.descripcion"
                        [value]="it.precio ?? ''" (input)="cambiarItem(i, { precio: numero($any($event.target).value) })" />
                      <button type="button" class="a-moneda" (click)="cambiarMoneda(i)"
                        [attr.aria-label]="'Moneda: ' + it.moneda + '. Cambiar'">{{ it.moneda }}</button>
                    </div>
                    <div class="a-carrito__cant">
                      <input class="a-input" type="number" inputmode="numeric" min="1" [max]="it.max"
                        [attr.aria-label]="'Cantidad de ' + it.descripcion"
                        [value]="it.cantidad" (input)="cambiarCantidad(i, $any($event.target).value)" />
                    </div>
                    <div class="a-carrito__sub">{{ it.precio ? dinero(it.precio * it.cantidad, it.moneda) : '—' }}</div>
                    <button type="button" class="a-btn a-btn--texto a-btn--chico" (click)="quitar(i)"
                      [attr.aria-label]="'Quitar ' + it.descripcion"><app-icono nombre="borrar" [tam]="14" /></button>
                  </li>
                }
              </ul>
            }
          </section>

          <!-- Vendedor -->
          <section class="a-tarjeta a-venta__bloque">
            <h2 class="a-venta__titulo"><span><app-icono nombre="staff" /> Vendedor y comisión</span></h2>
            <div class="a-venta__vendedor">
              <label class="a-campo">
                Vendedor
                <select class="a-input" [value]="vendedorId() ?? ''" (change)="vendedorId.set($any($event.target).value || null)">
                  <option value="">Sin vendedor</option>
                  @for (s of staff(); track s.id) { <option [value]="s.id">{{ s.nombre }}</option> }
                </select>
              </label>
              <label class="a-campo">
                Comisión
                <input class="a-input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00"
                  [value]="comision() ?? ''" (input)="comision.set(numero($any($event.target).value))" />
              </label>
              <label class="a-campo">
                Moneda
                <select class="a-input" [value]="comisionMoneda()" (change)="comisionMoneda.set($any($event.target).value)">
                  <option value="USD">US$</option>
                  <option value="ARS">$ ARS</option>
                </select>
              </label>
            </div>
            @if (!staff().length) {
              <p class="a-ayuda">Cargá personas en “Staff” para elegirlas como vendedor.</p>
            }
          </section>

          <!-- Cliente -->
          <section class="a-tarjeta a-venta__bloque">
            <div class="a-venta__titulo">
              <h2><app-icono nombre="persona" /> Cliente</h2>
            </div>
            @if (cliente(); as c) {
              <div class="a-elegido">
                <span>{{ c.nombre }} <small class="a-ayuda">· DNI {{ c.dni }}{{ c.celular ? ' · ' + c.celular : '' }}</small></span>
                <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="clienteId.set(null)">Cambiar</button>
              </div>
            } @else {
              <div class="a-buscador">
                <input class="a-input" type="search" autocomplete="off" placeholder="Escribí nombre, apellido o DNI…"
                  aria-label="Buscar cliente" role="combobox" aria-controls="sug-clientes" aria-autocomplete="list"
                  [attr.aria-expanded]="clienteAbierto() && sugClientes().length > 0"
                  [value]="busquedaCliente()" (input)="busquedaCliente.set($any($event.target).value); clienteAbierto.set(true)"
                  (focus)="clienteAbierto.set(true)" (blur)="cerrarClientes()" />
                @if (clienteAbierto() && sugClientes().length) {
                  <ul id="sug-clientes" class="a-sugerencias" role="listbox" aria-label="Clientes">
                    @for (c of sugClientes(); track c.id) {
                      <li role="option" aria-selected="false" (mousedown)="$event.preventDefault(); elegirCliente(c)">
                        <span>{{ c.nombre }}</span><small>DNI {{ c.dni }}</small>
                      </li>
                    }
                  </ul>
                }
              </div>
              <!-- Único acceso al alta de cliente (abre el pop up) -->
              <p class="a-ayuda">
                @if (busquedaCliente().trim() && !sugClientes().length) { No hay clientes con ese dato. }
                <button class="a-btn a-btn--texto a-btn--chico" type="button" (click)="abrirNuevoCliente()"><app-icono nombre="mas" [tam]="14" /> Cargar cliente nuevo</button>
              </p>
            }
          </section>

          <!-- Pagos -->
          <section class="a-tarjeta a-venta__bloque">
            <h2 class="a-venta__titulo"><span><app-icono nombre="tarjeta" /> Métodos de pago</span></h2>
            <div class="a-chips a-chips--envolver" role="group" aria-label="Agregar método de pago">
              @for (m of metodos; track m.metodo) {
                <button type="button" (click)="agregarPago(m.metodo, m.moneda)">
                  <app-icono nombre="mas" [tam]="12" /> {{ m.metodo }} <span>{{ m.moneda }}</span>
                </button>
              }
            </div>
            @if (!pagos().length) {
              <p class="a-vacio a-vacio--chico">Tocá un método para indicar cómo se paga esta venta.</p>
            } @else {
              <ul class="a-pagos">
                @for (p of pagos(); track p.clave; let i = $index) {
                  <li [class.a-pagos__con-cuenta]="p.metodo === 'Transferencia' || p.metodo === 'Canje'">
                    <span class="a-pagos__metodo">{{ p.metodo }}</span>
                    @if (p.metodo === 'Transferencia') {
                      <select class="a-input a-pagos__cuenta" [attr.aria-label]="'Cuenta de la transferencia'"
                        [class.a-input--falta]="!p.cuentaId" [value]="p.cuentaId ?? ''"
                        (change)="cambiarCuenta(i, $any($event.target).value || null)">
                        <option value="">Elegí la cuenta…</option>
                        @for (c of cuentas(); track c.id) { <option [value]="c.id">{{ c.nombre }}</option> }
                      </select>
                    }
                    @if (p.metodo === 'Canje') {
                      <input class="a-input a-pagos__cuenta" type="text" placeholder="Equipo recibido (ej: iPhone 12 128 GB)"
                        aria-label="Equipo recibido en canje" [class.a-input--falta]="!p.detalle.trim()" [value]="p.detalle"
                        (input)="cambiarDetalle(i, $any($event.target).value)" />
                    }
                    <label class="a-pagos__monto">
                      <span>{{ p.moneda === 'ARS' ? '$' : p.moneda }}</span>
                      <input class="a-input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00"
                        [attr.aria-label]="'Monto en ' + p.metodo" [value]="p.monto ?? ''"
                        (input)="cambiarPago(i, numero($any($event.target).value))" />
                    </label>
                    <button type="button" class="a-btn a-btn--texto a-btn--chico" (click)="quitarPago(i)"
                      [attr.aria-label]="'Quitar pago ' + p.metodo"><app-icono nombre="borrar" [tam]="14" /></button>
                  </li>
                }
              </ul>
            }
            <p class="a-ayuda">Si los pagos no cubren el total (o lo superan), la diferencia queda indicada en la venta.</p>
          </section>

          <!-- Notas -->
          <section class="a-tarjeta a-venta__bloque">
            <h2 class="a-venta__titulo"><span><app-icono nombre="editar" /> Notas</span></h2>
            <label class="a-campo">
              Observaciones (cliente / general)
              <textarea class="a-input" placeholder="Notas generales de la orden…" [value]="observaciones()"
                (input)="observaciones.set($any($event.target).value)"></textarea>
            </label>
            <label class="a-campo">
              Instrucciones de retiro
              <textarea class="a-input" placeholder="Ej: retira por mostrador, preguntar por Lucas…" [value]="pickup()"
                (input)="pickup.set($any($event.target).value)"></textarea>
            </label>
            <label class="a-campo">
              Notas internas (staff)
              <textarea class="a-input" placeholder="Solo para el equipo…" [value]="notasInternas()"
                (input)="notasInternas.set($any($event.target).value)"></textarea>
            </label>
          </section>

          <!-- Total y acciones -->
          <div class="a-venta__total">
            <div class="a-venta__cifras">
              <span class="a-venta__rotulo">Total</span>
              <strong>{{ dinero(totalUsd(), 'USD') }}</strong>
              <span class="a-ayuda">
                @if (tc()) { ≈ {{ dinero(totalUsd() * tc()!, 'ARS') }} } @else { Sin tipo de cambio }
              </span>
            </div>
            <span class="a-pastilla a-venta__estado-pago" [class.a-pastilla--off]="estadoPago().alerta">{{ estadoPago().texto }}</span>

            @if (id()) {
              <label class="a-campo a-venta__motivo">
                Motivo de la corrección (opcional, queda en el historial)
                <input class="a-input" type="text" placeholder="Ej: precio mal cargado" [value]="motivo()"
                  (input)="motivo.set($any($event.target).value)" />
              </label>
            }

            @if (error()) {
              <p class="a-error a-venta__error" role="alert">{{ error() }}</p>
            }

            <div class="a-venta__botones">
              @if (id() && estadoOriginal() === 'publicada') {
                <a class="a-btn a-btn--sec" routerLink="/admin/ventas">Cancelar</a>
                <button class="a-btn" type="button" (click)="guardar('publicada')" [disabled]="guardando()">
                  {{ guardando() ? 'Guardando…' : 'Guardar cambios' }}
                </button>
              } @else {
                <button class="a-btn a-btn--sec" type="button" (click)="guardar('borrador')" [disabled]="guardando()">
                  {{ id() ? 'Guardar como borrador' : 'Guardar borrador' }}
                </button>
                <button class="a-btn" type="button" (click)="guardar('publicada')" [disabled]="guardando()">
                  {{ guardando() ? 'Guardando…' : 'Registrar venta' }}
                </button>
              }
            </div>
          </div>
        </div>
      </form>
    }

    <!-- Cliente nuevo: pop up (fuera del <form> de la venta: el de cliente tiene su propio <form>) -->
    <dialog #dialogoCliente class="a-dialogo a-dialogo--form" aria-labelledby="nuevo-cliente-titulo" (close)="nuevoCliente.set(false)">
      <div class="a-dialogo__cabeza">
        <h2 id="nuevo-cliente-titulo">Nuevo cliente</h2>
        <button class="a-icono-btn" type="button" aria-label="Cerrar" (click)="dialogoCliente.close()"><app-icono nombre="cerrar" /></button>
      </div>
      @if (nuevoCliente()) {
        <p class="a-ayuda" style="margin-bottom:12px">Completá los datos. Se valida que el DNI no exista ya.</p>
        <app-cliente-form [sugerido]="busquedaCliente()" (guardado)="clienteCreado($event)" (cancelar)="dialogoCliente.close()" />
      }
    </dialog>
  `,
})
export class VentaForm implements OnInit {
  /** Con id: edita esa venta (ruta ventas/:id/editar) */
  readonly id = input<string>();

  private readonly datos = inject(AdminDatos);
  private readonly gestion = inject(GestionDatos);
  private readonly dolar = inject(DolarService);
  private readonly router = inject(Router);
  private readonly perfil = inject(PerfilService);
  private readonly buscador = viewChild<ElementRef<HTMLInputElement>>('buscador');
  private readonly dialogoCliente = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoCliente');

  protected readonly metodos = METODOS_PAGO;
  protected readonly dinero = dinero;

  protected readonly cargando = signal(true);
  protected readonly guardando = signal(false);
  protected readonly error = signal('');

  protected readonly productos = signal<ProductoConModelo[]>([]);
  protected readonly staff = signal<Staff[]>([]);
  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly cuentas = signal<CuentaCobro[]>([]);

  // Buscador
  protected readonly busqueda = signal('');
  protected readonly autoAgregar = signal(false);

  // Orden
  protected readonly conFecha = signal(true);
  protected readonly fecha = signal(aLocalInput(new Date()));
  protected readonly carrito = signal<ItemCarrito[]>([]);
  protected readonly vendedorId = signal<string | null>(null);
  protected readonly comision = signal<number | null>(null);
  protected readonly comisionMoneda = signal<Moneda>('USD');
  protected readonly clienteId = signal<string | null>(null);
  protected readonly busquedaCliente = signal('');
  protected readonly clienteAbierto = signal(false);
  protected readonly nuevoCliente = signal(false);
  protected readonly pagos = signal<PagoCarga[]>([]);
  protected readonly observaciones = signal('');
  protected readonly pickup = signal('');
  protected readonly notasInternas = signal('');
  protected readonly motivo = signal('');

  // Edición
  protected readonly numeroVenta = signal<number | null>(null);
  protected readonly estadoOriginal = signal<'publicada' | 'borrador' | null>(null);
  /** Unidades que la venta original ya había descontado, por producto (vuelven al stock al editar) */
  private readonly devuelto = signal<Map<string, number>>(new Map());

  /** Al editar: el TC con el que se registró la venta (no cambia aunque cambie el dólar) */
  private readonly tcGuardado = signal<number | null>(null);
  /** TC: el blue del día (cotizador del menú), o el original si se edita. Queda guardado en la venta. */
  protected readonly tc = computed(() => this.tcGuardado() ?? this.dolar.tc());

  private clavePago = 0;

  protected readonly enStock = computed(() => this.productos().filter((p) => this.stock(p) > 0));

  protected readonly resultados = computed(() => {
    const terminos = normalizar(this.busqueda()).split(/\s+/).filter(Boolean);
    if (!terminos.length) return [];
    return this.enStock()
      .filter((p) => {
        const texto = normalizar(
          [p.modelos.marca, p.modelos.nombre, p.modelos.categoria, p.modelo_colores.nombre, p.capacidad, p.condicion, p.codigo_serie].join(' '),
        );
        return terminos.every((t) => texto.includes(t));
      })
      .slice(0, 30);
  });

  protected readonly cliente = computed(() => this.clientes().find((c) => c.id === this.clienteId()) ?? null);
  protected readonly sugClientes = computed(() =>
    this.busquedaCliente().trim() ? filtrarClientes(this.clientes(), this.busquedaCliente()).slice(0, 8) : [],
  );

  /** Total en dólares (los precios en pesos se convierten con el TC) */
  protected readonly totalUsd = computed(() => {
    const tc = this.tc();
    return this.carrito().reduce((t, it) => {
      const sub = (it.precio ?? 0) * it.cantidad;
      return t + (it.moneda === 'USD' ? sub : tc ? sub / tc : 0);
    }, 0);
  });

  protected readonly pagadoUsd = computed(() => {
    const tc = this.tc();
    return this.pagos().reduce((t, p) => t + (p.moneda === 'ARS' ? (tc ? (p.monto ?? 0) / tc : 0) : (p.monto ?? 0)), 0);
  });

  protected readonly estadoPago = computed(() => {
    if (!this.pagos().length) return { texto: 'Sin pagos', alerta: false };
    const dif = Math.round((this.pagadoUsd() - this.totalUsd()) * 100) / 100;
    if (Math.abs(dif) < 0.01) return { texto: 'Pagado completo', alerta: false };
    return dif < 0
      ? { texto: `Falta ${dinero(-dif, 'USD')}`, alerta: true }
      : { texto: `Sobra ${dinero(dif, 'USD')}`, alerta: true };
  });

  constructor() {
    // Auto-agregar: si lo escrito (o escaneado) es exactamente un código de serie, va directo al carrito
    effect(() => {
      const texto = limpiarSerie(this.busqueda());
      if (!this.autoAgregar() || texto.length < 4) return;
      untracked(() => {
        const p = this.enStock().find((x) => x.codigo_serie === texto);
        if (p && this.disponible(p) > 0) this.agregar(p);
      });
    });
  }

  /** En ngOnInit y no en el constructor: el :id de la ruta llega como input recién después de crear el componente */
  ngOnInit(): void {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    try {
      const id = this.id();
      const [productos, staff, clientes, cuentas, venta] = await Promise.all([
        this.datos.productos(),
        this.gestion.staff(),
        this.gestion.clientes(),
        this.gestion.cuentasCobro(),
        id ? this.gestion.venta(id) : Promise.resolve(null),
      ]);
      this.cuentas.set(cuentas);
      this.productos.set(productos);
      this.staff.set(staff.filter((s) => s.activo));
      this.clientes.set(clientes);
      if (venta) {
        this.cargarVenta(venta, staff);
      } else {
        // si el admin tiene ficha en Staff, queda como vendedor
        const yo = staff.find((s) => s.activo && s.user_id && s.user_id === this.perfil.userId());
        if (yo) this.vendedorId.set(yo.id);
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  /** Pasa una venta guardada al formulario */
  private cargarVenta(v: VentaCompleta, staff: Staff[]): void {
    this.numeroVenta.set(v.numero);
    this.estadoOriginal.set(v.estado);
    this.tcGuardado.set(v.tc_dolar ? Number(v.tc_dolar) : null);
    const devuelto = new Map<string, number>();
    if (v.estado === 'publicada') {
      for (const it of v.venta_items) {
        if (it.producto_id) devuelto.set(it.producto_id, (devuelto.get(it.producto_id) ?? 0) + it.cantidad);
      }
    }
    this.devuelto.set(devuelto);

    const porId = new Map(this.productos().map((p) => [p.id, p]));
    this.carrito.set(
      v.venta_items.map((it) => {
        const p = it.producto_id ? (porId.get(it.producto_id) ?? null) : null;
        return {
          clave: it.id,
          producto: p,
          productoId: p ? it.producto_id : null,
          descripcion: it.descripcion,
          codigoSerie: it.codigo_serie,
          precioLista: it.precio_lista === null ? null : Number(it.precio_lista),
          costo: it.costo === null ? null : Number(it.costo),
          costoMoneda: it.costo_moneda,
          categoria: it.categoria,
          precio: Number(it.precio),
          moneda: it.moneda,
          cantidad: it.cantidad,
          max: p ? this.stock(p) : it.cantidad,
        };
      }),
    );
    this.conFecha.set(!!v.fecha);
    if (v.fecha) this.fecha.set(aLocalInput(new Date(v.fecha)));
    // un vendedor dado de baja sigue apareciendo en su venta
    const vend = v.vendedor_id ? staff.find((s) => s.id === v.vendedor_id) : null;
    if (vend && !vend.activo) this.staff.update((l) => [...l, vend]);
    this.vendedorId.set(v.vendedor_id);
    this.comision.set(Number(v.comision) || null);
    this.comisionMoneda.set(v.comision_moneda);
    this.clienteId.set(v.cliente_id);
    this.pagos.set(
      v.venta_pagos.map((p) => ({
        clave: ++this.clavePago,
        metodo: p.metodo,
        moneda: p.moneda,
        monto: Number(p.monto),
        cuentaId: p.cuenta_id,
        detalle: p.detalle ?? '',
      })),
    );
    this.observaciones.set(v.observaciones ?? '');
    this.pickup.set(v.instrucciones_pickup ?? '');
    this.notasInternas.set(v.notas_internas ?? '');
  }

  protected descripcion(p: ProductoConModelo): string {
    return descripcionProducto(p);
  }

  /** Stock real para esta venta: el del inventario + lo que la venta original ya había descontado */
  private stock(p: ProductoConModelo): number {
    return p.cantidad + (this.devuelto().get(p.id) ?? 0);
  }

  /** Stock que queda para agregar (descontando lo que ya está en el carrito) */
  protected disponible(p: ProductoConModelo): number {
    const enCarrito = this.carrito().reduce((t, it) => t + (it.productoId === p.id ? it.cantidad : 0), 0);
    return this.stock(p) - enCarrito;
  }

  protected buscar(valor: string): void {
    this.busqueda.set(valor);
  }

  protected agregarPrimero(): void {
    const exacto = this.enStock().find((p) => p.codigo_serie === limpiarSerie(this.busqueda()));
    const p = exacto ?? (this.resultados().length === 1 ? this.resultados()[0] : null);
    if (p && this.disponible(p) > 0) this.agregar(p);
  }

  protected agregar(p: ProductoConModelo): void {
    if (this.disponible(p) <= 0) return;
    this.carrito.update((l) => {
      const i = l.findIndex((it) => it.productoId === p.id);
      if (i >= 0) return l.map((it, j) => (j === i ? { ...it, cantidad: it.cantidad + 1 } : it));
      return [
        ...l,
        {
          clave: p.id,
          producto: p,
          productoId: p.id,
          descripcion: descripcionProducto(p),
          codigoSerie: p.codigo_serie,
          precioLista: p.precio,
          costo: p.costo,
          costoMoneda: p.costo_moneda,
          categoria: p.modelos.categoria,
          precio: p.precio,
          moneda: p.precio_moneda,
          cantidad: 1,
          max: this.stock(p),
        },
      ];
    });
    this.busqueda.set('');
    this.error.set('');
    this.buscador()?.nativeElement.focus();
  }

  protected cambiarItem(i: number, cambios: Partial<ItemCarrito>): void {
    this.carrito.update((l) => l.map((it, j) => (j === i ? { ...it, ...cambios } : it)));
  }

  /**
   * USD ⇄ ARS: además de la moneda, convierte el precio con el TC de la venta
   * (US$ 20 con TC 1.675 pasa a $ 33.500, no a $ 20). Pesos redondeados a entero, dólares a centavos.
   * Sin cotización no hay cómo convertir: solo cambia la moneda.
   */
  protected cambiarMoneda(i: number): void {
    const it = this.carrito()[i];
    if (!it) return;
    const moneda: Moneda = it.moneda === 'USD' ? 'ARS' : 'USD';
    const tc = this.tc();
    let precio = it.precio;
    if (precio !== null && tc) {
      precio = moneda === 'ARS' ? Math.round(precio * tc) : Math.round((precio / tc) * 100) / 100;
    }
    this.cambiarItem(i, { moneda, precio });
  }

  protected cambiarCantidad(i: number, valor: string): void {
    const it = this.carrito()[i];
    const n = Math.round(Number(valor));
    if (!Number.isFinite(n) || n < 1) return;
    this.cambiarItem(i, { cantidad: Math.min(n, it.max) });
  }

  protected quitar(i: number): void {
    this.carrito.update((l) => l.filter((_, j) => j !== i));
  }

  protected numero(valor: string): number | null {
    if (valor === '') return null;
    const n = Number(valor);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  protected moverDia(dias: number): void {
    const actual = new Date(this.fecha() || aLocalInput(new Date()));
    const d = new Date();
    d.setDate(d.getDate() + dias);
    d.setHours(actual.getHours(), actual.getMinutes(), 0, 0);
    this.fecha.set(aLocalInput(d));
  }

  protected elegirCliente(c: Cliente): void {
    this.clienteId.set(c.id);
    this.busquedaCliente.set('');
    this.clienteAbierto.set(false);
  }

  protected cerrarClientes(): void {
    setTimeout(() => this.clienteAbierto.set(false), 120);
  }

  /** Abre el pop up de cliente nuevo (precarga lo que se buscó: DNI, nombre o celular) */
  protected abrirNuevoCliente(): void {
    this.clienteAbierto.set(false);
    this.nuevoCliente.set(true);
    this.dialogoCliente().nativeElement.showModal();
  }

  protected clienteCreado(c: Cliente): void {
    this.clientes.update((l) => [...l, c]);
    this.clienteId.set(c.id);
    this.busquedaCliente.set('');
    this.dialogoCliente().nativeElement.close();
  }

  protected agregarPago(metodo: MetodoPago, moneda: MonedaPago): void {
    // Sugerimos lo que falta pagar, en la moneda del método
    const falta = Math.max(0, this.totalUsd() - this.pagadoUsd());
    const tc = this.tc();
    let monto: number | null = null;
    if (falta > 0) monto = moneda === 'ARS' ? (tc ? Math.round(falta * tc) : null) : Math.round(falta * 100) / 100;
    this.pagos.update((l) => [...l, { clave: ++this.clavePago, metodo, moneda, monto, cuentaId: null, detalle: '' }]);
  }

  protected cambiarPago(i: number, monto: number | null): void {
    this.pagos.update((l) => l.map((p, j) => (j === i ? { ...p, monto } : p)));
  }

  protected cambiarCuenta(i: number, cuentaId: string | null): void {
    this.pagos.update((l) => l.map((p, j) => (j === i ? { ...p, cuentaId } : p)));
  }

  protected cambiarDetalle(i: number, detalle: string): void {
    this.pagos.update((l) => l.map((p, j) => (j === i ? { ...p, detalle } : p)));
  }

  protected quitarPago(i: number): void {
    this.pagos.update((l) => l.filter((_, j) => j !== i));
  }

  private validar(estado: 'publicada' | 'borrador'): string | null {
    if (!this.carrito().length) return 'Agregá al menos un producto al carrito.';
    if (this.conFecha() && (!this.fecha() || Number.isNaN(new Date(this.fecha()).getTime()))) return 'Elegí una fecha válida o marcá “Sin fecha”.';
    const tc = this.tc();
    const usaPesos = this.carrito().some((it) => it.moneda === 'ARS') || this.pagos().some((p) => p.moneda === 'ARS');
    if (usaPesos && !tc) return 'No hay cotización del dólar disponible para convertir los pesos. Probá de nuevo en un rato.';
    if (estado === 'publicada') {
      const sinPrecio = this.carrito().find((it) => !it.precio || it.precio <= 0);
      if (sinPrecio) return `Cargá el precio de ${sinPrecio.descripcion}.`;
      if (this.pagos().some((p) => !p.monto || p.monto <= 0)) return 'Completá el monto de cada pago (o quitá los vacíos).';
    }
    if (this.comision() && !this.vendedorId()) return 'Elegí el vendedor que cobra la comisión.';
    if (this.pagos().some((p) => p.metodo === 'Transferencia' && p.monto && !p.cuentaId)) return 'Elegí la cuenta de cada transferencia.';
    if (this.pagos().some((p) => p.metodo === 'Canje' && p.monto && !p.detalle.trim())) return 'Indicá qué equipo se recibió en el canje.';
    if (estado === 'publicada') {
      for (const it of this.carrito()) {
        if (it.cantidad > it.max) return `No hay stock suficiente de ${it.descripcion}.`;
      }
    }
    return null;
  }

  protected async guardar(estado: 'publicada' | 'borrador'): Promise<void> {
    const problema = this.validar(estado);
    if (problema) {
      this.error.set(problema);
      return;
    }
    const items: ItemNuevo[] = this.carrito().map((it) => ({
      producto_id: it.productoId,
      descripcion: it.descripcion,
      codigo_serie: it.codigoSerie,
      precio: it.precio ?? 0,
      moneda: it.moneda,
      cantidad: it.cantidad,
      // el precio de lista solo sirve para calcular el descuento si está en la misma moneda
      precio_lista: it.producto && it.moneda !== it.producto.precio_moneda ? null : it.precioLista,
      costo: it.costo,
      costo_moneda: it.costoMoneda,
      categoria: it.categoria,
    }));
    const pagos: PagoNuevo[] = this.pagos()
      .filter((p) => p.monto && p.monto > 0)
      .map((p) => ({
        metodo: p.metodo,
        moneda: p.moneda,
        monto: p.monto!,
        cuenta_id: p.metodo === 'Transferencia' ? p.cuentaId : null,
        detalle: p.metodo === 'Canje' ? p.detalle.trim() : null,
      }));

    this.guardando.set(true);
    this.error.set('');
    try {
      const cabecera: VentaNueva = {
        estado,
        fecha: this.conFecha() ? new Date(this.fecha()).toISOString() : null,
        cliente_id: this.clienteId(),
        vendedor_id: this.vendedorId(),
        comision: this.comision() ?? 0,
        comision_moneda: this.comisionMoneda(),
        tc_dolar: this.tc(),
        observaciones: this.observaciones(),
        instrucciones_pickup: this.pickup(),
        notas_internas: this.notasInternas(),
        motivo: this.motivo(),
      };
      const id = this.id();
      if (id) await this.gestion.editarVenta(id, cabecera, items, pagos);
      else await this.gestion.registrarVenta(cabecera, items, pagos);
      this.router.navigateByUrl('/admin/ventas');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.guardando.set(false);
    }
  }
}
