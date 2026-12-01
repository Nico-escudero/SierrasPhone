import { Component, ViewEncapsulation, effect, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth';
import { Icono } from '../icono';

@Component({
  selector: 'app-admin-panel',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icono],
  template: `
    <div class="a-app">
      <!-- Desktop: menú lateral -->
      <aside class="a-lateral">
        <a class="a-logo" routerLink="/admin/productos" aria-label="Panel SierrasPhone">
          <img src="/sierrasphone-logo-nav.svg" alt="SierrasPhone" width="132" height="34" />
        </a>
        <p class="a-lateral__sub">Panel del local</p>

        <nav class="a-menu" aria-label="Secciones del panel">
          <a routerLink="productos" routerLinkActive="activo"><app-icono nombre="productos" /> Productos</a>
          <a routerLink="modelos" routerLinkActive="activo"><app-icono nombre="modelos" /> Modelos</a>
        </nav>

        <div class="a-lateral__pie">
          <a class="a-menu__extra" href="/" target="_blank" rel="noopener"><app-icono nombre="tienda" /> Ver la tienda</a>
          <button class="a-menu__extra" type="button" (click)="salir()"><app-icono nombre="salir" /> Cerrar sesión</button>
          <p class="a-nota">Los cambios se ven al instante en la tienda.</p>
        </div>
      </aside>

      <!-- Mobile: barra superior -->
      <header class="a-arriba">
        <a routerLink="/admin/productos" aria-label="Panel SierrasPhone">
          <img src="/sierrasphone-logo-nav.svg" alt="SierrasPhone" width="116" height="30" />
        </a>
        <div>
          <a class="a-icono-btn" href="/" target="_blank" rel="noopener" aria-label="Ver la tienda"><app-icono nombre="tienda" /></a>
          <button class="a-icono-btn" type="button" aria-label="Cerrar sesión" (click)="salir()"><app-icono nombre="salir" /></button>
        </div>
      </header>

      <main class="a-main">
        <router-outlet />
      </main>

      <!-- Mobile: pestañas abajo -->
      <nav class="a-pestanas" aria-label="Secciones del panel">
        <a routerLink="productos" routerLinkActive="activo"><app-icono nombre="productos" [tam]="18" /> Productos</a>
        <a routerLink="modelos" routerLinkActive="activo"><app-icono nombre="modelos" [tam]="18" /> Modelos</a>
      </nav>
    </div>
  `,
  styleUrl: './panel.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Panel {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  constructor() {
    // Si la sesión se cierra (en otra pestaña o porque venció), afuera
    effect(() => {
      if (this.auth.session() === null) {
        this.auth.iniciar().then(() => {
          if (!this.auth.session()) this.router.navigateByUrl('/admin/login');
        });
      }
    });
  }

  protected async salir(): Promise<void> {
    await this.auth.salir();
    this.router.navigateByUrl('/admin/login');
  }
}
