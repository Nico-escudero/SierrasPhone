import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth';
import { Icono } from '../icono';

@Component({
  selector: 'app-admin-login',
  imports: [FormsModule, Icono],
  template: `
    <main class="a-login">
      <form class="a-tarjeta" (ngSubmit)="ingresar()" novalidate>
        <img src="/sierrasphone-logo-nav.svg" alt="SierrasPhone" />
        <h1>Panel</h1>

        <label class="a-campo">
          Email
          <input class="a-input" type="email" name="email" autocomplete="username" required
            [(ngModel)]="email" [disabled]="cargando()" />
        </label>

        <div class="a-campo">
          <label for="login-password">Contraseña</label>
          <div class="a-clave">
            <input id="login-password" class="a-input" [type]="verClave() ? 'text' : 'password'" name="password"
              autocomplete="current-password" autocapitalize="off" spellcheck="false" required
              [(ngModel)]="password" [disabled]="cargando()" />
            <button class="a-clave__ver" type="button" (click)="verClave.set(!verClave())"
              [attr.aria-pressed]="verClave()" aria-controls="login-password"
              [attr.aria-label]="verClave() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
              [attr.title]="verClave() ? 'Ocultar contraseña' : 'Mostrar contraseña'">
              <app-icono [nombre]="verClave() ? 'ojo-tachado' : 'ojo'" [tam]="18" />
            </button>
          </div>
        </div>

        @if (error()) {
          <p class="a-error" role="alert">{{ error() }}</p>
        }

        <button class="a-btn" type="submit" [disabled]="cargando()">
          {{ cargando() ? 'Ingresando…' : 'Ingresar' }}
        </button>
      </form>
    </main>
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected email = '';
  protected password = '';
  protected readonly verClave = signal(false);
  protected readonly cargando = signal(false);
  protected readonly error = signal('');

  constructor() {
    // Si ya hay una sesión de admin, directo al panel
    this.auth.esAdmin().then((ok) => ok && this.router.navigateByUrl('/admin'));
  }

  protected async ingresar(): Promise<void> {
    if (!this.email.trim() || !this.password) {
      this.error.set('Completá el email y la contraseña.');
      return;
    }
    this.cargando.set(true);
    this.error.set('');
    const r = await this.auth.ingresar(this.email, this.password);
    this.cargando.set(false);
    if (r.ok) {
      this.router.navigateByUrl('/admin');
    } else {
      this.error.set(r.mensaje);
    }
  }
}
