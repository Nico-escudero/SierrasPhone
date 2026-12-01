import { Injectable, signal } from '@angular/core';

/** Secciones de la home, en orden (los ids son los de section.html) */
export const SECCIONES = [
  { id: 'inicio', texto: 'Inicio' },
  { id: 'catalogo', texto: 'Catálogo' },
  { id: 'canje', texto: 'Plan Canje' },
  { id: 'servicios', texto: 'Servicio técnico' },
  { id: 'ubicacion', texto: 'Ubicación' },
  { id: 'opiniones', texto: 'Opiniones' },
] as const;

/** Sin scroll durante este tiempo = terminó el desplazamiento suave hacia la sección elegida */
const FIN_DE_SCROLL_MS = 180;
/** Tope por si el navegador no llega a scrollear (la sección ya estaba en pantalla) */
const TOPE_MS = 1500;

/**
 * Sección de la home que se está viendo (para resaltar su link en el nav).
 * La actualiza Section con un IntersectionObserver; vacío fuera de la home.
 *
 * Plan Canje y Servicio técnico comparten fila en desktop: las dos cruzan la mitad de la pantalla
 * a la vez. Por eso:
 *  - al tocar un link, queda fijo ese hasta que termina el scroll (fijar);
 *  - al scrollear a mano, si hay varias, gana la primera en el orden del menú (Section).
 */
@Injectable({ providedIn: 'root' })
export class SeccionActiva {
  readonly id = signal<string>('');

  private fijada = false;
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private tope: ReturnType<typeof setTimeout> | null = null;

  get estaFijada(): boolean {
    return this.fijada;
  }

  /** Link tocado en el nav: se resalta ese y el detector automático no lo pisa mientras se desplaza */
  fijar(id: string): void {
    this.id.set(id);
    this.fijada = true;

    const liberar = () => {
      this.fijada = false;
      window.removeEventListener('scroll', alScrollear);
      if (this.temporizador) clearTimeout(this.temporizador);
      if (this.tope) clearTimeout(this.tope);
    };
    const alScrollear = () => {
      if (this.temporizador) clearTimeout(this.temporizador);
      this.temporizador = setTimeout(liberar, FIN_DE_SCROLL_MS);
    };

    if (this.tope) clearTimeout(this.tope);
    window.addEventListener('scroll', alScrollear, { passive: true });
    this.tope = setTimeout(liberar, TOPE_MS);
  }
}
