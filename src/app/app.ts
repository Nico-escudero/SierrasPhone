import { Component, DestroyRef, PLATFORM_ID, afterNextRender, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { SECCIONES, SeccionActiva } from './seccion-activa';
import { WHATSAPP_WEB_URL } from './horario';

/** Debajo de esta altura el nav siempre se ve (arriba de la página / hero) */
const ZONA_SIEMPRE_VISIBLE = 120;
/** Píxeles de scroll en un sentido antes de esconder/mostrar (evita parpadeos con el dedo) */
const UMBRAL = 8;

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  standalone: false,
  styleUrl: './app.scss',
})
export class App {
  protected readonly title = signal('sierrasphone');

  protected readonly secciones = SECCIONES;
  private readonly seccionActiva = inject(SeccionActiva);
  protected readonly seccion = this.seccionActiva.id;
  protected readonly whatsapp = WHATSAPP_WEB_URL;

  /** En /admin no se muestran el loader, la barra de navegación ni el footer de la tienda */
  protected readonly enAdmin = toSignal(
    inject(Router).events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.startsWith('/admin')),
    ),
    {
      initialValue: isPlatformBrowser(inject(PLATFORM_ID)) && location.pathname.startsWith('/admin'),
    },
  );

  /** Link del nav tocado: se resalta ese (aunque otra sección comparta la fila en desktop) */
  protected elegirSeccion(id: string): void {
    this.seccionActiva.fijar(id);
  }

  constructor() {
    const destroyRef = inject(DestroyRef);

    // Ancho de la barra de scroll, para que al abrir un pop up (styles.scss) el fondo no salte.
    // Se mide solo sin pop up abierto (lo abierto la oculta). El body cambia de tamaño cuando aparece o
    // desaparece la barra (fin del loader, página que crece, otra ruta) y al cambiar el ancho de la ventana.
    afterNextRender(() => {
      const html = document.documentElement;
      const medir = () => {
        if (html.querySelector('dialog[open]')) return;
        html.style.setProperty('--ancho-barra-scroll', `${Math.max(0, window.innerWidth - html.clientWidth)}px`);
      };
      medir();
      const observador = new ResizeObserver(medir);
      observador.observe(document.body);
      destroyRef.onDestroy(() => observador.disconnect());
    });

    // Nav que se esconde al bajar y vuelve al subir. Marca <html class="nav-oculta">:
    // el nav (app.scss) y la barra de filtros del catálogo (catalogo-mobile.scss) reaccionan a esa clase.
    // El efecto visual solo aplica en mobile/tablet (por CSS); en desktop la clase no cambia nada.
    afterNextRender(() => {
      const html = document.documentElement;
      let ultimoY = window.scrollY;
      let acumulado = 0;
      let pendiente = false;

      const actualizar = () => {
        pendiente = false;
        const y = window.scrollY;
        const delta = y - ultimoY;
        ultimoY = y;

        // Scroll hecho por el catálogo al cambiar de filtro: el nav se queda como está
        if ('navQuieto' in html.dataset) {
          acumulado = 0;
          return;
        }

        if (y < ZONA_SIEMPRE_VISIBLE || document.body.classList.contains('offcanvas-open')) {
          acumulado = 0;
          html.classList.remove('nav-oculta');
          return;
        }
        // acumula en el mismo sentido; si cambia de sentido, arranca de nuevo
        acumulado = Math.sign(delta) === Math.sign(acumulado) ? acumulado + delta : delta;
        if (acumulado > UMBRAL) html.classList.add('nav-oculta');
        else if (acumulado < -UMBRAL) html.classList.remove('nav-oculta');
      };

      const alScrollear = () => {
        if (!pendiente) {
          pendiente = true;
          requestAnimationFrame(actualizar);
        }
      };

      window.addEventListener('scroll', alScrollear, { passive: true });
      destroyRef.onDestroy(() => {
        window.removeEventListener('scroll', alScrollear);
        html.classList.remove('nav-oculta');
      });
    });
  }
}
