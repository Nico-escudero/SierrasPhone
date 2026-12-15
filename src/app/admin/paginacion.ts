import { Component, ElementRef, Signal, computed, inject, input, linkedSignal, output } from '@angular/core';

/** Elementos por página en las listas del panel */
export const POR_PAGINA = 15;

/**
 * Paginación de una lista que ya está en memoria.
 * Vuelve a la página 1 cuando cambian los filtros (lo que devuelve `filtros`); si la lista
 * se achica (por ejemplo al borrar), se queda en la última página que exista.
 */
export class Paginacion<T> {
  /** Página actual (desde 1) */
  readonly pagina = linkedSignal<string, number>({ source: () => JSON.stringify(this.filtros()), computation: () => 1 });
  readonly total = computed(() => this.lista().length);
  readonly paginas = computed(() => Math.max(1, Math.ceil(this.total() / this.porPagina)));
  /** Elementos de la página actual */
  /** Página realmente mostrada (la pedida, sin pasarse de la última) */
  readonly actual = computed(() => Math.min(this.pagina(), this.paginas()));
  readonly visibles = computed(() => {
    const p = this.actual();
    return this.lista().slice((p - 1) * this.porPagina, p * this.porPagina);
  });

  constructor(
    private readonly lista: Signal<T[]>,
    private readonly filtros: () => unknown,
    readonly porPagina = POR_PAGINA,
  ) {}
}

/** Números de página a mostrar: siempre la primera, la última y las vecinas de la actual (con "…" en los saltos) */
function numeros(actual: number, total: number): (number | null)[] {
  const set = new Set([1, total, actual - 1, actual, actual + 1].filter((n) => n >= 1 && n <= total));
  const orden = [...set].sort((a, b) => a - b);
  const salida: (number | null)[] = [];
  orden.forEach((n, i) => {
    if (i && n - orden[i - 1] > 1) salida.push(null);
    salida.push(n);
  });
  return salida;
}

/** Controles de paginación: anterior · 1 … 4 5 6 … 12 · siguiente. No se muestra si hay una sola página. */
@Component({
  selector: 'app-paginador',
  template: `
    @if (paginas() > 1) {
      <nav class="a-paginador" [attr.aria-label]="'Paginación de ' + que()">
        <span class="a-paginador__info">{{ desde() }}–{{ hasta() }} de {{ total() }}</span>
        <div class="a-paginador__botones">
          <button type="button" class="a-paginador__btn" [disabled]="pagina() <= 1 || deshabilitado()"
            (click)="ir(pagina() - 1)" aria-label="Página anterior">‹</button>
          @for (n of lista(); track $index) {
            @if (n === null) {
              <span class="a-paginador__salto" aria-hidden="true">…</span>
            } @else {
              <button type="button" class="a-paginador__btn" [attr.aria-current]="n === pagina() ? 'page' : null"
                [disabled]="deshabilitado()" (click)="ir(n)" [attr.aria-label]="'Página ' + n">{{ n }}</button>
            }
          }
          <button type="button" class="a-paginador__btn" [disabled]="pagina() >= paginas() || deshabilitado()"
            (click)="ir(pagina() + 1)" aria-label="Página siguiente">›</button>
        </div>
      </nav>
    }
  `,
})
export class Paginador {
  readonly pagina = input.required<number>();
  readonly total = input.required<number>();
  readonly porPagina = input(POR_PAGINA);
  /** Para el aria-label: "productos", "ventas"… */
  readonly que = input('la lista');
  readonly deshabilitado = input(false);
  readonly cambio = output<number>();

  protected readonly paginas = computed(() => Math.max(1, Math.ceil(this.total() / this.porPagina())));
  protected readonly desde = computed(() => Math.min(this.total(), (this.pagina() - 1) * this.porPagina() + 1));
  protected readonly hasta = computed(() => Math.min(this.total(), this.pagina() * this.porPagina()));
  protected readonly lista = computed(() => numeros(this.pagina(), this.paginas()));

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected ir(n: number): void {
    if (n < 1 || n > this.paginas() || n === this.pagina()) return;
    this.cambio.emit(n);
    // si el comienzo de la lista quedó arriba, fuera de la vista, se vuelve a él
    const lista = this.host.nativeElement.previousElementSibling;
    if (lista && lista.getBoundingClientRect().top < 0) lista.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}
