import { Component, ViewEncapsulation, computed, effect, inject, signal, untracked } from '@angular/core';
import { Egreso, Staff } from '../../core/tipos';
import { AdminDatos, ProductoConModelo } from '../admin-datos';
import { DolarService } from '../dolar';
import { GestionDatos, VentaAnalitica, urlStaff } from '../gestion-datos';
import { Icono } from '../icono';
import { calcularEstadisticas } from '../ventas/ventas-stats';
import { aLocalDia, cicloComercial } from '../ventas/ventas-util';
import {
  FilaRanking, egresosEnRango, porDiaSemana, rankingCategorias, rankingPagos, rankingProductos, rankingVendedores,
  resumenClientes, resumenInventario, serieTemporal, variacion,
} from './analiticas-calculo';
import { entero, pct, usd, usdCorto } from './formato';
import { GraficoBarras } from './grafico-barras';

type Periodo = 'ciclo' | 'hoy' | '7d' | 'mes' | 'ciclo-anterior' | '90d' | 'anio' | 'todo' | 'rango';
const PERIODOS: { valor: Periodo; texto: string }[] = [
  { valor: 'ciclo', texto: 'Período actual' },
  { valor: 'hoy', texto: 'Hoy' },
  { valor: '7d', texto: 'Últimos 7 días' },
  { valor: 'mes', texto: 'Este mes' },
  { valor: 'ciclo-anterior', texto: 'Período anterior' },
  { valor: '90d', texto: 'Últimos 90 días' },
  { valor: 'anio', texto: 'Este año' },
  { valor: 'todo', texto: 'Todo' },
  { valor: 'rango', texto: 'Elegir fechas' },
];
const DIA = 86400000;
type Rango = [Date, Date];

interface Kpi {
  rotulo: string;
  valor: string;
  icono: string;
  detalle?: string;
  /** Cambio contra el período anterior (null = sin comparación) */
  cambio: number | null;
  ayuda?: string;
  negativo?: boolean;
}

/** Un lugar del podio de vendedores (solo empleados) */
interface LugarPodio extends FilaRanking {
  puesto: number;
  foto: string | null;
  iniciales: string;
}

const iniciales = (nombre: string) =>
  nombre.trim().split(/\s+/).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join('');

const igualRango = (a: Rango | null, b: Rango | null) => a?.[0].getTime() === b?.[0].getTime() && a?.[1].getTime() === b?.[1].getTime();

/** Analíticas: cómo viene el negocio en el período elegido, comparado con el anterior, y una foto del inventario */
@Component({
  selector: 'app-admin-analiticas',
  imports: [Icono, GraficoBarras],
  styleUrls: ['./analiticas.scss', './analiticas-bloques.scss'],
  // Sin encapsular: así los estilos (prefijo .an-) también llegan al gráfico, que es otro componente
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="a-encabezado">
      <div>
        <h1>Analíticas</h1>
        <p>Ganancias, productos, vendedores e inventario. Todo en dólares, solo ventas registradas.</p>
      </div>
      <div class="a-encabezado__acciones">
        <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="recargar()" [disabled]="cargando()">
          <app-icono nombre="reloj" [tam]="15" /> Actualizar
        </button>
      </div>
    </div>

    <!-- Período -->
    <div class="an-filtros">
      <div class="a-chips" role="group" aria-label="Período">
        @for (p of periodos; track p.valor) {
          <button type="button" [attr.aria-pressed]="periodo() === p.valor" (click)="periodo.set(p.valor)">{{ p.texto }}</button>
        }
      </div>
      @if (periodo() === 'rango') {
        <div class="a-fila an-filtros__rango">
          <label class="a-campo">Desde <input class="a-input" type="date" [value]="desde()" (change)="desde.set($any($event.target).value)" /></label>
          <label class="a-campo">Hasta <input class="a-input" type="date" [value]="hasta()" (change)="hasta.set($any($event.target).value)" /></label>
        </div>
      }
      <p class="a-ayuda">
        {{ textoPeriodo() }}
        @if (anterior(); as a) { · comparado con {{ textoRango(a) }} }
      </p>
    </div>

    @if (error()) {
      <p class="a-error" role="alert">{{ error() }}</p>
    }

    @if (!listo()) {
      <ul class="an-kpis" aria-hidden="true">
        @for (i of [1, 2, 3, 4, 5, 6]; track i) {
          <li class="an-kpi an-kpi--esq"><span class="a-esq a-esq--corta"></span><span class="a-esq a-esq--larga"></span></li>
        }
      </ul>
      <p class="a-oculto" role="status">Cargando analíticas…</p>
    } @else {
      <!-- 1. Números del período -->
      <ul class="an-kpis" [class.an-cargando]="cargando()" aria-label="Resumen del período">
        @for (k of kpis(); track k.rotulo) {
          <li class="an-kpi">
            <span class="an-kpi__rotulo">
              <app-icono [nombre]="k.icono" [tam]="14" /> {{ k.rotulo }}
              @if (k.ayuda) {
                <span class="a-stat__ayuda" tabindex="0" role="img" [attr.aria-label]="k.ayuda" [title]="k.ayuda"><app-icono nombre="ayuda" [tam]="12" /></span>
              }
            </span>
            <strong class="an-kpi__valor" [class.an-neg]="k.negativo">{{ k.valor }}</strong>
            <span class="an-kpi__pie">
              @if (k.cambio !== null) {
                <span class="an-cambio" [class.an-cambio--sube]="k.cambio > 0.005" [class.an-cambio--baja]="k.cambio < -0.005">
                  {{ k.cambio > 0.005 ? '▲' : k.cambio < -0.005 ? '▼' : '=' }} {{ pct(abs(k.cambio)) }}
                  <span class="a-oculto">{{ k.cambio >= 0 ? 'más' : 'menos' }} que el período anterior</span>
                </span>
              }
              @if (k.detalle) { <span>{{ k.detalle }}</span> }
            </span>
          </li>
        }
      </ul>

      @if (!ventas().length) {
        <div class="an-vacio">
          <app-icono nombre="grafico" [tam]="26" />
          <p><strong>No hay ventas registradas en este período.</strong></p>
          <p>Probá con otro período, o registrá ventas desde el módulo Ventas.</p>
        </div>
      } @else {
        <!-- 2. Facturación en el tiempo -->
        <section class="an-bloque" [class.an-cargando]="cargando()" aria-labelledby="an-evol">
          <div class="an-bloque__cabeza">
            <h2 id="an-evol">Ganancia {{ serie().porMes ? 'por mes' : 'por día' }}</h2>
            @if (mejorPunto(); as m) { <span class="a-ayuda">Mejor {{ serie().porMes ? 'mes' : 'día' }}: {{ m.titulo }} · {{ usd(m.gananciaUsd) }}</span> }
          </div>
          <app-an-barras [puntos]="serie().puntos" [porMes]="serie().porMes" />
        </section>

        <div class="an-grilla" [class.an-cargando]="cargando()">
          <!-- 3. Productos: el primero destacado, el resto en lista -->
          <section class="an-bloque" aria-labelledby="an-prod">
            <div class="an-bloque__cabeza"><h2 id="an-prod">Productos más vendidos</h2><span class="a-ayuda">Con la ganancia que dejó cada uno</span></div>
            @if (productos()[0]; as top) {
              <div class="an-top">
                <span class="an-top__numero" aria-hidden="true">1</span>
                <span class="an-top__etiqueta"><app-icono nombre="estrella" [tam]="13" /> El más vendido</span>
                <strong class="an-top__nombre">{{ top.nombre }}</strong>
                <dl class="an-top__datos">
                  <div><dt>Ganancia</dt><dd [class.an-neg]="(top.gananciaUsd ?? 0) < 0">{{ usd(top.gananciaUsd ?? 0) }}</dd></div>
                  <div><dt>{{ top.cantidad === 1 ? 'Unidad' : 'Unidades' }}</dt><dd>{{ entero(top.cantidad) }}</dd></div>
                  <div><dt>De la ganancia</dt><dd>{{ pct((top.gananciaUsd ?? 0) / totalGananciaProductos()) }}</dd></div>
                  @if (top.sinCosto) { <div><dt>Sin costo</dt><dd class="an-aviso">{{ top.sinCosto }} u.</dd></div> }
                </dl>
              </div>
            }
            @if (productos().length > 1) {
              <ol class="an-top__resto">
                @for (f of productos().slice(1); track f.clave; let i = $index) {
                  <li [class.an-top__fila--podio]="i < 2">
                    <span class="an-top__pos" aria-hidden="true">{{ i + 2 }}</span>
                    <span class="an-top__info">
                      <strong><span class="a-oculto">Puesto {{ i + 2 }}: </span>{{ f.nombre }}</strong>
                      <small>{{ f.cantidad }} {{ f.cantidad === 1 ? 'unidad' : 'unidades' }} · {{ pct((f.gananciaUsd ?? 0) / totalGananciaProductos()) }} de la ganancia@if (f.sinCosto) { · {{ f.sinCosto }} sin costo }</small>
                    </span>
                    <strong class="an-top__monto" [class.an-neg]="(f.gananciaUsd ?? 0) < 0">{{ usd(f.gananciaUsd ?? 0) }}</strong>
                  </li>
                }
              </ol>
            }
          </section>

          <!-- 4. Vendedores: podio de los empleados (los dueños no compiten) -->
          <section class="an-bloque an-bloque--podio" aria-labelledby="an-vend">
            <div class="an-bloque__cabeza"><h2 id="an-vend">Rendimiento por vendedor</h2><span class="a-ayuda">Ganancia que dejaron · solo empleados</span></div>
            @if (podio().length) {
              <ol class="an-podio">
                @for (p of podio(); track p.clave) {
                  <li class="an-podio__lugar" [class.an-podio__lugar--1]="p.puesto === 1" [class.an-podio__lugar--2]="p.puesto === 2"
                    [class.an-podio__lugar--3]="p.puesto === 3" [style.order]="p.puesto === 1 ? 2 : p.puesto === 2 ? 1 : 3">
                    <div class="an-podio__persona">
                      <span class="an-podio__foto">
                        @if (p.foto) { <img [src]="p.foto" alt="" width="96" height="96" loading="lazy" /> }
                        @else { <span aria-hidden="true">{{ p.iniciales }}</span> }
                        <b class="an-podio__medalla" aria-hidden="true">{{ p.puesto }}°</b>
                      </span>
                      <strong class="an-podio__nombre"><span class="a-oculto">Puesto {{ p.puesto }}: </span>{{ p.nombre }}</strong>
                      <span class="an-podio__monto" [class.an-neg]="(p.gananciaUsd ?? 0) < 0">{{ usd(p.gananciaUsd ?? 0) }}</span>
                      <small>
                        @if (p.cantidad) {
                          {{ p.cantidad }} {{ p.cantidad === 1 ? 'venta' : 'ventas' }} · {{ usd((p.gananciaUsd ?? 0) / p.cantidad) }} por venta
                          <br />{{ pct((p.gananciaUsd ?? 0) / totalGanancia()) }} de la ganancia@if (p.extraUsd) { · comisión {{ usd(p.extraUsd) }} }
                        } @else { Sin ventas en el período }
                      </small>
                    </div>
                    <div class="an-podio__escalon" aria-hidden="true">{{ p.puesto }}°</div>
                  </li>
                }
              </ol>
              @if (resto(); as r) {
                <p class="an-podio__pie">Ganancia de las ventas de los dueños: {{ usd(r.gananciaUsd) }} · {{ r.cantidad }} {{ r.cantidad === 1 ? 'venta' : 'ventas' }}</p>
              }
            } @else {
              <p class="a-ayuda">No hay empleados activos cargados en Staff.</p>
            }
          </section>

          <!-- 5. Métodos de pago -->
          <section class="an-bloque" aria-labelledby="an-pagos">
            <div class="an-bloque__cabeza"><h2 id="an-pagos">Cómo pagan</h2><span class="a-ayuda">Lo cobrado, pasado a dólares</span></div>
            <ul class="an-fichas">
              @for (f of pagos(); track f.clave; let i = $index) {
                <li [class.an-fichas__item--lider]="i === 0">
                  <span class="an-fichas__nombre">{{ f.nombre }}</span>
                  <strong class="an-fichas__pct">{{ pct(f.montoUsd / totalPagos()) }}</strong>
                  <small>{{ usd(f.montoUsd) }} · {{ f.cantidad }} {{ f.cantidad === 1 ? 'pago' : 'pagos' }}</small>
                </li>
              } @empty {
                <li class="a-ayuda">Las ventas del período no tienen pagos cargados.</li>
              }
            </ul>
          </section>

          <!-- 6. Categorías -->
          <section class="an-bloque" aria-labelledby="an-cat">
            <div class="an-bloque__cabeza"><h2 id="an-cat">Ganancia por categoría</h2></div>
            <ol class="an-partes">
              @for (f of categorias(); track f.clave) {
                <li>
                  <strong class="an-partes__pct">{{ pct((f.gananciaUsd ?? 0) / totalCategorias()) }}</strong>
                  <span class="an-partes__nombre">{{ f.nombre }}<small>{{ f.cantidad }} {{ f.cantidad === 1 ? 'unidad' : 'unidades' }}@if (f.sinCosto) { · {{ f.sinCosto }} sin costo }</small></span>
                  <span class="an-partes__monto" [class.an-neg]="(f.gananciaUsd ?? 0) < 0">{{ usd(f.gananciaUsd ?? 0) }}</span>
                </li>
              }
            </ol>
          </section>

          <!-- 7. Días de la semana -->
          <section class="an-bloque an-bloque--semana" aria-labelledby="an-dias">
            <div class="an-bloque__cabeza">
              <h2 id="an-dias">Días de la semana</h2>
              @if (mejorDia(); as d) { <span class="a-ayuda">Se gana más los {{ d.nombre.toLowerCase() }}</span> }
            </div>
            <ol class="an-semana">
              @for (f of dias(); track f.clave) {
                <li class="an-semana__dia" tabindex="0" [class.an-semana__dia--mejor]="f.clave === mejorDia()?.clave"
                  [title]="f.nombre + ': ' + usd(f.gananciaUsd ?? 0) + ' de ganancia · ' + f.cantidad + (f.cantidad === 1 ? ' venta' : ' ventas')">
                  <span class="an-semana__valor">{{ usdCorto(f.gananciaUsd ?? 0) }}</span>
                  <span class="an-semana__pista"><span class="an-semana__col" [class.an-semana__col--cero]="(f.gananciaUsd ?? 0) <= 0" [style.height.%]="ancho(f, dias())"></span></span>
                  <span class="an-semana__nombre" aria-hidden="true">{{ f.nombre.slice(0, 3) }}</span>
                  <span class="a-oculto">{{ f.nombre }}: {{ usd(f.gananciaUsd ?? 0) }} de ganancia, {{ f.cantidad }} {{ f.cantidad === 1 ? 'venta' : 'ventas' }}</span>
                </li>
              }
            </ol>
          </section>

          <!-- 8. Clientes -->
          <section class="an-bloque" aria-labelledby="an-cli">
            <div class="an-bloque__cabeza"><h2 id="an-cli">Clientes</h2></div>
            @let c = clientes();
            <dl class="an-mini-nums">
              <div><dt>Compraron</dt><dd>{{ c.unicos }}</dd></div>
              <div><dt>Repitieron</dt><dd>{{ c.recurrentes }}</dd></div>
              <div><dt>Ventas sin cliente</dt><dd>{{ c.sinCliente }}</dd></div>
            </dl>
            @if (c.mejores.length) {
              <h3 class="an-sub">Clientes que más ganancia dejaron</h3>
              <ol class="an-ranking an-ranking--compacto">
                @for (f of c.mejores; track f.clave) {
                  <li>
                    <div class="an-ranking__fila"><span class="an-ranking__nombre">{{ f.nombre }}</span><strong [class.an-neg]="(f.gananciaUsd ?? 0) < 0">{{ usd(f.gananciaUsd ?? 0) }}</strong></div>
                    <small>{{ f.cantidad }} {{ f.cantidad === 1 ? 'compra' : 'compras' }}</small>
                  </li>
                }
              </ol>
            } @else {
              <p class="a-ayuda">Cargá el cliente en cada venta para ver quiénes dejan más ganancia.</p>
            }
          </section>
        </div>
      }

      <!-- 9. Inventario: foto de hoy -->
      <section class="an-bloque an-inventario" aria-labelledby="an-inv">
        <div class="an-bloque__cabeza">
          <h2 id="an-inv">Inventario</h2>
          <span class="a-ayuda">Cómo está el stock hoy (no depende del período)</span>
        </div>
        @let inv = inventario();
        <dl class="an-mini-nums an-mini-nums--4">
          <div><dt>Unidades en stock</dt><dd>{{ entero(inv.unidades) }}</dd><small>{{ inv.productosConStock }} productos</small></div>
          <div><dt>Invertido (costo)</dt><dd>{{ usd(inv.costoUsd) }}</dd>@if (inv.sinCosto) { <small class="an-aviso">{{ inv.sinCosto }} sin costo cargado</small> }</div>
          <div><dt>Valor de venta</dt><dd>{{ usd(inv.ventaUsd) }}</dd>@if (inv.sinPrecio) { <small class="an-aviso">{{ inv.sinPrecio }} sin precio</small> }</div>
          <div><dt>Ganancia potencial</dt><dd [class.an-neg]="inv.ventaUsd - inv.costoUsd < 0">{{ usd(inv.ventaUsd - inv.costoUsd) }}</dd><small>Si se vende todo al precio actual</small></div>
        </dl>

        <ul class="an-alertas">
          <li [class.an-alertas--ok]="!inv.quietos"><app-icono nombre="reloj" [tam]="15" />
            <span><strong>{{ inv.quietos }}</strong> {{ inv.quietos === 1 ? 'producto lleva' : 'productos llevan' }} más de 60 días en stock</span></li>
          <li [class.an-alertas--ok]="!inv.enTecnico"><app-icono nombre="tecnico" [tam]="15" />
            <span><strong>{{ inv.enTecnico }}</strong> en el servicio técnico</span></li>
          <li [class.an-alertas--ok]="!inv.ocultos"><app-icono nombre="ojo-tachado" [tam]="15" />
            <span><strong>{{ inv.ocultos }}</strong> con stock pero ocultos en la tienda</span></li>
        </ul>

        <div class="an-grilla an-grilla--plana">
          <div>
            <h3 class="an-sub">Más tiempo en stock</h3>
            <ol class="an-ranking an-ranking--compacto">
              @for (p of inv.masAntiguos; track p.id) {
                <li>
                  <div class="an-ranking__fila"><span class="an-ranking__nombre">{{ p.nombre }}</span><strong>{{ p.dias }} {{ p.dias === 1 ? 'día' : 'días' }}</strong></div>
                  <small>{{ p.cantidad }} en stock</small>
                </li>
              } @empty {
                <li class="a-ayuda">No hay productos con stock.</li>
              }
            </ol>
          </div>
          <div>
            <h3 class="an-sub">Stock por categoría</h3>
            <ol class="an-partes an-partes--compacto">
              @for (f of inv.porCategoria; track f.clave) {
                <li>
                  <strong class="an-partes__pct">{{ pct(f.cantidad / inv.unidades) }}</strong>
                  <span class="an-partes__nombre">{{ f.nombre }}<small>{{ usd(f.montoUsd) }} a costo</small></span>
                  <span class="an-partes__monto">{{ f.cantidad }} u.</span>
                </li>
              }
            </ol>
          </div>
        </div>
      </section>
    }
  `,
})
export class Analiticas {
  private readonly gestion = inject(GestionDatos);
  private readonly admin = inject(AdminDatos);
  private readonly dolar = inject(DolarService);

  protected readonly periodos = PERIODOS;
  protected readonly usd = usd;
  protected readonly pct = pct;
  protected readonly entero = entero;
  protected readonly usdCorto = usdCorto;
  protected readonly abs = Math.abs;

  // Por defecto, el período comercial (del 10 al 11 del mes siguiente); "Elegir fechas" arranca con esas mismas fechas
  protected readonly periodo = signal<Periodo>('ciclo');
  protected readonly desde = signal(aLocalDia(cicloComercial()[0]));
  protected readonly hasta = signal(aLocalDia(new Date(cicloComercial()[1].getTime() - DIA)));

  protected readonly ventas = signal<VentaAnalitica[]>([]);
  private readonly ventasAnteriores = signal<VentaAnalitica[]>([]);
  private readonly egresos = signal<Egreso[]>([]);
  private readonly productosInv = signal<ProductoConModelo[]>([]);
  private readonly staff = signal<Staff[]>([]);
  protected readonly cargando = signal(true);
  /** Ya llegó la primera carga (después, al cambiar de período, se atenúa lo anterior en vez de vaciar) */
  protected readonly listo = signal(false);
  protected readonly error = signal('');
  private pedido = 0;

  // ---------- Período ----------

  protected readonly rango = computed<Rango | null>(() => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const finHoy = new Date(hoy.getTime() + DIA);
    switch (this.periodo()) {
      case 'ciclo': return cicloComercial(hoy);
      case 'hoy': return [hoy, finHoy];
      case '7d': return [new Date(hoy.getTime() - 6 * DIA), finHoy];
      case 'mes': return [new Date(hoy.getFullYear(), hoy.getMonth(), 1), finHoy];
      case 'ciclo-anterior': return cicloComercial(hoy, -1);
      case '90d': return [new Date(hoy.getTime() - 89 * DIA), finHoy];
      case 'anio': return [new Date(hoy.getFullYear(), 0, 1), finHoy];
      case 'rango': {
        const d = this.desde() ? new Date(`${this.desde()}T00:00`) : new Date(0);
        const h = this.hasta() ? new Date(new Date(`${this.hasta()}T00:00`).getTime() + DIA) : finHoy;
        return h > d ? [d, h] : [d, new Date(d.getTime() + DIA)];
      }
      default: return null;
    }
  }, { equal: igualRango });

  /** Período anterior equivalente, para comparar (null en "Todo" o un rango sin fecha de inicio) */
  protected readonly anterior = computed<Rango | null>(() => {
    const r = this.rango();
    if (!r || r[0].getTime() === 0) return null;
    const [d, h] = r;
    switch (this.periodo()) {
      case 'ciclo': {
        // el ciclo anterior, recortado a los mismos días que van del actual
        const ini = cicloComercial(d, -1)[0];
        const finHoy = new Date(new Date().setHours(0, 0, 0, 0) + DIA);
        const transcurrido = Math.min(h.getTime(), finHoy.getTime()) - d.getTime();
        return [ini, new Date(Math.min(ini.getTime() + transcurrido, d.getTime()))];
      }
      case 'mes': {
        // del 1 al mismo día del mes anterior
        const ini = new Date(d.getFullYear(), d.getMonth() - 1, 1);
        const fin = new Date(Math.min(ini.getTime() + (h.getTime() - d.getTime()), d.getTime()));
        return [ini, fin];
      }
      case 'ciclo-anterior': return cicloComercial(d, -1);
      case 'anio': return [new Date(d.getFullYear() - 1, 0, 1), new Date(h.getFullYear() - 1, h.getMonth(), h.getDate())];
      default: return [new Date(d.getTime() - (h.getTime() - d.getTime())), d];
    }
  }, { equal: igualRango });

  protected readonly textoPeriodo = computed(() => {
    if (this.periodo() === 'ciclo' || this.periodo() === 'ciclo-anterior') return `Período ${this.textoRango(this.rango()!)}`;
    if (this.periodo() !== 'rango') return PERIODOS.find((p) => p.valor === this.periodo())!.texto;
    return this.textoRango(this.rango()!);
  });

  protected textoRango([d, h]: Rango): string {
    const f = (x: Date) => x.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });
    const ultimo = new Date(h.getTime() - 1);
    if (d.getTime() === 0) return `hasta el ${f(ultimo)}`;
    return d.toDateString() === ultimo.toDateString() ? `el ${f(d)}` : `del ${f(d)} al ${f(ultimo)}`;
  }

  // ---------- Cálculos ----------

  private readonly stats = computed(() =>
    calcularEstadisticas(this.ventas(), egresosEnRango(this.egresos(), this.rango()), this.dolar.tc()),
  );
  private readonly statsAnteriores = computed(() => {
    const a = this.anterior();
    return a ? calcularEstadisticas(this.ventasAnteriores(), egresosEnRango(this.egresos(), a), this.dolar.tc()) : null;
  });

  protected readonly kpis = computed<Kpi[]>(() => {
    const e = this.stats();
    const p = this.statsAnteriores();
    const cmp = (a: number, b: number | undefined) => (p ? variacion(a, b ?? 0) : null);
    const porVenta = e.ventas ? e.brutaUsd / e.ventas : 0;
    const porVentaAnt = p?.ventas ? p.brutaUsd / p.ventas : 0;
    // Primero lo que queda en el bolsillo; la facturación va al final, como referencia
    return [
      {
        rotulo: 'Ganancia neta', icono: 'moneda', valor: usd(e.netaUsd), negativo: e.netaUsd < 0, cambio: cmp(e.netaUsd, p?.netaUsd),
        detalle: p ? `antes ${usd(p.netaUsd)}` : undefined, ayuda: 'Lo que queda: ganancia bruta menos egresos del local y comisiones de los vendedores.',
      },
      {
        rotulo: 'Ganancia bruta', icono: 'grafico', valor: usd(e.brutaUsd), negativo: e.brutaUsd < 0, cambio: cmp(e.brutaUsd, p?.brutaUsd),
        detalle: e.sinCosto ? `${e.sinCosto} ${e.sinCosto === 1 ? 'producto' : 'productos'} sin costo cargado` : undefined,
        ayuda: 'Lo cobrado menos lo que costaron los productos vendidos. Los productos sin costo cargado cuentan enteros como ganancia.',
      },
      {
        rotulo: 'Ganancia por venta', icono: 'tarjeta', valor: usd(porVenta), negativo: porVenta < 0, cambio: p ? variacion(porVenta, porVentaAnt) : null,
        ayuda: 'Ganancia bruta dividida por la cantidad de ventas.',
      },
      { rotulo: 'Ventas', icono: 'recibo', valor: entero(e.ventas), cambio: cmp(e.ventas, p?.ventas), detalle: `${e.equipos} equipos · ${e.accesorios} accesorios` },
      {
        rotulo: 'Egresos + comisiones', icono: 'egreso', valor: usd(e.egresosUsd + e.comisionesUsd),
        cambio: null, detalle: `egresos ${usd(e.egresosUsd)} · comisiones ${usd(e.comisionesUsd)}`,
      },
      {
        rotulo: 'Facturación', icono: 'ventas', valor: usd(e.totalUsd), cambio: cmp(e.totalUsd, p?.totalUsd),
        detalle: `margen neto ${pct(e.margenNeto)}`, ayuda: 'Todo lo cobrado, antes de restar costos y gastos.',
      },
    ];
  });

  protected readonly serie = computed(() => serieTemporal(this.ventas(), this.rango(), this.dolar.tc()));
  protected readonly mejorPunto = computed(() => {
    const pts = this.serie().puntos.filter((p) => p.ventas);
    return pts.length > 1 ? pts.reduce((a, b) => (b.gananciaUsd > a.gananciaUsd ? b : a)) : null;
  });

  private readonly todosProductos = computed(() => rankingProductos(this.ventas(), this.dolar.tc()));
  protected readonly productos = computed(() => this.todosProductos().slice(0, 8));
  protected readonly totalGananciaProductos = computed(() => this.todosProductos().reduce((s, f) => s + (f.gananciaUsd ?? 0), 0) || 1);
  private readonly vendedores = computed(() => rankingVendedores(this.ventas(), this.dolar.tc()));

  /** Podio: los empleados activos (también los que no vendieron), del que más ganancia dejó al que menos */
  protected readonly podio = computed<LugarPodio[]>(() => {
    const porId = new Map(this.vendedores().map((f) => [f.clave, f]));
    return this.staff()
      .filter((p) => p.rol === 'Empleado' && p.activo)
      .map((p) => {
        const f = porId.get(p.id);
        return {
          clave: p.id, nombre: p.nombre, cantidad: f?.cantidad ?? 0, montoUsd: f?.montoUsd ?? 0,
          gananciaUsd: f?.gananciaUsd ?? 0, extraUsd: f?.extraUsd ?? 0,
        };
      })
      .sort((a, b) => b.gananciaUsd - a.gananciaUsd || b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre))
      .slice(0, 3)
      .map((f, i) => {
        const p = this.staff().find((x) => x.id === f.clave)!;
        return { ...f, puesto: i + 1, foto: urlStaff(p.imagen_path, p.actualizado_en), iniciales: iniciales(p.nombre) };
      });
  });

  /** Lo que vendieron los que no están en el podio (los dueños, o ventas sin vendedor) */
  protected readonly resto = computed(() => {
    const enPodio = new Set(this.podio().map((p) => p.clave));
    const fuera = this.vendedores().filter((f) => !enPodio.has(f.clave));
    const cantidad = fuera.reduce((s, f) => s + f.cantidad, 0);
    return cantidad ? { cantidad, gananciaUsd: fuera.reduce((s, f) => s + (f.gananciaUsd ?? 0), 0) } : null;
  });

  protected readonly pagos = computed(() => rankingPagos(this.ventas(), this.dolar.tc()));
  private readonly todasCategorias = computed(() => rankingCategorias(this.ventas(), this.dolar.tc()));
  protected readonly categorias = computed(() => this.todasCategorias().slice(0, 8));
  protected readonly dias = computed(() => porDiaSemana(this.ventas(), this.dolar.tc()));
  protected readonly mejorDia = computed(() => {
    const d = this.dias().filter((x) => x.cantidad);
    return d.length > 1 ? d.reduce((a, b) => ((b.gananciaUsd ?? 0) > (a.gananciaUsd ?? 0) ? b : a)) : null;
  });
  protected readonly clientes = computed(() => resumenClientes(this.ventas(), this.dolar.tc()));
  protected readonly inventario = computed(() => resumenInventario(this.productosInv(), this.dolar.tc()));

  /** Ganancia bruta del período (base de los porcentajes de vendedores) */
  protected readonly totalGanancia = computed(() => this.stats().brutaUsd || 1);
  protected readonly totalCategorias = computed(() => this.todasCategorias().reduce((s, f) => s + (f.gananciaUsd ?? 0), 0) || 1);
  protected readonly totalPagos = computed(() => this.pagos().reduce((s, f) => s + f.montoUsd, 0) || 1);

  /** Alto de la barra por ganancia: relativo al más alto (las pérdidas quedan en cero) */
  protected ancho(f: FilaRanking, lista: FilaRanking[]): number {
    const max = Math.max(...lista.map((x) => x.gananciaUsd ?? 0));
    return max > 0 ? Math.max(0, ((f.gananciaUsd ?? 0) / max) * 100) : 0;
  }

  // ---------- Carga ----------

  constructor() {
    // Lo que no depende del período: egresos e inventario
    this.cargarFijos();
    // Cada vez que cambia el período se piden sus ventas y las del período anterior
    effect(() => {
      const r = this.rango();
      const a = this.anterior();
      untracked(() => this.cargarVentas(r, a));
    });
  }

  protected recargar(): void {
    this.cargarFijos();
    this.cargarVentas(this.rango(), this.anterior());
  }

  private async cargarFijos(): Promise<void> {
    try {
      const [egresos, productos, staff] = await Promise.all([this.gestion.egresos(), this.admin.productos(), this.gestion.staff()]);
      this.egresos.set(egresos);
      this.productosInv.set(productos);
      this.staff.set(staff);
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  private async cargarVentas(rango: Rango | null, anterior: Rango | null): Promise<void> {
    const n = ++this.pedido;
    this.cargando.set(true);
    this.error.set('');
    try {
      const [actuales, previas] = await Promise.all([
        this.gestion.ventasAnaliticas(rango),
        anterior ? this.gestion.ventasAnaliticas(anterior) : Promise.resolve([]),
      ]);
      if (n !== this.pedido) return;
      this.ventas.set(actuales);
      this.ventasAnteriores.set(previas);
      this.listo.set(true);
    } catch (e) {
      if (n === this.pedido) this.error.set((e as Error).message);
    } finally {
      if (n === this.pedido) this.cargando.set(false);
    }
  }
}
