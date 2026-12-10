import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Egreso, Moneda } from '../../core/tipos';
import { DolarService } from '../dolar';
import { GestionDatos } from '../gestion-datos';
import { Icono } from '../icono';
import { aLocalInput, dinero } from './ventas-util';

/** Diálogo de egresos (gastos del local): alta y listado del período */
@Component({
  selector: 'app-egresos',
  imports: [DatePipe, Icono],
  template: `
    <dialog #dialogo class="a-dialogo a-dialogo--form" aria-labelledby="egresos-titulo">
      <div class="a-dialogo__cabeza">
        <h2 id="egresos-titulo">{{ modo() === 'nuevo' ? 'Nuevo egreso' : 'Egresos del período' }}</h2>
        <button class="a-icono-btn" type="button" aria-label="Cerrar" (click)="dialogo.close()"><app-icono nombre="cerrar" /></button>
      </div>

      @if (modo() === 'nuevo') {
        <form class="a-reserva-form" (submit)="$event.preventDefault(); guardar()" novalidate>
          <label class="a-campo">
            Concepto *
            <input class="a-input" type="text" maxlength="80" placeholder="Ej: alquiler, envío, repuestos" [value]="concepto()"
              (input)="concepto.set($any($event.target).value)" />
          </label>
          <div class="a-fila">
            <div class="a-campo">
              <label for="egreso-monto">Monto *</label>
              <div class="a-precio">
                <input id="egreso-monto" class="a-input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00"
                  [value]="monto() ?? ''" (input)="monto.set(numero($any($event.target).value))" />
                <div class="a-opciones a-opciones--moneda" role="group" aria-label="Moneda del egreso">
                  <button type="button" [attr.aria-pressed]="moneda() === 'ARS'" (click)="moneda.set('ARS')">$ ARS</button>
                  <button type="button" [attr.aria-pressed]="moneda() === 'USD'" (click)="moneda.set('USD')">US$</button>
                </div>
              </div>
            </div>
            <label class="a-campo">
              Fecha
              <input class="a-input" type="datetime-local" [value]="fecha()" (input)="fecha.set($any($event.target).value)" />
            </label>
          </div>
          <label class="a-campo">
            Notas
            <textarea class="a-input" [value]="notas()" (input)="notas.set($any($event.target).value)"></textarea>
          </label>
          @if (moneda() === 'ARS') {
            <p class="a-ayuda">Se guarda con el dólar del día ({{ dolar.tc() ? dinero(dolar.tc()!, 'ARS') : 'sin cotización' }}) para pasarlo a dólares en las estadísticas.</p>
          }
          @if (error()) { <p class="a-error" role="alert">{{ error() }}</p> }
          <div class="a-cliente-form__acciones">
            <button class="a-btn a-btn--sec" type="button" (click)="modo.set('lista')">Ver egresos</button>
            <button class="a-btn" type="submit" [disabled]="guardando()">{{ guardando() ? 'Guardando…' : 'Guardar egreso' }}</button>
          </div>
        </form>
      } @else {
        @if (!egresos().length) {
          <p class="a-vacio a-vacio--chico">No hay egresos en este período.</p>
        } @else {
          <ul class="a-detalle__lista">
            @for (g of egresos(); track g.id) {
              <li>
                <span>
                  {{ g.concepto }}
                  <span class="a-sub">{{ g.fecha | date: 'dd/MM/yy HH:mm' }}{{ g.notas ? ' · ' + g.notas : '' }}</span>
                </span>
                <span class="a-egreso__der">
                  <strong>{{ dinero(g.monto, g.moneda) }}</strong>
                  @if (confirmando() === g.id) {
                    <button class="a-btn a-btn--peligro a-btn--chico" type="button" (click)="borrar(g)">Sí, borrar</button>
                    <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="confirmando.set(null)">No</button>
                  } @else {
                    <button class="a-btn a-btn--texto a-btn--chico" type="button" (click)="confirmando.set(g.id)"
                      [attr.aria-label]="'Borrar egreso ' + g.concepto"><app-icono nombre="borrar" [tam]="14" /></button>
                  }
                </span>
              </li>
            }
          </ul>
        }
        @if (error()) { <p class="a-error" role="alert">{{ error() }}</p> }
        <div class="a-cliente-form__acciones">
          <button class="a-btn" type="button" (click)="nuevo()"><app-icono nombre="mas" [tam]="14" /> Nuevo egreso</button>
        </div>
      }
    </dialog>
  `,
})
export class Egresos {
  private readonly datos = inject(GestionDatos);
  protected readonly dolar = inject(DolarService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  /** Egresos del período elegido en Ventas */
  readonly egresos = input<Egreso[]>([]);
  readonly creado = output<Egreso>();
  readonly borrado = output<string>();

  protected readonly dinero = dinero;
  protected readonly modo = signal<'nuevo' | 'lista'>('nuevo');
  protected readonly concepto = signal('');
  protected readonly monto = signal<number | null>(null);
  protected readonly moneda = signal<Moneda>('ARS');
  protected readonly fecha = signal(aLocalInput(new Date()));
  protected readonly notas = signal('');
  protected readonly guardando = signal(false);
  protected readonly error = signal('');
  protected readonly confirmando = signal<string | null>(null);

  abrir(modo: 'nuevo' | 'lista'): void {
    if (modo === 'nuevo') this.nuevo();
    else this.modo.set('lista');
    this.error.set('');
    this.confirmando.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected nuevo(): void {
    this.modo.set('nuevo');
    this.concepto.set('');
    this.monto.set(null);
    this.fecha.set(aLocalInput(new Date()));
    this.notas.set('');
    this.error.set('');
  }

  protected numero(valor: string): number | null {
    if (valor === '') return null;
    const n = Math.round(Number(valor) * 100) / 100;
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  protected async guardar(): Promise<void> {
    const concepto = this.concepto().trim();
    if (!concepto) return this.error.set('Escribí el concepto del egreso.');
    if (!this.monto()) return this.error.set('Cargá el monto.');
    const fecha = new Date(this.fecha());
    if (Number.isNaN(fecha.getTime())) return this.error.set('Elegí una fecha válida.');
    const tc = this.dolar.tc();
    if (this.moneda() === 'ARS' && !tc) return this.error.set('No hay cotización del dólar para guardar un egreso en pesos. Probá en un rato.');
    this.guardando.set(true);
    this.error.set('');
    try {
      const g = await this.datos.guardarEgreso({
        concepto,
        monto: this.monto()!,
        moneda: this.moneda(),
        fecha: fecha.toISOString(),
        tc_dolar: tc,
        notas: this.notas().trim() || null,
      });
      this.creado.emit(g);
      this.dialogo().nativeElement.close();
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.guardando.set(false);
    }
  }

  protected async borrar(g: Egreso): Promise<void> {
    this.confirmando.set(null);
    try {
      await this.datos.borrarEgreso(g.id);
      this.borrado.emit(g.id);
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
