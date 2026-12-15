import { Component, ElementRef, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { Cliente } from '../../core/tipos';
import { capitalizarPalabras } from '../../core/texto';
import { GestionDatos } from '../gestion-datos';

/** Alta / edición de cliente. Se usa en Clientes (diálogo) y dentro de Nueva venta. */
@Component({
  selector: 'app-cliente-form',
  template: `
    <form class="a-cliente-form" (submit)="$event.preventDefault(); guardar()" novalidate>
      <div class="a-fila">
        <label class="a-campo">
          DNI *
          <input #primero class="a-input" type="text" inputmode="numeric" autocomplete="off" placeholder="Ej: 12345678"
            maxlength="12" required [value]="dni()" (input)="dni.set($any($event.target).value)" />
        </label>
        <label class="a-campo">
          Nombre y apellido *
          <input class="a-input" type="text" autocomplete="off" placeholder="Nombre del cliente" maxlength="120" required
            [value]="nombre()" (input)="nombre.set($any($event.target).value)" />
        </label>
      </div>
      <div class="a-fila">
        <label class="a-campo">
          Celular
          <input class="a-input" type="tel" inputmode="tel" autocomplete="off" placeholder="Ej: 3541 123456" maxlength="30"
            [value]="celular()" (input)="celular.set($any($event.target).value)" />
        </label>
        <label class="a-campo">
          Instagram
          <input class="a-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="@usuario" maxlength="60"
            [value]="instagram()" (input)="instagram.set($any($event.target).value)" />
        </label>
      </div>

      @if (error()) {
        <p class="a-error" role="alert">{{ error() }}</p>
      }

      <div class="a-cliente-form__acciones">
        <button class="a-btn a-btn--sec" type="button" (click)="cancelar.emit()">Cancelar</button>
        <button class="a-btn" type="submit" [disabled]="guardando()">
          {{ guardando() ? 'Guardando…' : cliente() ? 'Guardar cambios' : 'Guardar cliente' }}
        </button>
      </div>
    </form>
  `,
})
export class ClienteForm {
  private readonly datos = inject(GestionDatos);
  private readonly primero = viewChild<ElementRef<HTMLInputElement>>('primero');

  /** Cliente a editar (vacío = alta) */
  readonly cliente = input<Cliente | null>(null);
  /** Texto escrito en el buscador, para precargar DNI o nombre */
  readonly sugerido = input('');
  readonly guardado = output<Cliente>();
  readonly cancelar = output<void>();

  protected readonly dni = signal('');
  protected readonly nombre = signal('');
  protected readonly celular = signal('');
  protected readonly instagram = signal('');
  protected readonly guardando = signal(false);
  protected readonly error = signal('');

  constructor() {
    afterNextRender(() => {
      const c = this.cliente();
      if (c) {
        this.dni.set(c.dni);
        this.nombre.set(c.nombre);
        this.celular.set(c.celular ?? '');
        this.instagram.set(c.instagram ? '@' + c.instagram : '');
      } else {
        const s = this.sugerido().trim();
        if (/^[\d.\s]+$/.test(s)) this.dni.set(s.replace(/\D/g, ''));
        else if (s) this.nombre.set(s);
      }
      this.primero()?.nativeElement.focus();
    });
  }

  protected async guardar(): Promise<void> {
    const dni = this.dni().replace(/\D/g, '');
    const nombre = capitalizarPalabras(this.nombre().trim().replace(/\s+/g, ' '));
    const celular = this.celular().trim().replace(/[^\d+]/g, '');
    const instagram = limpiarInstagram(this.instagram());

    if (!dni) return this.error.set('Cargá el DNI.');
    if (dni.length < 6 || dni.length > 9) return this.error.set('El DNI tiene que tener entre 6 y 9 números.');
    if (!nombre) return this.error.set('Cargá el nombre del cliente.');
    if (celular && celular.replace('+', '').length < 8) return this.error.set('El celular parece incompleto.');
    if (instagram && !/^[a-z0-9._]{1,30}$/.test(instagram)) return this.error.set('El usuario de Instagram no es válido.');

    this.guardando.set(true);
    this.error.set('');
    try {
      const c = await this.datos.guardarCliente(this.cliente()?.id ?? null, {
        dni,
        nombre,
        celular: celular || null,
        instagram: instagram || null,
      });
      this.guardado.emit(c);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.guardando.set(false);
    }
  }
}

/** "@Usuario", "instagram.com/usuario/" o "usuario" → "usuario" */
function limpiarInstagram(valor: string): string {
  return valor
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .replace(/[/?].*$/, '')
    .toLowerCase();
}
