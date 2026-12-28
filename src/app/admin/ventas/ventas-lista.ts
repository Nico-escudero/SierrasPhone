import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { DOCUMENT, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CuentaCobro, Egreso, METODOS_PAGO, Staff } from '../../core/tipos';
import { DolarService } from '../dolar';
import { FiltroVentas, GestionDatos, VentaCompleta, VentaParaStats } from '../gestion-datos';
import { Icono } from '../icono';
import { OrdenCol, OrdenTabla } from '../orden-tabla';
import { POR_PAGINA, Paginador } from '../paginacion';
import { Egresos } from './egresos';
import { Reservas } from './reservas';
import { VentaDetalle, fechaVenta } from './venta-detalle';
import { VentaForm } from './venta-form';
import { VentasEstadisticas } from './ventas-estadisticas';
import { calcularEstadisticas } from './ventas-stats';
import { aLocalDia, cicloComercial, dinero, etiquetaPagoLista, iconoPago } from './ventas-util';

type Periodo = 'ciclo' | 'hoy' | '7d' | 'mes' | 'todo' | 'rango';
const PERIODOS: { valor: Periodo; texto: string }[] = [
  { valor: 'ciclo', texto: 'Período actual' },
  { valor: 'hoy', texto: 'Hoy' },
  { valor: '7d', texto: 'Últimos 7 días' },
  { valor: 'mes', texto: 'Este mes' },
  { valor: 'todo', texto: 'Todo' },
  { valor: 'rango', texto: 'Elegir fechas' },
];

@Component({
  selector: 'app-admin-ventas',
  imports: [RouterLink, Icono, DatePipe, VentasEstadisticas, Reservas, Egresos, VentaDetalle, OrdenCol, VentaForm, Paginador],
  template: `
    <div class="a-encabezado">
      <div>
        <h1>Ventas</h1>
        <p>Registrá ventas, mirá las reservas, el historial y las estadísticas del local.</p>
      </div>
    </div>

    <!-- 1. Nueva venta: directo en el panel, sin pasar por otra pantalla -->
    <section class="a-panel-venta" aria-labelledby="nueva-venta-titulo">
      <h2 id="nueva-venta-titulo" class="a-panel-venta__titulo">Nueva venta</h2>
      <app-admin-venta-form #nuevaVenta [embebido]="true" (registrada)="ventaRegistrada()" />
    </section>

    <!-- 2. Reservas -->
    <app-reservas #reservas />

    <!-- Acciones rápidas: con mouse aparecen junto al globo de WhatsApp al acercarse al borde derecho;
         en pantallas táctiles quedan como fila de botones (ver ventas-panel.scss) -->
    <nav #rapidas class="a-rapidas" [class.a-rapidas--abierta]="rapidasAbiertas()" aria-label="Acciones rápidas de ventas">
      <!-- Orden de arriba hacia abajo; --i = cascada de entrada (0 = el más cercano al globo, entra primero) -->
      <button class="a-rapidas__btn a-rapidas__btn--egreso" type="button" style="--i: 1" (click)="cerrarRapidas(); egresosDlg.abrir('nuevo')"><app-icono nombre="egreso" /> Nuevo egreso</button>
      <button class="a-rapidas__btn" type="button" style="--i: 0" (click)="cerrarRapidas(); reservas.abrir(null, true)"><app-icono nombre="tarjeta" /> Pago adelantado</button>
    </nav>

    <app-egresos #egresosDlg [egresos]="egresosPeriodo()" (creado)="sumarEgreso($event)"
      (borrado)="quitarEgreso($event)" />

    <!-- 3. Historial: de a 15 ventas, filtrado en la base -->
    <section class="a-historial" aria-labelledby="historial-titulo">
      <div class="a-historial__cabeza">
        <h2 id="historial-titulo">Historial de ventas</h2>
        @if (!cargando()) {
          <span class="a-ayuda">{{ total() }} venta{{ total() === 1 ? '' : 's' }}</span>
        }
      </div>
      <div class="a-filtros-venta">
        <div class="a-chips" role="group" aria-label="Período">
          @for (p of periodos; track p.valor) {
            <button type="button" [attr.aria-pressed]="periodo() === p.valor" (click)="periodo.set(p.valor)">{{ p.texto }}</button>
          }
        </div>
        @if (periodo() === 'rango') {
          <div class="a-fila a-filtros-venta__rango">
            <label class="a-campo">Desde <input class="a-input" type="date" [value]="desde()" (input)="desde.set($any($event.target).value)" /></label>
            <label class="a-campo">Hasta <input class="a-input" type="date" [value]="hasta()" (input)="hasta.set($any($event.target).value)" /></label>
          </div>
        }
        <label class="a-busqueda">
          <app-icono nombre="buscar" />
          <input class="a-input" type="search" placeholder="N°, cliente, DNI, vendedor, producto o S/N" aria-label="Buscar venta"
            [value]="busqueda()" (input)="buscar($any($event.target).value)" />
        </label>
        <div class="a-filtros-venta__selects">
          <label class="a-campo">
            Estado
            <select class="a-input" [value]="estado()" (change)="estado.set($any($event.target).value)">
              <option value="todas">Todas</option>
              <option value="publicada">Registradas</option>
              <option value="borrador">Borradores</option>
            </select>
          </label>
          <label class="a-campo">
            Vendedor
            <select class="a-input" [value]="vendedor()" (change)="vendedor.set($any($event.target).value)">
              <option value="">Todos</option>
              @for (v of vendedores(); track v.id) { <option [value]="v.id">{{ v.nombre }}</option> }
            </select>
          </label>
          <label class="a-campo">
            Pago
            <select class="a-input" [value]="metodo()" (change)="metodo.set($any($event.target).value)">
              <option value="">Todos</option>
              @for (m of metodos; track m.metodo) { <option [value]="m.metodo">{{ m.metodo }}</option> }
              @for (c of cuentas(); track c.id) { <option [value]="'cuenta:' + c.id">Transferencia · {{ c.nombre }}</option> }
              <option value="sin">Sin pagos</option>
            </select>
          </label>
        </div>
      </div>

    @if (error()) {
      <p class="a-error" role="alert" style="margin-top:14px">{{ error() }}</p>
    }

    @if (cargando()) {
      <p class="a-vacio" role="status">Cargando…</p>
    } @else if (ventas().length === 0) {
      <p class="a-vacio">
        @if (hayFiltros()) { No hay ventas con esos filtros. }
        @else { Todavía no hay ventas. Registrá la primera desde “Nueva venta”, arriba. }
      </p>
    } @else {
      <ul class="a-tabla a-tabla--ventas" [class.a-tabla--cargando]="cargandoPagina()">
        <li class="a-fila-t a-tabla__cabeza">
          <app-orden-col [orden]="orden" clave="numero" etiqueta="N° / Fecha" /><span>Cliente</span><span>Productos</span><span class="c-vend">Vendedor</span><span>Pago</span>
          <span>Total</span><span>Estado</span><span></span>
        </li>
        @for (v of ventas(); track v.id) {
          <li class="a-fila-t a-fila-venta">
            <div class="c-num">
              <strong>#{{ v.numero }}</strong>
              <span class="a-sub">{{ fecha(v) | date: 'dd/MM/yy HH:mm' }}</span>
            </div>
            <div class="c-cli c-texto">
              @if (v.clientes) { {{ v.clientes.nombre }} } @else { <span class="a-sub">Sin cliente</span> }
              <span class="a-sub c-vend-sub">{{ v.staff?.nombre ?? '—' }}</span>
            </div>
            <div class="c-prods c-texto">
              @for (it of v.venta_items; track it.id) {
                <span class="a-venta-item">{{ it.cantidad > 1 ? it.cantidad + ' × ' : '' }}{{ it.descripcion }}</span>
              }
            </div>
            <div class="c-vend c-texto">{{ v.staff?.nombre ?? '—' }}</div>
            <div class="c-pago" [title]="resumenPagos(v)">
              @for (p of pagosCortos(v); track p.texto) {
                <span class="a-pago-mini"><app-icono [nombre]="p.icono" [tam]="13" />{{ p.texto }}</span>
              } @empty { <span class="a-sub">Sin pagos</span> }
            </div>
            <div class="c-total">
              <strong>{{ dinero(v.total_usd, 'USD') }}</strong>
              @if (v.total_ars) { <span class="a-sub">{{ dinero(v.total_ars, 'ARS') }}</span> }
            </div>
            <div class="c-estado">
              <span class="a-pastilla" [class.a-pastilla--usado]="v.estado === 'publicada'">{{ v.estado === 'publicada' ? 'Registrada' : 'Borrador' }}</span>
            </div>
            <div class="c-acc">
              <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="ver(v)">Ver</button>
              <a class="a-btn a-btn--texto a-btn--chico" [routerLink]="[v.id, 'editar']" [attr.aria-label]="'Editar venta #' + v.numero"
                title="Editar"><app-icono nombre="editar" [tam]="14" /></a>
            </div>
          </li>
        }
      </ul>
      <app-paginador que="ventas" [pagina]="pagina()" [total]="total()" [porPagina]="porPagina"
        [deshabilitado]="cargandoPagina()" (cambio)="irAPagina($event)" />
    }

    </section>

    <!-- 4. Estadísticas del período (al final: son de consulta, no del día a día) -->
    <section class="a-panel-stats" aria-labelledby="stats-titulo">
      <div class="a-historial__cabeza">
        <h2 id="stats-titulo">Estadísticas</h2>
        <span class="a-ayuda">{{ textoPeriodo() }} · solo ventas registradas</span>
      </div>
      @if (cargandoStats() && !statsCargadas()) {
        <p class="a-vacio" role="status">Cargando…</p>
      } @else {
        <app-ventas-estadisticas [datos]="estadisticas()" (verEgresos)="egresosDlg.abrir('lista')" />
      }
    </section>

    <button class="a-fab" type="button" (click)="nuevaVenta.enfocar()"><app-icono nombre="mas" /> Nueva</button>

    <!-- Detalle -->
    <dialog #dialogo class="a-dialogo a-dialogo--form a-dialogo--venta" aria-labelledby="venta-titulo" (close)="detalle.set(null)">
      @if (detalle(); as v) {
        <app-venta-detalle [venta]="v" [nombres]="nombres()" [error]="errorDetalle()" [trabajando]="trabajando()"
          [confirmarBorrado]="confirmarBorrado()" (cerrar)="dialogo.close()" (publicar)="publicar(v)" (borrar)="borrar(v)"
          (pedirBorrado)="confirmarBorrado.set(true)" (cancelarBorrado)="confirmarBorrado.set(false)" />
      }
    </dialog>
  `,
})
export class VentasLista {
  private readonly datos = inject(GestionDatos);
  private readonly dolar = inject(DolarService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly periodos = PERIODOS;
  protected readonly metodos = METODOS_PAGO;
  protected readonly dinero = dinero;
  protected readonly fecha = fechaVenta;
  /** Ventas por página del historial */
  protected readonly porPagina = POR_PAGINA;
  /** Página del historial que se está viendo (desde 1) */
  protected readonly pagina = signal(1);

  /** Ventas de la página actual del historial */
  protected readonly ventas = signal<VentaCompleta[]>([]);
  /** Cuántas ventas cumplen los filtros en la base */
  protected readonly total = signal(0);
  protected readonly egresos = signal<Egreso[]>([]);
  protected readonly ventasStats = signal<VentaParaStats[]>([]);
  protected readonly staff = signal<Staff[]>([]);
  protected readonly cuentas = signal<CuentaCobro[]>([]);
  /** user_id → nombre del staff vinculado (para "Creada por" y el historial) */
  protected readonly nombres = computed(() => new Map(this.staff().filter((s) => s.user_id).map((s) => [s.user_id!, s.nombre])));
  protected readonly cargando = signal(true);
  /** Cambiando de página: se sigue viendo la anterior hasta que llega la nueva */
  protected readonly cargandoPagina = signal(false);
  protected readonly cargandoStats = signal(true);
  protected readonly statsCargadas = signal(false);
  protected readonly error = signal('');

  /** Lo que se escribe en el buscador; la consulta usa la versión con pausa (busquedaAplicada) */
  protected readonly busqueda = signal('');
  private readonly busquedaAplicada = signal('');
  private timerBusqueda: ReturnType<typeof setTimeout> | null = null;
  // Por defecto, el período comercial (del 10 al 11 del mes siguiente); "Elegir fechas" arranca con esas mismas fechas
  protected readonly periodo = signal<Periodo>('ciclo');
  protected readonly desde = signal(aLocalDia(cicloComercial()[0]));
  protected readonly hasta = signal(aLocalDia(new Date(cicloComercial()[1].getTime() - 86400000)));
  protected readonly estado = signal<'todas' | 'publicada' | 'borrador'>('todas');
  protected readonly vendedor = signal('');
  protected readonly metodo = signal('');

  protected readonly detalle = signal<VentaCompleta | null>(null);
  protected readonly trabajando = signal(false);
  protected readonly errorDetalle = signal('');
  protected readonly confirmarBorrado = signal(false);

  /** Para descartar respuestas viejas si los filtros cambian mientras se carga */
  private pedidoHistorial = 0;
  private pedidoStats = 0;

  /** Vendedores para el filtro (todo el staff, ordenado) */
  protected readonly vendedores = computed(() =>
    [...this.staff()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  );

  private readonly rango = computed<[Date, Date] | null>(() => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const finHoy = new Date(hoy.getTime() + 86400000);
    switch (this.periodo()) {
      case 'ciclo':
        return cicloComercial(hoy);
      case 'hoy':
        return [hoy, finHoy];
      case '7d':
        return [new Date(hoy.getTime() - 6 * 86400000), finHoy];
      case 'mes':
        return [new Date(hoy.getFullYear(), hoy.getMonth(), 1), finHoy];
      case 'rango': {
        const d = this.desde() ? new Date(`${this.desde()}T00:00`) : new Date(0);
        const h = this.hasta() ? new Date(new Date(`${this.hasta()}T00:00`).getTime() + 86400000) : new Date(8.64e15);
        return [d, h];
      }
      default:
        return null;
    }
  }, { equal: (a, b) => a?.[0].getTime() === b?.[0].getTime() && a?.[1].getTime() === b?.[1].getTime() });

  private enRango(d: Date): boolean {
    const rango = this.rango();
    return !rango || (d >= rango[0] && d < rango[1]);
  }

  protected readonly textoPeriodo = computed(() => {
    if (this.periodo() === 'ciclo') {
      const [d, h] = this.rango()!;
      const f = (x: Date) => x.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });
      return `Período del ${f(d)} al ${f(new Date(h.getTime() - 86400000))}`;
    }
    if (this.periodo() !== 'rango') return PERIODOS.find((p) => p.valor === this.periodo())!.texto;
    const f = (d: string) => (d ? d.split('-').reverse().join('/') : '…');
    return `Del ${f(this.desde())} al ${f(this.hasta())}`;
  });

  /** Egresos del período elegido */
  protected readonly egresosPeriodo = computed(() => this.egresos().filter((g) => this.enRango(new Date(g.fecha))));

  /** Estadísticas: todas las ventas registradas del período (no dependen de la búsqueda ni de los filtros del historial) */
  protected readonly estadisticas = computed(() =>
    calcularEstadisticas(this.ventasStats(), this.egresosPeriodo(), this.dolar.tc()),
  );

  /** Orden por columna (cabecera de la tabla): solo N° de venta, lo resuelve la base */
  protected readonly orden = new OrdenTabla<VentaCompleta>({
    numero: (v) => v.numero,
  });

  private readonly filtro = computed<FiltroVentas>(() => ({
    rango: this.rango(),
    estado: this.estado(),
    vendedorId: this.vendedor(),
    metodo: this.metodo(),
    busqueda: this.busquedaAplicada(),
    ordenNumero: this.orden.clave() === 'numero' ? this.orden.direccion() : null,
  }));

  protected readonly hayFiltros = computed(() => {
    const f = this.filtro();
    return !!(f.rango || f.estado !== 'todas' || f.vendedorId || f.metodo || f.busqueda.trim());
  });

  // ---------- Acciones rápidas (junto al globo de WhatsApp) ----------
  private readonly documento = inject(DOCUMENT);
  private readonly rapidas = viewChild.required<ElementRef<HTMLElement>>('rapidas');
  protected readonly rapidasAbiertas = signal(false);
  private timerCierre: ReturnType<typeof setTimeout> | null = null;

  /**
   * Con mouse: se abren al llegar al borde derecho y se quedan abiertas mientras el puntero esté en la
   * "zona segura" (el bloque de acciones + el globo hasta la esquina, con margen). Al salir, esperan un
   * poco antes de cerrarse, así se puede ir en diagonal hasta un botón sin que se escondan.
   */
  private seguirMouse = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    // en modo fila (táctil/angosto, ver ventas-panel.scss) la barra ya está a la vista
    if (getComputedStyle(this.rapidas().nativeElement).position !== 'fixed') return;
    const ancho = this.documento.documentElement.clientWidth;
    const enBorde = e.clientX >= ancho - 28;
    let enZona = false;
    if (this.rapidasAbiertas()) {
      const z = this.rapidas().nativeElement.getBoundingClientRect();
      const margen = 48;
      enZona = e.clientX >= z.left - margen && e.clientY >= z.top - margen; // hasta el borde derecho y abajo (globo)
    }
    if (enBorde || enZona) {
      if (this.timerCierre) clearTimeout(this.timerCierre);
      this.timerCierre = null;
      this.cambiarRapidas(true);
    } else if (this.rapidasAbiertas() && !this.timerCierre) {
      this.timerCierre = setTimeout(() => {
        this.timerCierre = null;
        this.cambiarRapidas(false);
      }, 350);
    }
  };

  private cambiarRapidas(abiertas: boolean): void {
    if (this.rapidasAbiertas() === abiertas) return;
    this.rapidasAbiertas.set(abiertas);
    // el globo de WhatsApp (en el panel) acompaña a las acciones
    this.documento.body.classList.toggle('a-rapidas-abiertas', abiertas);
  }

  protected cerrarRapidas(): void {
    if (this.timerCierre) clearTimeout(this.timerCierre);
    this.timerCierre = null;
    this.cambiarRapidas(false);
  }

  constructor() {
    this.cargarBase();
    // historial: cada cambio de filtros vuelve a la primera página
    effect(() => {
      const f = this.filtro();
      untracked(() => this.cargarHistorial(f, 1));
    });
    // estadísticas: solo dependen del período
    effect(() => {
      const r = this.rango();
      untracked(() => this.cargarStats(r));
    });
    afterNextRender(() => this.documento.addEventListener('pointermove', this.seguirMouse, { passive: true }));
    inject(DestroyRef).onDestroy(() => {
      this.documento.removeEventListener('pointermove', this.seguirMouse);
      this.cerrarRapidas();
      if (this.timerBusqueda) clearTimeout(this.timerBusqueda);
    });
  }

  /** Lo que no depende de los filtros: egresos, staff y cuentas */
  private async cargarBase(): Promise<void> {
    try {
      const [egresos, staff, cuentas] = await Promise.all([this.datos.egresos(), this.datos.staff(), this.datos.cuentasCobro()]);
      this.egresos.set(egresos);
      this.staff.set(staff);
      this.cuentas.set(cuentas);
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  /** Trae una página del historial. La página 1 (cambio de filtros) muestra "Cargando…"; las demás mantienen la lista a la vista. */
  private async cargarHistorial(f: FiltroVentas, numero: number): Promise<void> {
    const pedido = ++this.pedidoHistorial;
    if (numero === 1) this.cargando.set(true);
    else this.cargandoPagina.set(true);
    try {
      const pagina = await this.datos.ventasPagina(f, (numero - 1) * this.porPagina, this.porPagina);
      if (pedido !== this.pedidoHistorial) return;
      // la página pedida quedó vacía (por ejemplo, se borró la última venta): se va a la última que exista
      if (!pagina.ventas.length && pagina.total && numero > 1) {
        this.cargarHistorial(f, Math.ceil(pagina.total / this.porPagina));
        return;
      }
      this.ventas.set(pagina.ventas);
      this.total.set(pagina.total);
      this.pagina.set(numero);
      this.error.set('');
    } catch (e) {
      if (pedido === this.pedidoHistorial) this.error.set((e as Error).message);
    } finally {
      if (pedido === this.pedidoHistorial) {
        this.cargando.set(false);
        this.cargandoPagina.set(false);
      }
    }
  }

  private async cargarStats(rango: [Date, Date] | null): Promise<void> {
    const pedido = ++this.pedidoStats;
    this.cargandoStats.set(true);
    try {
      const ventas = await this.datos.ventasEstadisticas(rango);
      if (pedido !== this.pedidoStats) return;
      this.ventasStats.set(ventas);
      this.statsCargadas.set(true);
    } catch (e) {
      if (pedido === this.pedidoStats) this.error.set((e as Error).message);
    } finally {
      if (pedido === this.pedidoStats) this.cargandoStats.set(false);
    }
  }

  protected irAPagina(numero: number): void {
    this.cargarHistorial(this.filtro(), numero);
  }

  /** Busca con una pausa corta para no consultar la base en cada tecla */
  protected buscar(texto: string): void {
    this.busqueda.set(texto);
    if (this.timerBusqueda) clearTimeout(this.timerBusqueda);
    this.timerBusqueda = setTimeout(() => this.busquedaAplicada.set(texto.trim()), 350);
  }

  /** Se guardó una venta desde el formulario de arriba: se refrescan historial y estadísticas */
  protected ventaRegistrada(): void {
    this.cargarHistorial(this.filtro(), 1);
    this.cargarStats(this.rango());
  }

  protected sumarEgreso(g: Egreso): void {
    this.egresos.update((l) => [g, ...l]);
  }

  protected quitarEgreso(id: string): void {
    this.egresos.update((l) => l.filter((g) => g.id !== id));
  }

  protected resumenPagos(v: VentaCompleta): string {
    if (!v.venta_pagos.length) return 'Sin pagos';
    return [...new Set(v.venta_pagos.map((p) => (p.cuentas_cobro ? `Transf. ${p.cuentas_cobro.nombre}` : p.metodo)))].join(' + ');
  }

  /** Un chip (ícono + texto corto) por método distinto, para la columna "Pago" */
  protected pagosCortos(v: VentaCompleta): { icono: string; texto: string }[] {
    const vistos = new Map<string, { icono: string; texto: string }>();
    for (const p of v.venta_pagos) {
      const texto = etiquetaPagoLista(p.metodo, p.cuentas_cobro?.nombre);
      if (!vistos.has(texto)) vistos.set(texto, { icono: iconoPago(p.metodo), texto });
    }
    return [...vistos.values()];
  }

  protected ver(v: VentaCompleta): void {
    this.errorDetalle.set('');
    this.confirmarBorrado.set(false);
    this.detalle.set(v);
    this.dialogo().nativeElement.showModal();
  }

  protected async publicar(v: VentaCompleta): Promise<void> {
    this.trabajando.set(true);
    this.errorDetalle.set('');
    try {
      await this.datos.publicarVenta(v.id);
      const actualizada = await this.datos.venta(v.id);
      this.ventas.update((l) => l.map((x) => (x.id === v.id ? actualizada : x)));
      this.cargarStats(this.rango());
      this.dialogo().nativeElement.close();
    } catch (e) {
      this.errorDetalle.set((e as Error).message);
    } finally {
      this.trabajando.set(false);
    }
  }

  protected async borrar(v: VentaCompleta): Promise<void> {
    this.trabajando.set(true);
    this.errorDetalle.set('');
    try {
      await this.datos.borrarBorrador(v.id);
      this.ventas.update((l) => l.filter((x) => x.id !== v.id));
      this.total.update((t) => Math.max(0, t - 1));
      this.dialogo().nativeElement.close();
      // se vuelve a pedir la página para completarla con la venta que sigue
      this.cargarHistorial(this.filtro(), this.pagina());
    } catch (e) {
      this.errorDetalle.set((e as Error).message);
    } finally {
      this.trabajando.set(false);
    }
  }
}
