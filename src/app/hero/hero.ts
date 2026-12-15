import { Component, DestroyRef, afterNextRender, inject, signal } from '@angular/core';
import { WHATSAPP_WEB_URL } from '../horario';

interface Celular {
  src: string;
  color: string;
  alt: string;
}

@Component({
  selector: 'app-hero',
  standalone: false,
  templateUrl: './hero.html',
  styleUrl: './hero.scss',
})
export class Hero {
  protected readonly modelo = 'iPhone 18 Pro';

  // +54 9 2262 32-2272
  protected readonly whatsapp = WHATSAPP_WEB_URL;

  protected readonly celulares: Celular[] = [
    { src: '/iphone-18-pro-black.webp', color: 'Negro', alt: 'iPhone 18 Pro en negro, vista trasera de las cámaras' },
    { src: '/iphone-18-pro-silver.webp', color: 'Plata', alt: 'iPhone 18 Pro en plata, vista trasera de las cámaras' },
    { src: '/iphone-18-pro-burgu.webp', color: 'Borgoña', alt: 'iPhone 18 Pro en borgoña, vista trasera de las cámaras' },
    { src: '/iphone-18-pro-glaci.webp', color: 'Azul glacial', alt: 'iPhone 18 Pro en azul glacial, vista trasera de las cámaras' },
  ];

  // Índice de la foto visible
  protected readonly actual = signal(0);

  // Tiempo que queda visible cada foto
  private readonly intervaloMs = 4200;
  private timer?: ReturnType<typeof setInterval>;

  // Lo que dura la entrada del hero después del loader (la última pieza termina ~1,3 s; margen incluido)
  private readonly entradaMs = 1600;

  // El ciclo arranca recién cuando termina la entrada (o enseguida si no hubo loader)
  private cicloActivo = false;

  // Pausa el ciclo con la pestaña oculta, para no gastar recursos
  private readonly onVisibilidad = () => {
    if (!this.cicloActivo) return;
    if (document.hidden) this.detener();
    else this.iniciar();
  };

  constructor() {
    const destroyRef = inject(DestroyRef);

    // Solo en el navegador: con SSR un setInterval en el servidor nunca deja terminar el render
    afterNextRender(() => {
      const html = document.documentElement;
      let esperaEntrada: ReturnType<typeof setTimeout> | undefined;
      let observador: MutationObserver | undefined;

      const activarCiclo = () => {
        this.cicloActivo = true;
        if (!document.hidden) this.iniciar();
      };

      if (html.classList.contains('hero-espera')) {
        // Hay loader: el loader saca .hero-espera al pasar a "saliendo" (arranca la entrada).
        // El primer cambio de foto se cuenta desde que la entrada termina.
        observador = new MutationObserver(() => {
          if (html.classList.contains('hero-espera')) return;
          observador?.disconnect();
          esperaEntrada = setTimeout(activarCiclo, this.entradaMs);
        });
        observador.observe(html, { attributes: true, attributeFilter: ['class'] });
      } else {
        activarCiclo();
      }

      document.addEventListener('visibilitychange', this.onVisibilidad);
      destroyRef.onDestroy(() => {
        this.detener();
        clearTimeout(esperaEntrada);
        observador?.disconnect();
        document.removeEventListener('visibilitychange', this.onVisibilidad);
      });
    });
  }

  // Click en un puntito: salta a esa foto y reinicia el conteo desde ahí
  protected irA(i: number): void {
    this.actual.set(i);
    this.cicloActivo = true;
    if (!document.hidden) this.iniciar();
  }

  private iniciar(): void {
    this.detener();
    this.timer = setInterval(() => {
      this.actual.update((i) => (i + 1) % this.celulares.length);
    }, this.intervaloMs);
  }

  private detener(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}
