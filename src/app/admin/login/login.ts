import { Component, DestroyRef, ElementRef, PLATFORM_ID, computed, inject, signal, viewChild, afterNextRender } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth';
import { Icono } from '../icono';

/** Clave de localStorage donde se guarda el email si el usuario marca "Recordar mi email" */
const CLAVE_EMAIL = 'sp-admin-email';

@Component({
  selector: 'app-admin-login',
  imports: [FormsModule, Icono],
  styleUrl: './login.scss',
  template: `
    <main class="lg">
      <!-- Panel de marca (en mobile queda como cabecera compacta) -->
      <section class="lg-marca">
        <!-- Globito de pensamiento sobre la cabeza de la gata de la foto (se ubica en login.scss) -->
        <div class="lg-gata" aria-hidden="true">
          <p class="lg-gata__globo">Yo soy la jefa</p>
        </div>

        <img class="lg-marca__logo" src="/sierrasphone-logo-nav.svg" alt="SierrasPhone" />

        <div class="lg-marca__centro" aria-hidden="true">
          <p class="lg-marca__eyebrow">Panel de gestión</p>
          <p class="lg-marca__titulo">Todo el local,<br /><em>en un solo lugar.</em></p>
          <ul class="lg-marca__lista">
            @for (m of modulos; track m.nombre) {
              <li><app-icono [nombre]="m.icono" [tam]="16" /> {{ m.nombre }}</li>
            }
          </ul>
        </div>

        <p class="lg-marca__hora" aria-hidden="true">
          <span class="lg-marca__punto"></span>
          {{ fecha() }} · {{ hora() }}
        </p>
      </section>

      <!-- Formulario -->
      <section class="lg-lado">
        <form class="lg-form" [class.lg-form--sacudir]="sacudir()" (animationend)="sacudir.set(false)"
          (ngSubmit)="ingresar()" novalidate>
          <header class="lg-form__cabecera">
            <h1>{{ saludo() }}</h1>
            <p>Ingresá con tu cuenta para entrar al panel.</p>
          </header>

          <div class="lg-campo">
            <label for="login-email">Email</label>
            <div class="lg-input">
              <app-icono class="lg-input__icono" nombre="sobre" [tam]="16" />
              <input #inputEmail id="login-email" class="a-input" type="email" name="email" autocomplete="username"
                inputmode="email" autocapitalize="off" spellcheck="false" required placeholder="nombre@sierrasphone.com"
                [(ngModel)]="email" [disabled]="cargando()" (input)="error.set('')" />
            </div>
          </div>

          <div class="lg-campo">
            <label for="login-password">Contraseña</label>
            <div class="lg-input a-clave">
              <app-icono class="lg-input__icono" nombre="candado" [tam]="16" />
              <input #inputClave id="login-password" class="a-input" [type]="verClave() ? 'text' : 'password'" name="password"
                autocomplete="current-password" autocapitalize="off" spellcheck="false" required placeholder="••••••••"
                [(ngModel)]="password" [disabled]="cargando()" (input)="error.set('')"
                (keydown)="revisarMayus($event)" (keyup)="revisarMayus($event)" (blur)="mayus.set(false)" />
              <button class="a-clave__ver" type="button" (click)="verClave.set(!verClave())"
                [attr.aria-pressed]="verClave()" aria-controls="login-password"
                [attr.aria-label]="verClave() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                [attr.title]="verClave() ? 'Ocultar contraseña' : 'Mostrar contraseña'">
                <app-icono [nombre]="verClave() ? 'ojo-tachado' : 'ojo'" [tam]="18" />
              </button>
            </div>
            @if (mayus()) {
              <p class="lg-aviso" role="status">Bloq Mayús está activado</p>
            }
          </div>

          <label class="lg-recordar">
            <input type="checkbox" name="recordar" [(ngModel)]="recordar" [disabled]="cargando()" />
            <span>Recordar mi email</span>
          </label>

          @if (error()) {
            <p class="a-error lg-error" role="alert">{{ error() }}</p>
          } @else if (aviso()) {
            <!-- La sesión se cerró sola (inactividad o duración máxima): core/auth.ts -->
            <p class="a-error lg-error" role="status">{{ aviso() }}</p>
          }

          <button class="a-btn lg-btn" type="submit" [disabled]="cargando()" [attr.aria-busy]="cargando()">
            @if (cargando()) {
              <span class="lg-spinner" aria-hidden="true"></span> Ingresando…
            } @else {
              Ingresar <span class="lg-btn__flecha" aria-hidden="true">→</span>
            }
          </button>

          <p class="lg-pie">Acceso solo para el equipo de SierrasPhone.</p>
        </form>
      </section>
    </main>
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly enNavegador = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly inputEmail = viewChild<ElementRef<HTMLInputElement>>('inputEmail');
  private readonly inputClave = viewChild<ElementRef<HTMLInputElement>>('inputClave');

  protected readonly modulos = [
    { nombre: 'Ventas y caja', icono: 'ventas' },
    { nombre: 'Servicio técnico', icono: 'tecnico' },
    { nombre: 'Productos y stock', icono: 'productos' },
    { nombre: 'Analíticas', icono: 'grafico' },
  ];

  protected email = '';
  protected password = '';
  protected recordar = false;
  protected readonly verClave = signal(false);
  protected readonly cargando = signal(false);
  protected readonly error = signal('');
  /** Por qué se cerró la sesión sola, si fue así */
  protected readonly aviso = this.auth.motivoCierre;
  protected readonly mayus = signal(false);
  protected readonly sacudir = signal(false);

  private readonly ahora = signal(new Date());
  protected readonly hora = computed(() =>
    this.ahora().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
  );
  protected readonly fecha = computed(() => {
    const f = this.ahora().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
    return f.charAt(0).toUpperCase() + f.slice(1);
  });
  protected readonly saludo = computed(() => {
    const h = this.ahora().getHours();
    if (h >= 6 && h < 13) return 'Buen día';
    if (h >= 13 && h < 20) return 'Buenas tardes';
    return 'Buenas noches';
  });

  constructor() {
    // Si ya hay una sesión de admin, directo al panel
    this.auth.esAdmin().then((ok) => ok && this.router.navigateByUrl('/admin'));

    if (this.enNavegador) {
      const guardado = localStorage.getItem(CLAVE_EMAIL);
      if (guardado) {
        this.email = guardado;
        this.recordar = true;
      }
      // Reloj del panel de marca (cada 20 s alcanza: muestra solo hora y minutos)
      const id = setInterval(() => this.ahora.set(new Date()), 20_000);
      inject(DestroyRef).onDestroy(() => clearInterval(id));
    }

    // Foco en el primer campo que falta completar
    afterNextRender(() => {
      (this.email ? this.inputClave() : this.inputEmail())?.nativeElement.focus();
    });
  }

  protected revisarMayus(e: KeyboardEvent): void {
    if (typeof e.getModifierState === 'function') this.mayus.set(e.getModifierState('CapsLock'));
  }

  protected async ingresar(): Promise<void> {
    if (!this.email.trim() || !this.password) {
      this.fallar('Completá el email y la contraseña.');
      return;
    }
    this.cargando.set(true);
    this.error.set('');
    const r = await this.auth.ingresar(this.email, this.password);
    this.cargando.set(false);
    if (r.ok) {
      if (this.enNavegador) {
        if (this.recordar) localStorage.setItem(CLAVE_EMAIL, this.email.trim());
        else localStorage.removeItem(CLAVE_EMAIL);
      }
      this.router.navigateByUrl('/admin');
    } else {
      this.password = '';
      this.fallar(r.mensaje);
      // Tras un error, de vuelta a la contraseña para reintentar sin usar el mouse
      setTimeout(() => this.inputClave()?.nativeElement.focus());
    }
  }

  private fallar(mensaje: string): void {
    this.error.set(mensaje);
    this.sacudir.set(true);
  }
}
