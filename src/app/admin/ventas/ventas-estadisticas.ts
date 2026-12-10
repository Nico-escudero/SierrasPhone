import { Component, computed, input, output, signal } from '@angular/core';
import { Icono } from '../icono';
import { Estadisticas } from './ventas-stats';
import { dinero } from './ventas-util';

type Clave = 'unidades' | 'bruta' | 'neta' | 'egresos' | 'costos' | 'canjes';
const CLAVE_OCULTAS = 'sp-stats-ocultas';

function leerOcultas(): Set<Clave> {
  try {
    return new Set(JSON.parse(localStorage.getItem(CLAVE_OCULTAS) ?? '[]') as Clave[]);
  } catch {
    return new Set();
  }
}

/** Usd redondeado, sin centavos: "US$ 9.575" */
function usd(n: number): string {
  return dinero(Math.round(n), 'ARS').replace('$ ', 'US$ ');
}

@Component({
  selector: 'app-ventas-estadisticas',
  imports: [Icono],
  template: `
    <ul class="a-stats" aria-label="Estadísticas del período">
      <!-- Unidades -->
      <li class="a-stat" [class.a-stat--oculta]="oculta('unidades')">
        <span class="a-stat__icono"><app-icono nombre="productos" [tam]="18" /></span>
        <div class="a-stat__texto">
          <span class="a-stat__rotulo">Unidades vendidas</span>
          <strong class="a-stat__valor">
            <span class="a-stat__par" title="Equipos" aria-hidden="true"><app-icono nombre="celular" [tam]="15" /> {{ e().equipos }}</span>
            <span class="a-stat__sep" aria-hidden="true">·</span>
            <span class="a-stat__par" title="Accesorios" aria-hidden="true"><app-icono nombre="auriculares" [tam]="15" /> {{ e().accesorios }}</span>
            <span class="a-oculto">{{ e().equipos }} equipos y {{ e().accesorios }} accesorios</span>
          </strong>
          <span class="a-stat__extra">{{ e().ventas }} venta{{ e().ventas === 1 ? '' : 's' }} · {{ usd(e().totalUsd) }}</span>
        </div>
        <button class="a-stat__ojo" type="button" (click)="alternar('unidades')"
          [attr.aria-label]="oculta('unidades') ? 'Mostrar unidades vendidas' : 'Ocultar unidades vendidas'">
          <app-icono [nombre]="oculta('unidades') ? 'ojo-tachado' : 'ojo'" [tam]="14" />
        </button>
      </li>

      <!-- Ganancia bruta -->
      <li class="a-stat" [class.a-stat--oculta]="oculta('bruta')">
        <span class="a-stat__icono"><app-icono nombre="grafico" [tam]="18" /></span>
        <div class="a-stat__texto">
          <span class="a-stat__rotulo">
            Ganancia bruta <small>Margen {{ pct(e().margen) }}</small>
            <span class="a-stat__ayuda" tabindex="0" role="img" aria-label="Ayuda"
              title="Total vendido menos el costo de los productos vendidos.">
              <app-icono nombre="ayuda" [tam]="12" /></span>
          </span>
          <strong class="a-stat__valor" [class.a-stat__valor--neg]="e().brutaUsd < 0">{{ usd(e().brutaUsd) }}</strong>
          @if (e().sinCosto) {
            <span class="a-stat__extra a-stat__extra--aviso">{{ e().sinCosto }} unidad{{ e().sinCosto === 1 ? '' : 'es' }} sin costo cargado</span>
          }
        </div>
        <button class="a-stat__ojo" type="button" (click)="alternar('bruta')"
          [attr.aria-label]="oculta('bruta') ? 'Mostrar ganancia bruta' : 'Ocultar ganancia bruta'">
          <app-icono [nombre]="oculta('bruta') ? 'ojo-tachado' : 'ojo'" [tam]="14" />
        </button>
      </li>

      <!-- Ganancia neta -->
      <li class="a-stat" [class.a-stat--oculta]="oculta('neta')">
        <span class="a-stat__icono"><app-icono nombre="grafico" [tam]="18" /></span>
        <div class="a-stat__texto">
          <span class="a-stat__rotulo">
            Ganancia neta
            <span class="a-stat__ayuda" tabindex="0" role="img" aria-label="Ayuda"
              title="Ganancia bruta menos egresos y comisiones de los vendedores.">
              <app-icono nombre="ayuda" [tam]="12" /></span>
          </span>
          <strong class="a-stat__valor" [class.a-stat__valor--neg]="e().netaUsd < 0">
            {{ usd(e().netaUsd) }} <small>({{ pct(e().margenNeto) }})</small>
          </strong>
          @if (e().comisionesUsd) { <span class="a-stat__extra">Comisiones: {{ usd(e().comisionesUsd) }}</span> }
        </div>
        <button class="a-stat__ojo" type="button" (click)="alternar('neta')"
          [attr.aria-label]="oculta('neta') ? 'Mostrar ganancia neta' : 'Ocultar ganancia neta'">
          <app-icono [nombre]="oculta('neta') ? 'ojo-tachado' : 'ojo'" [tam]="14" />
        </button>
      </li>

      <!-- Egresos -->
      <li class="a-stat" [class.a-stat--oculta]="oculta('egresos')">
        <span class="a-stat__icono"><app-icono nombre="egreso" [tam]="18" /></span>
        <div class="a-stat__texto">
          <span class="a-stat__rotulo">
            Egresos
            <span class="a-stat__ayuda" tabindex="0" role="img" aria-label="Ayuda"
              title="Gastos del local cargados con “Nuevo egreso” en el período. Los pesos se pasan a dólares con el TC del día del gasto.">
              <app-icono nombre="ayuda" [tam]="12" /></span>
          </span>
          <strong class="a-stat__valor">{{ usd(e().egresosUsd) }}</strong>
          <span class="a-stat__extra">USD: <b>{{ dinero(e().egresosPorMoneda.USD, 'USD') }}</b> · ARS: <b>{{ dinero(e().egresosPorMoneda.ARS, 'ARS') }}</b></span>
        </div>
        <button class="a-stat__ver" type="button" (click)="verEgresos.emit()">Ver</button>
        <button class="a-stat__ojo" type="button" (click)="alternar('egresos')"
          [attr.aria-label]="oculta('egresos') ? 'Mostrar egresos' : 'Ocultar egresos'">
          <app-icono [nombre]="oculta('egresos') ? 'ojo-tachado' : 'ojo'" [tam]="14" />
        </button>
      </li>

      <!-- Costos -->
      <li class="a-stat" [class.a-stat--oculta]="oculta('costos')">
        <span class="a-stat__icono"><app-icono nombre="productos" [tam]="18" /></span>
        <div class="a-stat__texto">
          <span class="a-stat__rotulo">
            Costos productos
            <span class="a-stat__ayuda" tabindex="0" role="img" aria-label="Ayuda"
              title="Lo que costaron los productos vendidos (el costo se carga en cada producto del inventario).">
              <app-icono nombre="ayuda" [tam]="12" /></span>
          </span>
          <strong class="a-stat__valor">{{ usd(e().costoUsd) }}</strong>
          <span class="a-stat__extra">USD: <b>{{ dinero(e().costoPorMoneda.USD, 'USD') }}</b> · ARS: <b>{{ dinero(e().costoPorMoneda.ARS, 'ARS') }}</b></span>
        </div>
        <button class="a-stat__ojo" type="button" (click)="alternar('costos')"
          [attr.aria-label]="oculta('costos') ? 'Mostrar costos' : 'Ocultar costos'">
          <app-icono [nombre]="oculta('costos') ? 'ojo-tachado' : 'ojo'" [tam]="14" />
        </button>
      </li>

      <!-- Canjes -->
      <li class="a-stat" [class.a-stat--oculta]="oculta('canjes')">
        <span class="a-stat__icono"><app-icono nombre="canje" [tam]="18" /></span>
        <div class="a-stat__texto">
          <span class="a-stat__rotulo">
            Inversión canjes
            <span class="a-stat__ayuda" tabindex="0" role="img" aria-label="Ayuda"
              title="Valor de los equipos recibidos como parte de pago (método “Canje”).">
              <app-icono nombre="ayuda" [tam]="12" /></span>
          </span>
          <strong class="a-stat__valor">{{ usd(e().canjesUsd) }}</strong>
        </div>
        <button class="a-stat__ojo" type="button" (click)="alternar('canjes')"
          [attr.aria-label]="oculta('canjes') ? 'Mostrar canjes' : 'Ocultar canjes'">
          <app-icono [nombre]="oculta('canjes') ? 'ojo-tachado' : 'ojo'" [tam]="14" />
        </button>
      </li>
    </ul>
  `,
})
export class VentasEstadisticas {
  readonly datos = input.required<Estadisticas>();
  readonly verEgresos = output<void>();

  protected readonly dinero = dinero;
  protected readonly usd = usd;
  protected readonly e = computed(() => this.datos());
  private readonly ocultas = signal<Set<Clave>>(leerOcultas());

  protected oculta(c: Clave): boolean {
    return this.ocultas().has(c);
  }

  protected alternar(c: Clave): void {
    const s = new Set(this.ocultas());
    if (s.has(c)) s.delete(c);
    else s.add(c);
    this.ocultas.set(s);
    try {
      localStorage.setItem(CLAVE_OCULTAS, JSON.stringify([...s]));
    } catch {
      /* sin localStorage: queda solo en esta sesión */
    }
  }

  protected pct(n: number): string {
    return `${(n * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`;
  }
}
