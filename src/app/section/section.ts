import { Component, DestroyRef, ElementRef, afterNextRender, inject } from '@angular/core';
import { SECCIONES, SeccionActiva } from '../seccion-activa';

@Component({
  selector: 'app-section',
  standalone: false,
  templateUrl: './section.html',
  styleUrl: './section.scss',
})
export class Section {
  constructor() {
    const seccion = inject(SeccionActiva);
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    const destroyRef = inject(DestroyRef);

    // Resalta en el nav la sección que cruza la mitad de la pantalla
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') return;
      const ids = new Set<string>(SECCIONES.map((s) => s.id));
      const enLaMitad = new Set<string>();
      const observer = new IntersectionObserver(
        (entradas) => {
          for (const e of entradas) {
            if (e.isIntersecting) enLaMitad.add(e.target.id);
            else enLaMitad.delete(e.target.id);
          }
          // Recién tocado en el nav: se respeta esa elección hasta que termine el scroll
          if (seccion.estaFijada) return;
          // Varias a la vez (Plan Canje y Servicio técnico en la misma fila): gana la primera del menú
          const primera = SECCIONES.find((s) => enLaMitad.has(s.id));
          if (primera) seccion.id.set(primera.id);
        },
        { rootMargin: '-45% 0px -50% 0px' },
      );
      host.querySelectorAll<HTMLElement>('section[id]').forEach((el) => ids.has(el.id) && observer.observe(el));

      destroyRef.onDestroy(() => {
        observer.disconnect();
        seccion.id.set('');
      });
    });
  }
}
