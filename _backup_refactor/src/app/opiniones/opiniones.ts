import { Component, DestroyRef, ElementRef, afterNextRender, inject, signal } from '@angular/core';
import { CALIFICACION, ESCRIBIR_RESENA_URL, OPINIONES, Opinion, RESENAS_GOOGLE_URL } from './opiniones-datos';

/** Segundos que tarda en pasar cada reseña (la vuelta completa escala con la cantidad) */
const SEGUNDOS_POR_RESENA = 7;

@Component({
  selector: 'app-opiniones',
  standalone: false,
  templateUrl: './opiniones.html',
  styleUrl: './opiniones.scss',
})
export class Opiniones {
  protected readonly opiniones = OPINIONES;
  protected readonly calificacion = CALIFICACION;
  protected readonly googleUrl = RESENAS_GOOGLE_URL;
  protected readonly escribirUrl = ESCRIBIR_RESENA_URL;
  protected readonly estrellas = [1, 2, 3, 4, 5];

  /** Duración de una vuelta de la cinta */
  protected readonly duracion = `${OPINIONES.length * SEGUNDOS_POR_RESENA}s`;

  /** Reseñas que no entran en 3 renglones (se miden en pantalla: depende del ancho de la tarjeta) */
  protected readonly largas = signal<ReadonlySet<number>>(new Set());
  /** Reseñas abiertas con "Leer más". Mientras haya alguna, la cinta se frena. */
  protected readonly abiertas = signal<ReadonlySet<number>>(new Set());

  /** Host del componente: no se reemplaza nunca (la cinta de adentro sí puede recrearse al hidratar) */
  private readonly host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const medir = () => this.medir();
      medir();
      // La tipografía final (Archivo) es más ancha que la de respaldo: se vuelve a medir cuando carga...
      document.fonts?.ready.then(medir);
      document.fonts?.addEventListener('loadingdone', medir);
      // ...cuando la sección entra en pantalla...
      const alVer = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && medir());
      alVer.observe(this.host);
      // ...y si cambia el ancho (rotar el celu, achicar la ventana)
      const alCambiar = new ResizeObserver(medir);
      alCambiar.observe(this.host);

      destroyRef.onDestroy(() => {
        alVer.disconnect();
        alCambiar.disconnect();
        document.fonts?.removeEventListener('loadingdone', medir);
      });
    });
  }

  /** Marca qué textos se pasan de los 3 renglones (los abiertos se mantienen como largos) */
  private medir(): void {
    const largas = new Set<number>(this.abiertas());
    // se busca siempre de nuevo dentro del host: nunca se mide un elemento viejo
    this.host.querySelectorAll<HTMLElement>('.cortada p[data-i]').forEach((p) => {
      if (p.isConnected && p.scrollHeight > p.clientHeight + 1) largas.add(Number(p.dataset['i']));
    });
    const actual = this.largas();
    if (largas.size !== actual.size || [...largas].some((i) => !actual.has(i))) this.largas.set(largas);
  }

  protected alternar(i: number): void {
    this.abiertas.update((s) => {
      const copia = new Set(s);
      if (copia.has(i)) copia.delete(i);
      else copia.add(i);
      return copia;
    });
  }

  protected promedioTexto(): string {
    return this.calificacion.promedio.toFixed(1).replace('.', ',');
  }

  protected inicial(o: Opinion): string {
    return o.autor.trim().charAt(0).toUpperCase() || '?';
  }
}
