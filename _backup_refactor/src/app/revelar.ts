import {
  DestroyRef,
  Directive,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  booleanAttribute,
  inject,
  input,
  numberAttribute,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * Hace aparecer el elemento (sube 24 px con fundido) cuando entra en pantalla al scrollear.
 *
 *   <div appRevelar>                 aparece al llegar
 *   <div appRevelar="120">           con 120 ms de retraso (para escalonar)
 *   <li appRevelar revelarSiempre>   contenido que se crea en el navegador (tarjetas del catálogo):
 *                                    anima también si ya está a la vista
 *
 * Lo que ya se ve al cargar la página no se esconde (no parpadea el contenido prerenderizado).
 * Sin JavaScript o sin IntersectionObserver, todo se ve normal. Estilos en styles.scss (.revelar).
 */
@Directive({ selector: '[appRevelar]' })
export class Revelar {
  readonly retraso = input(0, { alias: 'appRevelar', transform: (v: unknown) => numberAttribute(v, 0) });
  readonly siempre = input(false, { alias: 'revelarSiempre', transform: booleanAttribute });

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID)) || typeof IntersectionObserver === 'undefined') return;

    const el = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const destroyRef = inject(DestroyRef);
    let observer: IntersectionObserver | null = null;

    afterNextRender(() => {
      if (!this.siempre()) {
        // Ya está a la vista (o arriba) al cargar: se deja como está
        if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
      }
      el.style.setProperty('--revelar-retraso', `${this.retraso()}ms`);
      el.classList.add('revelar');

      observer = new IntersectionObserver(
        (entradas) => {
          if (entradas.some((e) => e.isIntersecting)) {
            // un frame después, para que el estado inicial alcance a pintarse
            requestAnimationFrame(() => el.classList.add('revelado'));
            observer?.disconnect();
          }
        },
        { rootMargin: '0px 0px -8% 0px' },
      );
      observer.observe(el);
    });

    destroyRef.onDestroy(() => observer?.disconnect());
  }
}
