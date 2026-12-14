import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { DOCUMENT, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Egreso, METODOS_PAGO } from '../../core/tipos';
import { normalizar } from '../../core/texto';
import { DolarService } from '../dolar';
import { GestionDatos, VentaCompleta } from '../gestion-datos';
import { Icono } from '../icono';
import { OrdenCol, OrdenTabla } from '../orden-tabla';
import { Egresos } from './egresos';
import { Reservas } from './reservas';
import { VentaDetalle, fechaVenta } from './venta-detalle';
import { VentasEstadisticas } from './ventas-estadisticas';
import { calcularEstadisticas } from './ventas-stats';
import { aLocalDia, dinero } from './ventas-util';

type Periodo = 'hoy' | '7d' | 'mes' | 'todo' | 'rango';
const PERIODOS: { valor: Periodo; texto: string }[] = [
  { valor: 'hoy', texto: 'Hoy' },
  { valor: '7d', texto: 'Últimos 7 días' },
  { valor: 'mes', texto: 'Este mes' },
  { valor: 'todo', texto: 'Todo' },
  { valor: 'rango', texto: 'Elegir fechas' },
];

@Component({
  selector: 'app-admin-ventas',
  imports: [RouterLink, Icono, DatePipe, VentasEstadisticas, Reservas, Egresos, VentaDetalle, OrdenCol],
  template: `
    <div class="a-encabezado">
      <div>
        <h1>Ventas</h1>
        <p>Estadísticas, reservas e historial de ventas del local.</p>
      </div>
      <div class="a-encabezado__acciones">
        <a class="a-btn" routerLink="nueva"><app-icono nombre="mas" /> Nueva venta</a>
      </div>
    </div>

    @if (!cargando()) {
      <div class="a-filtros-venta a-filtros-venta--periodo">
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
      </div>

      <app-ventas-estadisticas [datos]="estadisticas()" (verEgresos)="egresosDlg.abrir('lista')" />
    }

    <app-reservas #reservas />

    <!-- Acciones rápidas: con mouse aparecen junto al globo de WhatsApp al acercarse al borde derecho;
         en pantallas táctiles quedan como fila de botones (ver ventas-panel.scss) -->
    <nav #rapidas class="a-rapidas" [class.a-rapidas--abierta]="rapidasAbiertas()" aria-label="Acciones rápidas de ventas">
      <!-- Orden de arriba hacia abajo; --i = cascada de entrada (0 = el más cercano al globo, entra primero) -->
      <button class="a-rapidas__btn a-rapidas__btn--reserva" type="button" style="--i: 3" (click)="cerrarRapidas(); reservas.abrir()"><app-icono nombre="rayo" /> Reserva</button>
      <a class="a-rapidas__btn a-rapidas__btn--venta" routerLink="nueva" style="--i: 2" (click)="cerrarRapidas()"><app-icono nombre="mas" /> Nueva venta</a>
      <button class="a-rapidas__btn a-rapidas__btn--egreso" type="button" style="--i: 1" (click)="cerrarRapidas(); egresosDlg.abrir('nuevo')"><app-icono nombre="egreso" /> Nuevo egreso</button>
      <button class="a-rapidas__btn" type="button" style="--i: 0" (click)="cerrarRapidas(); reservas.abrir(null, true)"><app-icono nombre="tarjeta" /> Pago adelantado</button>
    </nav>

    <app-egresos #egresosDlg [egresos]="egresosPeriodo()" (creado)="sumarEgreso($event)"
      (borrado)="quitarEgreso($event)" />

    <section class="a-historial" aria-labelledby="historial-titulo">
      <div class="a-historial__cabeza">
        <h2 id="historial-titulo">Historial de ventas</h2>
        @if (!cargando()) {
          <span class="a-ayuda">{{ numeros().cantidad }} registrada{{ numeros().cantidad === 1 ? '' : 's' }} · {{ dinero(numeros().total, 'USD') }}
            @if (numeros().borradores) { · {{ numeros().borradores }} borrador{{ numeros().borradores === 1 ? '' : 'es' }} }</span>
        }
      </div>
      @if (!cargando()) {
        <div class="a-filtros-venta">
          <label class="a-busqueda">
            <app-icono nombre="buscar" />
            <input class="a-input" type="search" placeholder="N°, cliente, DNI, producto o S/N" aria-label="Buscar venta"
              [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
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
                @for (c of cuentasUsadas(); track c) { <option [value]="'cuenta:' + c">Transferencia · {{ c }}</option> }
                <option value="sin">Sin pagos</option>
              </select>
            </label>
          </div>
        </div>
      }

    @if (error()) {
      <p class="a-error" role="alert" style="margin-top:14px">{{ error() }}</p>
    }

    @if (cargando()) {
      <p class="a-vacio" role="status">Cargando…</p>
    } @else if (filtradas().length === 0) {
      <p class="a-vacio">
        @if (ventas().length === 0) { Todavía no hay ventas. Registrá la primera con “Nueva venta”. }
        @else { No hay ventas con esos filtros. }
      </p>
    } @else {
      <ul class="a-tabla a-tabla--ventas">
        <li class="a-fila-t a-tabla__cabeza">
          <app-orden-col [orden]="orden" clave="numero" etiqueta="N° / Fecha" /><span>Cliente</span><span>Productos</span><span class="c-vend">Vendedor</span><span>Pago</span>
          <span>Total</span><span>Estado</span><span></span>
        </li>
        @for (v of ordenadas(); track v.id) {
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
            <div class="c-pago c-texto" [title]="resumenPagos(v)">{{ resumenPagos(v) }}</div>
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
    }

    </section>

    <a class="a-fab" routerLink="nueva"><app-icono nombre="mas" /> Nueva</a>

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

  protected readonly ventas = signal<VentaCompleta[]>([]);
  protected readonly egresos = signal<Egreso[]>([]);
  /** user_id → nombre del staff vinculado (para "Creada por" y el historial) */
  protected readonly nombres = signal<Map<string, string>>(new Map());
  protected readonly cargando = signal(true);
  protected readonly error = signal('');

  protected readonly busqueda = signal('');
  protected readonly periodo = signal<Periodo>('mes');
  protected readonly desde = signal(aLocalDia(new Date(Date.now() - 30 * 86400000)));
  protected readonly hasta = signal(aLocalDia(new Date()));
  protected readonly estado = signal<'todas' | 'publicada' | 'borrador'>('todas');
  protected readonly vendedor = signal('');
  protected readonly metodo = signal('');

  protected readonly detalle = signal<VentaCompleta | null>(null);
  protected readonly trabajando = signal(false);
  protected readonly errorDetalle = signal('');
  protected readonly confirmarBorrado = signal(false);

  /** Vendedores que aparecen en las ventas */
  protected readonly vendedores = computed(() => {
    const m = new Map<string, string>();
    for (const v of this.ventas()) if (v.staff) m.set(v.staff.id, v.staff.nombre);
    return [...m].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });

  /** Cuentas de transferencia que aparecen en las ventas (para filtrar) */
  protected readonly cuentasUsadas = computed(() =>
    [...new Set(this.ventas().flatMap((v) => v.venta_pagos.map((p) => p.cuentas_cobro?.nombre).filter((n): n is string => !!n)))].sort(),
  );

  private readonly rango = computed<[Date, Date] | null>(() => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const finHoy = new Date(hoy.getTime() + 86400000);
    switch (this.periodo()) {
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
  });

  private enRango(d: Date): boolean {
    const rango = this.rango();
    return !rango || (d >= rango[0] && d < rango[1]);
  }

  /** Egresos del período elegido */
  protected readonly egresosPeriodo = computed(() => this.egresos().filter((g) => this.enRango(new Date(g.fecha))));

  /** Estadísticas: todas las ventas registradas del período (no dependen de la búsqueda ni de los filtros del historial) */
  protected readonly estadisticas = computed(() =>
    calcularEstadisticas(
      this.ventas().filter((v) => this.enRango(fechaVenta(v))),
      this.egresosPeriodo(),
      this.dolar.tc(),
    ),
  );

  protected readonly filtradas = computed(() => {
    const terminos = normalizar(this.busqueda()).replace(/#/g, '').split(/\s+/).filter(Boolean);
    const rango = this.rango();
    const estado = this.estado();
    const vendedor = this.vendedor();
    const metodo = this.metodo();
    return this.ventas().filter((v) => {
      if (rango) {
        const f = fechaVenta(v);
        if (f < rango[0] || f >= rango[1]) return false;
      }
      if (estado !== 'todas' && v.estado !== estado) return false;
      if (vendedor && v.vendedor_id !== vendedor) return false;
      if (metodo === 'sin' && v.venta_pagos.length) return false;
      if (metodo.startsWith('cuenta:')) {
        if (!v.venta_pagos.some((p) => p.cuentas_cobro?.nombre === metodo.slice(7))) return false;
      } else if (metodo && metodo !== 'sin' && !v.venta_pagos.some((p) => p.metodo === metodo)) return false;
      if (!terminos.length) return true;
      const texto = normalizar(
        [String(v.numero), v.clientes?.nombre, v.clientes?.dni, v.staff?.nombre, ...v.venta_items.map((i) => `${i.descripcion} ${i.codigo_serie ?? ''}`)].join(' '),
      );
      return terminos.every((t) => texto.includes(t));
    });
  });

  /** Orden por columna (cabecera de la tabla): solo N° de venta */
  protected readonly orden = new OrdenTabla<VentaCompleta>({
    numero: (v) => v.numero,
  });
  protected readonly ordenadas = computed(() => this.orden.aplicar(this.filtradas()));

  protected readonly numeros = computed(() => {
    const registradas = this.filtradas().filter((v) => v.estado === 'publicada');
    const total = registradas.reduce((t, v) => t + Number(v.total_usd), 0);
    return {
      cantidad: registradas.length,
      total,
      promedio: registradas.length ? total / registradas.length : 0,
      borradores: this.filtradas().length - registradas.length,
    };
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
    this.cargar();
    afterNextRender(() => this.documento.addEventListener('pointermove', this.seguirMouse, { passive: true }));
    inject(DestroyRef).onDestroy(() => {
      this.documento.removeEventListener('pointermove', this.seguirMouse);
      this.cerrarRapidas();
    });
  }

  private async cargar(): Promise<void> {
    try {
      const [ventas, egresos, staff] = await Promise.all([this.datos.ventas(), this.datos.egresos(), this.datos.staff()]);
      this.ventas.set(ventas);
      this.egresos.set(egresos);
      this.nombres.set(new Map(staff.filter((s) => s.user_id).map((s) => [s.user_id!, s.nombre])));
      this.error.set('');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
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
      this.dialogo().nativeElement.close();
    } catch (e) {
      this.errorDetalle.set((e as Error).message);
    } finally {
      this.trabajando.set(false);
    }
  }
}
