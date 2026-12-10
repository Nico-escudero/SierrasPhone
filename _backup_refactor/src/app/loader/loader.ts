import { Component, DestroyRef, afterNextRender, inject, signal } from '@angular/core';

// Clave en sessionStorage: el loader se muestra solo en la primera visita de la sesión.
// El script inline de index.html la lee antes de pintar y pone en <html>:
//   .con-loader  → el loader se ve y el scroll queda bloqueado
//   .hero-espera → el hero espera escondido hasta que sube el telón
const CLAVE_VISTO = 'sp-loader-visto';

// Mínimo para que la animación se vea completa; máximo para no hacer esperar con conexión lenta
const MINIMO_MS = 1900;
const MAXIMO_MS = 4000;

const SALIDA_MS = 520;
const SALIDA_REDUCIDA_MS = 300;

@Component({
  selector: 'app-loader',
  standalone: false,
  templateUrl: './loader.html',
  styleUrl: './loader.scss',
})
export class Loader {
  protected readonly visible = signal(true);
  protected readonly saliendo = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const html = document.documentElement;

      // Ya se vio en esta sesión: no hay loader
      if (!html.classList.contains('con-loader')) {
        this.visible.set(false);
        return;
      }

      const timers: ReturnType<typeof setTimeout>[] = [];
      let salio = false;

      const salir = () => {
        if (salio) return;
        salio = true;
        window.removeEventListener('load', alCargar);

        // Arranca el telón y, al mismo tiempo, la entrada del hero
        this.saliendo.set(true);
        html.classList.remove('hero-espera');
        try {
          sessionStorage.setItem(CLAVE_VISTO, '1');
        } catch {
          // sessionStorage bloqueado (modo privado, etc.): se vuelve a mostrar la próxima vez
        }

        const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
        timers.push(
          setTimeout(() => {
            this.visible.set(false); // se quita del DOM
            html.classList.remove('con-loader'); // libera el scroll
          }, reducido ? SALIDA_REDUCIDA_MS : SALIDA_MS),
        );
      };

      // performance.now() cuenta desde que empezó a cargar la página
      const alCargar = () => {
        timers.push(setTimeout(salir, Math.max(0, MINIMO_MS - performance.now())));
      };

      if (document.readyState === 'complete') {
        alCargar();
      } else {
        window.addEventListener('load', alCargar, { once: true });
      }
      timers.push(setTimeout(salir, Math.max(0, MAXIMO_MS - performance.now())));

      destroyRef.onDestroy(() => {
        timers.forEach(clearTimeout);
        window.removeEventListener('load', alCargar);
      });
    });
  }
}
