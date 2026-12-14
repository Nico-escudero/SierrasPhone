import { Component, input, signal } from '@angular/core';

export type DireccionOrden = 'asc' | 'desc';

/** Valor por el que se ordena una columna. null/'' van siempre al final. */
type Valor = string | number | boolean | null | undefined;

const comparar = new Intl.Collator('es', { numeric: true, sensitivity: 'base' }).compare;

/**
 * Orden de una lista del panel por columna.
 * Cada clic en la misma columna: ascendente → descendente → sin orden (vuelve al orden original).
 */
export class OrdenTabla<T, K extends string = string> {
  readonly clave = signal<K | null>(null);
  readonly direccion = signal<DireccionOrden>('asc');

  constructor(private readonly valores: Record<K, (x: T) => Valor>) {}

  alternar(clave: K): void {
    if (this.clave() !== clave) {
      this.clave.set(clave);
      this.direccion.set('asc');
    } else if (this.direccion() === 'asc') {
      this.direccion.set('desc');
    } else {
      this.clave.set(null);
    }
  }

  /** Devuelve una copia ordenada (o la misma lista si no hay columna elegida). Lee las signals: usar dentro de un computed. */
  aplicar(lista: T[]): T[] {
    const clave = this.clave();
    if (!clave) return lista;
    const valor = this.valores[clave];
    const signo = this.direccion() === 'asc' ? 1 : -1;
    return [...lista].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      const vacioA = va === null || va === undefined || va === '';
      const vacioB = vb === null || vb === undefined || vb === '';
      if (vacioA || vacioB) return vacioA === vacioB ? 0 : vacioA ? 1 : -1; // vacíos al final en los dos sentidos
      if (typeof va === 'string' || typeof vb === 'string') return comparar(String(va), String(vb)) * signo;
      return (Number(va) - Number(vb)) * signo;
    });
  }
}

/** Botón de cabecera: texto de la columna + flechita que indica el orden */
@Component({
  selector: 'app-orden-col',
  template: `
    <button type="button" class="a-orden" [class.a-orden--activo]="orden().clave() === clave()"
      [attr.data-dir]="orden().clave() === clave() ? orden().direccion() : null"
      [attr.aria-label]="'Ordenar por ' + etiqueta() + (orden().clave() === clave() ? (orden().direccion() === 'asc' ? ' (ascendente)' : ' (descendente)') : '')"
      (click)="orden().alternar(clave())">
      <span>{{ etiqueta() }}</span>
      <svg class="a-orden__flechas" width="8" height="12" viewBox="0 0 8 12" aria-hidden="true">
        <path class="a-orden__sube" d="M4 0.5 7.5 4.5H0.5z" />
        <path class="a-orden__baja" d="M4 11.5 0.5 7.5h7z" />
      </svg>
    </button>
  `,
})
export class OrdenCol {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly orden = input.required<OrdenTabla<any, any>>();
  readonly clave = input.required<string>();
  readonly etiqueta = input.required<string>();
}
