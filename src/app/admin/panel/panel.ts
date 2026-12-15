import { Component, DestroyRef, ElementRef, ViewEncapsulation, afterNextRender, effect, inject, signal, viewChild } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AdminDatos } from '../admin-datos';
import { AuthService } from '../../core/auth';
import { Icono } from '../icono';
import { Dolar } from '../dolar';
import { PerfilService } from '../perfil';
import { Calculadora } from '../calculadora';

/** Módulos del panel (menú lateral y pestañas de mobile) */
const MODULOS = [
  { ruta: 'productos', texto: 'Inventario', icono: 'productos' },
  { ruta: 'modelos', texto: 'Plantillas', icono: 'modelos' },
  { ruta: 'ventas', texto: 'Ventas', icono: 'ventas' },
  { ruta: 'tecnico', texto: 'Técnico', icono: 'tecnico' },
  { ruta: 'clientes', texto: 'Clientes', icono: 'clientes' },
  { ruta: 'staff', texto: 'Staff', icono: 'staff' },
  { ruta: 'analiticas', texto: 'Analíticas', icono: 'grafico' },
];

@Component({
  selector: 'app-admin-panel',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icono, Dolar, Calculadora],
  template: `
    <div class="a-app">
      <!-- Desktop: menú lateral -->
      <aside class="a-lateral">
        <a class="a-logo mb-4" routerLink="/admin/productos" aria-label="Panel SierrasPhone">
          <img src="/sierrasphone-logo-nav.svg" alt="SierrasPhone" width="132" height="34" />
        </a>

        <app-dolar />

        <nav class="a-menu" aria-label="Secciones del panel">
          @for (m of modulos; track m.ruta) {
            <a [routerLink]="m.ruta" routerLinkActive="activo"><app-icono [nombre]="m.icono" /> {{ m.texto }}
              @if (m.ruta === 'productos' && datos.ocultos()) {
                <span class="a-menu__contador" [title]="ocultosTexto()"><span aria-hidden="true">{{ datos.ocultos() }}</span><span class="a-oculto">({{ ocultosTexto() }})</span></span>
              }
            </a>
          }
        </nav>

        <div class="a-lateral__pie">
          <button #btnCalc class="a-menu__extra" type="button" [class.activo]="calcAbierta()" (click)="alternarCalc()"
            [attr.aria-expanded]="calcAbierta()" aria-controls="a-calc"><app-icono nombre="calculadora" /> Calculadora</button>
          <a class="a-menu__extra" href="/" target="_blank" rel="noopener"><app-icono nombre="tienda" /> Ver la tienda</a>
          <div class="a-usuario">
            <div class="a-usuario__quien">
              @if (perfil.foto(); as src) {
                <img class="a-usuario__foto" [src]="src" alt="" width="40" height="40" />
              } @else {
                <span class="a-usuario__foto" aria-hidden="true">{{ perfil.iniciales() }}</span>
              }
              <div class="a-usuario__texto">
                <strong>{{ perfil.nombre() }}</strong>
                @if (perfil.detalle()) { <span>{{ perfil.detalle() }}</span> }
              </div>
            </div>
            <button class="a-usuario__salir" type="button" (click)="salir()"><app-icono nombre="salir" [tam]="14" /> Cerrar sesión</button>
          </div>
        </div>
      </aside>

      <!-- Mobile: barra superior -->
      <header class="a-arriba">
        <a routerLink="/admin/productos" aria-label="Panel SierrasPhone">
          <img src="/sierrasphone-logo-nav.svg" alt="SierrasPhone" width="116" height="30" />
        </a>
        <app-dolar [compacto]="true" />
        <div>
          @if (perfil.foto(); as src) {
            <img class="a-usuario__foto a-usuario__foto--chica" [src]="src" [alt]="perfil.nombre()" [title]="perfil.nombre()" width="34" height="34" />
          } @else {
            <span class="a-usuario__foto a-usuario__foto--chica" [title]="perfil.nombre()" role="img" [attr.aria-label]="perfil.nombre()">{{ perfil.iniciales() }}</span>
          }
          <a class="a-icono-btn" href="/" target="_blank" rel="noopener" aria-label="Ver la tienda"><app-icono nombre="tienda" /></a>
          <button class="a-icono-btn" type="button" aria-label="Cerrar sesión" (click)="salir()"><app-icono nombre="salir" /></button>
        </div>
      </header>

      <main class="a-main">
        <router-outlet />
      </main>

      <!-- Desktop: calculadora flotante (se abre desde el menú lateral) -->
      <app-calculadora [abierta]="calcAbierta()" (cerrar)="cerrarCalc()" />

      <!-- WhatsApp: aparece al pasar el mouse por el borde derecho (en pantallas táctiles queda visible, chico) -->
      <div class="a-wa" [class.a-wa--abierto]="waAbierto()">
        <a #waBtn class="a-wa__btn" [href]="whatsapp" target="_blank" rel="noopener" aria-label="Escribir por WhatsApp al 249 400-1424">
          <app-icono nombre="whatsapp" [tam]="28" /><span>WhatsApp</span>
        </a>
      </div>

      <!-- Mobile: pestañas abajo -->
      <nav class="a-pestanas" aria-label="Secciones del panel">
        @for (m of modulos; track m.ruta) {
          <a [routerLink]="m.ruta" routerLinkActive="activo"><app-icono [nombre]="m.icono" [tam]="18" /> {{ m.texto }}</a>
        }
      </nav>
    </div>
  `,
  styleUrls: ['./panel.scss', './panel-calculadora.scss', './panel-listas.scss'],
  encapsulation: ViewEncapsulation.None,
})
export class Panel {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly perfil = inject(PerfilService);
  protected readonly datos = inject(AdminDatos);
  protected readonly modulos = MODULOS;
  protected readonly calcAbierta = signal(false);
  private readonly btnCalc = viewChild<ElementRef<HTMLButtonElement>>('btnCalc');
  protected readonly whatsapp = 'https://wa.me/5492494001424?text=Hola%20Nico%2C%20%C2%BFc%C3%B3mo%20est%C3%A1s%3F%20Tenemos%20un%20problema%20con%20la%20p%C3%A1gina.';

  // ---------- Globo de WhatsApp: se abre al llegar al borde derecho ----------
  private readonly documento = inject(DOCUMENT);
  private readonly waBtn = viewChild<ElementRef<HTMLElement>>('waBtn');
  protected readonly waAbierto = signal(false);
  private timerWa: ReturnType<typeof setTimeout> | null = null;

  /**
   * Con mouse: se abre al llegar al borde derecho (cualquier altura) y se queda abierto mientras el puntero
   * esté en la "zona segura" (del globo hasta la esquina, con margen). Al salir espera un poco antes de
   * esconderse, así se puede ir en diagonal desde el borde hasta el globo sin que se escape.
   * (Mismo criterio que las acciones rápidas de Ventas.)
   */
  private seguirMouseWa = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    const ancho = this.documento.documentElement.clientWidth;
    const enBorde = e.clientX >= ancho - 28;
    let enZona = false;
    const btn = this.waBtn()?.nativeElement;
    if (this.waAbierto() && btn) {
      const z = btn.getBoundingClientRect();
      const margen = 48;
      enZona = e.clientX >= z.left - margen && e.clientY >= z.top - margen;
    }
    if (enBorde || enZona) {
      if (this.timerWa) clearTimeout(this.timerWa);
      this.timerWa = null;
      this.waAbierto.set(true);
    } else if (this.waAbierto() && !this.timerWa) {
      this.timerWa = setTimeout(() => {
        this.timerWa = null;
        this.waAbierto.set(false);
      }, 350);
    }
  };

  constructor() {
    afterNextRender(() => this.documento.addEventListener('pointermove', this.seguirMouseWa, { passive: true }));
    inject(DestroyRef).onDestroy(() => {
      this.documento.removeEventListener('pointermove', this.seguirMouseWa);
      if (this.timerWa) clearTimeout(this.timerWa);
    });
    this.perfil.recargar();
    // contador de productos ocultos del menú: se actualiza al entrar y en cada cambio de pantalla (las ventas mueven el stock)
    this.datos.contarOcultos();
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.datos.contarOcultos());
    // Si la sesión se cierra (en otra pestaña o porque venció), afuera
    effect(() => {
      if (this.auth.session() === null) {
        this.auth.iniciar().then(() => {
          if (!this.auth.session()) this.router.navigateByUrl('/admin/login');
        });
      }
    });
  }

  protected ocultosTexto(): string {
    const n = this.datos.ocultos();
    return n === 1 ? '1 producto con stock no se ve en la tienda' : `${n} productos con stock no se ven en la tienda`;
  }

  protected alternarCalc(): void {
    this.calcAbierta.update((v) => !v);
  }

  /** Al cerrar, el foco vuelve al botón del menú */
  protected cerrarCalc(): void {
    this.calcAbierta.set(false);
    this.btnCalc()?.nativeElement.focus();
  }

  protected async salir(): Promise<void> {
    await this.auth.salir();
    this.router.navigateByUrl('/admin/login');
  }
}
