import { Component, DestroyRef, afterNextRender, inject, signal } from '@angular/core';
import { INSTAGRAM_URL, MAPS_URL, WHATSAPP_WEB_URL, calcularEstado } from '../horario';

@Component({
  selector: 'app-footer',
  standalone: false,
  templateUrl: './footer.html',
  styleUrl: './footer.scss',
})
export class Footer {
  protected readonly whatsapp = WHATSAPP_WEB_URL;
  protected readonly instagram = INSTAGRAM_URL;
  protected readonly maps = MAPS_URL;
  protected readonly anio = new Date().getFullYear();

  // Cada una abre el catálogo filtrado (?cat=…). "Usados" filtra por condición.
  protected readonly tienda = ['iPhone', 'Usados', 'Mac', 'iPad', 'Audio', 'Accesorios'];

  protected readonly estado = signal(calcularEstado());

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      this.estado.set(calcularEstado());
      const id = setInterval(() => this.estado.set(calcularEstado()), 60_000);
      destroyRef.onDestroy(() => clearInterval(id));
    });
  }

  protected volverArriba(evento: Event): void {
    evento.preventDefault();
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducido ? 'auto' : 'smooth' });
  }
}
