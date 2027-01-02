import { Component, ElementRef, computed, signal, viewChild } from '@angular/core';
import { WHATSAPP_URL } from '../horario';

/** Opciones rápidas de almacenamiento (también se puede escribir otro) */
const ALMACENAMIENTOS = ['64 GB', '128 GB', '256 GB', '512 GB', '1 TB'];

@Component({
  selector: 'app-plan-canje',
  standalone: false,
  templateUrl: './plan-canje.html',
  styleUrl: './plan-canje.scss',
})
export class PlanCanje {
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly almacenamientos = ALMACENAMIENTOS;

  // Formulario de cotización
  protected readonly equipo = signal('');
  protected readonly almacenamiento = signal('');
  protected readonly bateria = signal('');
  protected readonly detalles = signal('');
  /** Se marcan los campos faltantes recién después del primer intento de envío */
  protected readonly intentado = signal(false);
  protected readonly saliendo = signal(false);

  protected readonly faltaEquipo = computed(() => !this.equipo().trim());
  protected readonly faltaAlmacenamiento = computed(() => !this.almacenamiento().trim());
  protected readonly bateriaInvalida = computed(() => {
    const t = this.bateria().trim();
    if (!t) return true;
    const n = Number(t);
    return !Number.isFinite(n) || n < 1 || n > 100;
  });

  /** Mensaje armado con lo que completó el cliente */
  private readonly mensaje = computed(() => {
    const lineas = [
      'Hola SierrasPhone! Vengo desde la página web y quiero cotizar mi usado para el Plan Canje.',
      '',
      `• Equipo: ${this.equipo().trim()}`,
      `• Almacenamiento: ${this.almacenamiento().trim()}`,
      `• Condición de la batería: ${Math.round(Number(this.bateria()))} %`,
      `• Detalles: ${this.detalles().trim() || 'Sin detalles'}`,
    ];
    return lineas.join('\n');
  });

  protected abrir(): void {
    this.intentado.set(false);
    this.saliendo.set(false);
    // La página de fondo deja de scrollear mientras está abierto (html:has(dialog[open]) en styles.scss)
    this.dialogo().nativeElement.showModal();
  }

  protected cerrar(): void {
    if (this.saliendo()) return;
    const reducir = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducir) {
      this.dialogo().nativeElement.close();
      return;
    }
    this.saliendo.set(true);
    setTimeout(() => {
      this.dialogo().nativeElement.close();
      this.saliendo.set(false);
    }, 220);
  }

  /** Escape: el <dialog> lo cancela solo; lo interceptamos para animar la salida */
  protected cancelar(e: Event): void {
    e.preventDefault();
    this.cerrar();
  }

  /** Click en el fondo (fuera de la caja): el target es el propio <dialog> */
  protected clickFondo(e: MouseEvent): void {
    if (e.target === this.dialogo().nativeElement) this.cerrar();
  }

  protected enviar(e: Event): void {
    e.preventDefault();
    this.intentado.set(true);
    if (this.faltaEquipo() || this.faltaAlmacenamiento() || this.bateriaInvalida()) {
      // foco en el primer campo con problema
      const caja = this.dialogo().nativeElement;
      // setTimeout: aria-invalid recién está en el DOM después de que Angular actualiza la vista
      setTimeout(() => caja.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    window.open(`${WHATSAPP_URL}?text=${encodeURIComponent(this.mensaje())}`, '_blank', 'noopener');
    this.cerrar();
  }
}
