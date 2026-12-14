import { Component } from '@angular/core';
import { Icono } from '../icono';

/** Analíticas: módulo todavía en construcción (pantalla provisoria) */
@Component({
  selector: 'app-admin-analiticas',
  imports: [Icono],
  template: `
    <div class="a-encabezado">
      <div>
        <h1>Analíticas</h1>
        <p>Métricas de ventas, inventario y visitas de la tienda.</p>
      </div>
    </div>

    <div class="a-proceso-escena">
    <section class="a-proceso" aria-labelledby="a-proceso-titulo">
      <span class="a-proceso__icono"><app-icono nombre="grafico" [tam]="30" /></span>
      <span class="a-proceso__etiqueta"><app-icono nombre="reloj" [tam]="12" /> En proceso de creación</span>
      <h2 id="a-proceso-titulo">Estamos armando este módulo</h2>
      <p>Muy pronto vas a poder ver acá reportes y gráficos para seguir cómo va el negocio.</p>

      <ul class="a-proceso__lista">
        @for (item of proximamente; track item) {
          <li><app-icono nombre="check" [tam]="14" /> {{ item }}</li>
        }
      </ul>

      <div class="a-proceso__barra" role="progressbar" aria-label="Avance del módulo" aria-valuemin="0" aria-valuemax="100" aria-valuenow="35">
        <span style="width:35%"></span>
      </div>
    </section>

    <!-- Al costado: Frankacho con el mate, mientras se termina el módulo -->
    <figure class="a-proceso-mate">
      <figcaption class="a-proceso-mate__globo">Mientras lo terminamos, <strong>tomate un mate.</strong></figcaption>
      <img src="/admin-frankacho.png" alt="Frankacho tomando mate mientras mira el celular" width="765" height="839" decoding="async" fetchpriority="high" />
    </figure>
    </div>
  `,
})
export class Analiticas {
  protected readonly proximamente = [
    'Ventas e ingresos por período',
    'Productos más vendidos',
    'Rotación y stock del inventario',
    'Rendimiento por vendedor',
  ];
}
