import { Component, DestroyRef, afterNextRender, inject, signal } from '@angular/core';
import { MAPS_URL, calcularEstado } from '../horario';

@Component({
  selector: 'app-ubicacion',
  standalone: false,
  templateUrl: './ubicacion.html',
  styleUrl: './ubicacion.scss',
})
export class Ubicacion {
  protected readonly mapsUrl = MAPS_URL;

  // Se calcula también en el servidor; en el navegador se recalcula al cargar y cada minuto
  protected readonly estado = signal(calcularEstado());

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      this.estado.set(calcularEstado());
      const id = setInterval(() => this.estado.set(calcularEstado()), 60_000);
      destroyRef.onDestroy(() => clearInterval(id));
    });
  }
}
