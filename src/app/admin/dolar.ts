import { Component, Injectable, OnDestroy, PLATFORM_ID, computed, inject, input, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * Cotización del dólar en Argentina.
 *   Fuente principal: DolarApi (https://dolarapi.com) — gratuita, sin API key, con CORS.
 *   Respaldo:         Bluelytics (https://bluelytics.com.ar) si DolarApi no responde.
 *   Sin conexión:     último valor guardado en el navegador, marcado como "no actualizado".
 * El valor de referencia del panel es el dólar blue (venta), que es el que se usa en el local.
 */
export interface Cotizacion {
  blue: { compra: number; venta: number };
  oficial: { compra: number; venta: number } | null;
  /** Cuándo la fuente actualizó el valor (ISO) */
  actualizado: string;
  fuente: 'DolarApi' | 'Bluelytics';
}

const CLAVE_CACHE = 'sp-tc-dolar';
const CADA_MS = 10 * 60 * 1000; // refresco cada 10 minutos
const TIEMPO_MAX_MS = 8000;

@Injectable({ providedIn: 'root' })
export class DolarService {
  private readonly esNavegador = isPlatformBrowser(inject(PLATFORM_ID));

  readonly cotizacion = signal<Cotizacion | null>(null);
  readonly cargando = signal(false);
  /** true si no se pudo consultar y lo que se ve (si se ve algo) es el último valor guardado */
  readonly sinConexion = signal(false);
  /** Valor de referencia (blue venta) o null si no hay ningún dato */
  readonly tc = computed(() => this.cotizacion()?.blue.venta ?? null);
  /** El valor no es de hoy (fin de semana / feriado, o quedó el de la cache) */
  readonly esViejo = computed(() => {
    const c = this.cotizacion();
    return !!c && new Date(c.actualizado).toDateString() !== new Date().toDateString();
  });

  private timer: ReturnType<typeof setInterval> | null = null;
  private usuarios = 0;

  constructor() {
    if (!this.esNavegador) return;
    try {
      const guardada = localStorage.getItem(CLAVE_CACHE);
      if (guardada) this.cotizacion.set(JSON.parse(guardada) as Cotizacion);
    } catch {
      /* cache corrupta: se ignora */
    }
  }

  /** Empieza a refrescar (lo llama el widget al montarse) */
  suscribir(): void {
    if (!this.esNavegador) return;
    this.usuarios++;
    if (this.timer) return;
    this.actualizar();
    this.timer = setInterval(() => this.actualizar(), CADA_MS);
    document.addEventListener('visibilitychange', this.alVolver);
  }

  desuscribir(): void {
    if (--this.usuarios > 0 || !this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    document.removeEventListener('visibilitychange', this.alVolver);
  }

  private readonly alVolver = () => {
    if (document.visibilityState !== 'visible') return;
    const c = this.cotizacion();
    if (!c || this.sinConexion() || Date.now() - Date.parse(c.actualizado) > CADA_MS) this.actualizar();
  };

  async actualizar(): Promise<void> {
    if (this.cargando()) return;
    this.cargando.set(true);
    try {
      const c = await desdeDolarApi().catch(() => desdeBluelytics());
      this.cotizacion.set(c);
      this.sinConexion.set(false);
      try {
        localStorage.setItem(CLAVE_CACHE, JSON.stringify(c));
      } catch {
        /* sin espacio / modo privado */
      }
    } catch {
      this.sinConexion.set(true);
    } finally {
      this.cargando.set(false);
    }
  }
}

async function pedir<T>(url: string): Promise<T> {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIEMPO_MAX_MS), cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as T;
}

function valido(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

interface DolarApiFila {
  compra: number;
  venta: number;
  fechaActualizacion: string;
}

async function desdeDolarApi(): Promise<Cotizacion> {
  const [blue, oficial] = await Promise.all([
    pedir<DolarApiFila>('https://dolarapi.com/v1/dolares/blue'),
    pedir<DolarApiFila>('https://dolarapi.com/v1/dolares/oficial').catch(() => null),
  ]);
  if (!valido(blue.venta) || !valido(blue.compra)) throw new Error('Respuesta inválida');
  return {
    blue: { compra: blue.compra, venta: blue.venta },
    oficial: oficial && valido(oficial.venta) ? { compra: oficial.compra, venta: oficial.venta } : null,
    actualizado: blue.fechaActualizacion || new Date().toISOString(),
    fuente: 'DolarApi',
  };
}

interface BluelyticsRespuesta {
  oficial: { value_buy: number; value_sell: number };
  blue: { value_buy: number; value_sell: number };
  last_update: string;
}

async function desdeBluelytics(): Promise<Cotizacion> {
  const r = await pedir<BluelyticsRespuesta>('https://api.bluelytics.com.ar/v2/latest');
  if (!valido(r.blue?.value_sell) || !valido(r.blue?.value_buy)) throw new Error('Respuesta inválida');
  return {
    blue: { compra: r.blue.value_buy, venta: r.blue.value_sell },
    oficial: valido(r.oficial?.value_sell) ? { compra: r.oficial.value_buy, venta: r.oficial.value_sell } : null,
    actualizado: r.last_update || new Date().toISOString(),
    fuente: 'Bluelytics',
  };
}

const pesos = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

/** Cotizador del menú: "TC DÓLAR" con el blue de hoy */
@Component({
  selector: 'app-dolar',
  template: `
    <section class="a-dolar" [class.a-dolar--compacto]="compacto()" aria-label="Tipo de cambio del dólar" aria-live="polite">
      @if (compacto()) {
        <span class="a-dolar__titulo">TC</span>
        <!-- @for con track por valor: al cambiar la cotización el número se vuelve a crear y entra animado -->
        @for (v of [dolar.cotizacion()?.blue?.venta ?? null]; track v) {
          <strong class="a-dolar__compacto a-dolar__num">{{ v !== null ? '$ ' + f(v) : '—' }}</strong>
        }
      } @else {
        <div class="a-dolar__cabeza">
          <span class="a-dolar__titulo">
            <i class="a-dolar__luz" [class.a-dolar__luz--off]="dolar.sinConexion() || !dolar.cotizacion()" aria-hidden="true"></i>
            TC DÓLAR <small>Blue</small>
          </span>
          <button type="button" class="a-dolar__refrescar" [class.a-dolar__refrescar--girando]="dolar.cargando()"
            (click)="dolar.actualizar()" [disabled]="dolar.cargando()"
            aria-label="Actualizar cotización" title="Actualizar"><span aria-hidden="true">↻</span></button>
        </div>

        @if (dolar.cotizacion(); as c) {
          <dl class="a-dolar__valores">
            <div><dt>Compra</dt>@for (v of [c.blue.compra]; track v) { <dd class="a-dolar__num">$ {{ f(v) }}</dd> }</div>
            <div class="a-dolar__venta"><dt>Venta</dt>@for (v of [c.blue.venta]; track v) { <dd class="a-dolar__num">$ {{ f(v) }}</dd> }</div>
          </dl>
          <p class="a-dolar__pie" [class.a-dolar__pie--aviso]="dolar.sinConexion()">
            @if (c.oficial) { <span>Oficial $ {{ f(c.oficial.venta) }}</span> }
            <span>
              @if (dolar.sinConexion()) { Sin conexión · {{ hora(c.actualizado) }} }
              @else if (dolar.esViejo()) { Cierre {{ hora(c.actualizado) }} }
              @else { {{ hora(c.actualizado) }} }
            </span>
          </p>
        } @else {
          <p class="a-dolar__vacio">{{ dolar.cargando() ? 'Cargando…' : 'Cotización no disponible. Reintentá en un rato.' }}</p>
        }
      }
    </section>
  `,
})
export class Dolar implements OnDestroy {
  protected readonly dolar = inject(DolarService);
  readonly compacto = input(false);

  constructor() {
    this.dolar.suscribir();
  }

  ngOnDestroy(): void {
    this.dolar.desuscribir();
  }

  protected f(n: number): string {
    return pesos.format(n);
  }

  protected hora(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const hoy = d.toDateString() === new Date().toDateString();
    return hoy
      ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
      : d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  }
}
