import { Component, computed, input, signal } from '@angular/core';
import { PuntoSerie } from './analiticas-calculo';
import { usd, usdCorto } from './formato';

/** Redondea el máximo del eje hacia arriba a un número "lindo" (1, 2, 2.5, 5 × 10^n) */
function techo(n: number): number {
  if (n <= 0) return 100;
  const base = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * base >= n) return m * base;
  return 10 * base;
}

/**
 * Ganancia en el tiempo: una barra por día o por mes, con tooltip al pasar el mouse o enfocar
 * (teclado) y una tabla con los mismos datos para lectores de pantalla.
 */
@Component({
  selector: 'app-an-barras',
  template: `
    <div class="an-barras" [style.--n]="puntos().length">
      <div class="an-barras__plano">
        <!-- Eje Y: tres líneas guía -->
        @for (t of ticks(); track t) {
          <div class="an-barras__guia" [style.bottom.%]="(t / maximo()) * 100">
            <span>{{ usdCorto(t) }}</span>
          </div>
        }
        <div class="an-barras__cols" (mouseleave)="activo.set(null)">
          @for (p of puntos(); track p.inicio.getTime(); let i = $index) {
            <div class="an-barras__col" tabindex="0" [class.an-barras__col--activa]="activo() === i"
              [attr.aria-label]="p.titulo + ': ' + usd(p.gananciaUsd) + ' de ganancia, ' + p.ventas + (p.ventas === 1 ? ' venta' : ' ventas')"
              (mouseenter)="activo.set(i)" (focus)="activo.set(i)" (blur)="activo.set(null)">
              <span class="an-barras__barra" [class.an-barras__barra--cero]="p.gananciaUsd <= 0"
                [style.height.%]="(max0(p.gananciaUsd) / maximo()) * 100"></span>
            </div>
          }
        </div>
        @if (activo() !== null) {
          @let p = puntos()[activo()!];
          <div class="an-barras__tip" role="status" [style.left.%]="posTip()">
            <span>{{ p.titulo }}</span>
            <strong [class.an-neg]="p.gananciaUsd < 0">{{ usd(p.gananciaUsd) }}</strong>
            <small>{{ p.ventas }} {{ p.ventas === 1 ? 'venta' : 'ventas' }} · facturado {{ usd(p.facturadoUsd) }}</small>
          </div>
        }
      </div>
      <div class="an-barras__x" aria-hidden="true">
        @for (p of puntos(); track p.inicio.getTime(); let i = $index) {
          <span>{{ i % paso() === 0 ? p.etiqueta : '' }}</span>
        }
      </div>
    </div>

    <details class="an-tabla-datos">
      <summary>Ver como tabla</summary>
      <table>
        <thead><tr><th scope="col">{{ porMes() ? 'Mes' : 'Día' }}</th><th scope="col">Ventas</th><th scope="col">Ganancia</th><th scope="col">Facturado</th></tr></thead>
        <tbody>
          @for (p of puntos(); track p.inicio.getTime()) {
            @if (p.ventas) {
              <tr><td>{{ p.titulo }}</td><td>{{ p.ventas }}</td><td>{{ usd(p.gananciaUsd) }}</td><td>{{ usd(p.facturadoUsd) }}</td></tr>
            }
          }
        </tbody>
      </table>
    </details>
  `,
})
export class GraficoBarras {
  readonly puntos = input.required<PuntoSerie[]>();
  readonly porMes = input(false);

  protected readonly usd = usd;
  protected readonly usdCorto = usdCorto;
  protected readonly activo = signal<number | null>(null);
  /** Un día a pérdida no dibuja barra hacia abajo: queda en cero */
  protected readonly max0 = (n: number) => Math.max(0, n);

  protected readonly maximo = computed(() => techo(Math.max(0, ...this.puntos().map((p) => p.gananciaUsd))));
  protected readonly ticks = computed(() => [0, this.maximo() / 2, this.maximo()]);
  /** Cada cuántas barras se escribe la etiqueta del eje X (máximo ~12) */
  protected readonly paso = computed(() => Math.max(1, Math.ceil(this.puntos().length / 12)));

  /** Centro de la barra activa, sin que el tooltip se salga por los costados */
  protected posTip(): number {
    const n = this.puntos().length;
    const pos = ((this.activo()! + 0.5) / n) * 100;
    return Math.min(88, Math.max(12, pos));
  }
}
