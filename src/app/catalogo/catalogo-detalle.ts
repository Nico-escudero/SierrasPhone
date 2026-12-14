import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { urlImagen } from '../core/imagenes';
import { ColorStock, Tarjeta, linkWhatsapp, mensajeConsulta } from './catalogo-logica';

const SALIDA_MS = 240;

/** Popup de detalle: modal centrado en desktop, panel que sube desde abajo en mobile */
@Component({
  selector: 'app-catalogo-detalle',
  imports: [RouterLink],
  templateUrl: './catalogo-detalle.html',
  styleUrl: './catalogo-detalle.scss',
})
export class CatalogoDetalle {
  readonly tarjeta = input.required<Tarjeta>();
  /** color con el que se abre (el de la foto de la tarjeta) */
  readonly colorInicial = input<string | null>(null);
  readonly cerrado = output<void>();

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly saliendo = signal(false);
  protected readonly colorId = signal<string | null>(null);
  protected readonly capacidad = signal<string | null>(null);

  protected readonly esUsado = computed(() => this.tarjeta().condicion === 'Usado');
  protected readonly unidad = computed(() => this.tarjeta().unidades[0]);

  /** Combinaciones color+capacidad que hay en stock */
  private readonly combos = computed(
    () => new Set(this.tarjeta().unidades.map((u) => `${u.color_id}|${u.capacidad ?? ''}`)),
  );

  /** Fundas: solo los colores del modelo compatible elegido (y los comunes) */
  protected readonly coloresVisibles = computed(() => {
    const t = this.tarjeta();
    if (!t.porVariante) return t.colores;
    return t.colores.filter((c) => !c.variante || c.variante === this.capacidad());
  });

  protected readonly color = computed<ColorStock | undefined>(
    () => this.coloresVisibles().find((c) => c.id === this.colorId()) ?? this.coloresVisibles()[0],
  );

  protected readonly whatsapp = computed(() => {
    const t = this.tarjeta();
    if (this.esUsado()) {
      const u = this.unidad();
      return linkWhatsapp(mensajeConsulta(t.nombre, u.capacidad, u.color, { bateria: u.bateria }));
    }
    return linkWhatsapp(mensajeConsulta(t.nombre, this.capacidad(), this.color()?.nombre ?? null));
  });

  constructor() {
    const html = document.documentElement;
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const t = this.tarjeta();
      const inicial = t.colores.find((c) => c.id === this.colorInicial()) ?? t.colores[0];
      this.colorId.set(inicial?.id ?? null);
      this.capacidad.set(t.capacidades.find((cap) => this.hayCombo(inicial?.id ?? null, cap)) ?? t.capacidades[0] ?? null);

      // La página de fondo no scrollea mientras está abierto
      const anchoBarra = window.innerWidth - html.clientWidth;
      html.style.overflow = 'hidden';
      if (anchoBarra > 0) html.style.paddingRight = `${anchoBarra}px`;

      this.dialogo().nativeElement.showModal();
    });

    destroyRef.onDestroy(() => {
      html.style.overflow = '';
      html.style.paddingRight = '';
    });
  }

  protected img(path: string | null, version: string | null = null): string | null {
    return urlImagen(path, version);
  }

  protected hayCombo(colorId: string | null, capacidad: string | null): boolean {
    return this.combos().has(`${colorId}|${capacidad ?? ''}`);
  }

  /** Al cambiar el color, si la capacidad elegida no existe en ese color, pasa a una que sí */
  protected elegirColor(id: string): void {
    this.colorId.set(id);
    if (!this.hayCombo(id, this.capacidad())) {
      this.capacidad.set(this.tarjeta().capacidades.find((cap) => this.hayCombo(id, cap)) ?? null);
    }
  }

  protected elegirCapacidad(cap: string): void {
    this.capacidad.set(cap);
    if (!this.hayCombo(this.colorId(), cap)) {
      // Fundas: se mantiene el mismo color si el otro modelo también lo tiene
      const nombre = this.color()?.nombre;
      const mismoNombre = nombre ? this.tarjeta().colores.find((c) => c.nombre === nombre && this.hayCombo(c.id, cap)) : undefined;
      const color = mismoNombre ?? this.tarjeta().colores.find((c) => this.hayCombo(c.id, cap));
      if (color) this.colorId.set(color.id);
    }
  }

  protected cerrar(): void {
    if (this.saliendo()) return;
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.saliendo.set(true);
    setTimeout(() => {
      this.dialogo().nativeElement.close();
      this.cerrado.emit();
    }, reducido ? 120 : SALIDA_MS);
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
}
