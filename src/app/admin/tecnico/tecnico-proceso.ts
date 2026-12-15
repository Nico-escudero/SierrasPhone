import { Component } from '@angular/core';
import { Icono } from '../icono';

/**
 * Servicio técnico: módulo todavía en construcción (pantalla provisoria, como Analíticas).
 * La lista real ya está hecha en tecnico-lista.ts; la ruta vuelve a ella cuando se habilite el módulo.
 */
@Component({
  selector: 'app-admin-tecnico-proceso',
  imports: [Icono],
  template: `
    <div class="a-encabezado">
      <div>
        <h1>Servicio técnico</h1>
        <p>Equipos del inventario que están en el técnico.</p>
      </div>
    </div>

    <div class="a-proceso-escena">
      <section class="a-proceso" aria-labelledby="a-proceso-titulo">
        <span class="a-proceso__icono"><app-icono nombre="tecnico" [tam]="30" /></span>
        <span class="a-proceso__etiqueta"><app-icono nombre="reloj" [tam]="12" /> En proceso de creación</span>
        <h2 id="a-proceso-titulo">Estamos armando este módulo</h2>
        <p>Muy pronto vas a poder seguir desde acá los equipos que mandás al técnico.</p>

        <ul class="a-proceso__lista">
          @for (item of proximamente; track item) {
            <li><app-icono nombre="check" [tam]="14" /> {{ item }}</li>
          }
        </ul>

        <div class="a-proceso__barra" role="progressbar" aria-label="Avance del módulo" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">
          <span style="width:50%"></span>
        </div>
      </section>

      <!-- Abajo a la derecha: el técnico con la atornilladora -->
      <figure class="a-proceso-mate a-proceso-tecnico">
        <figcaption class="a-proceso-mate__globo">Lo estamos atornillando, <strong>ya casi está.</strong></figcaption>
        <img src="/admin-tecnico.webp" alt="El técnico con una atornilladora en la mano" width="640" height="640" decoding="async" fetchpriority="high" />
      </figure>
    </div>
  `,
  styles: `
    /* Desktop: abajo a la derecha, pegado al borde (la foto viene cortada de ese lado) */
    @media (min-width: 900px) {
      .a-proceso-tecnico { right: 0; }
    }
  `,
})
export class TecnicoProceso {
  protected readonly proximamente = [
    'Equipos en el técnico y desde cuándo',
    'Qué hay que hacerle a cada uno (notas internas)',
    'Marcar cuando vuelve del técnico',
    'Aviso de los que llevan muchos días',
  ];
}
