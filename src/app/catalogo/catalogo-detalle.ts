import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { urlImagen } from '../core/imagenes';
import { ColorStock, Tarjeta, linkWhatsapp, mensajeConsulta } from './catalogo-logica';

const SALIDA_MS = 240;
/** Inclinación máxima de la foto con el mouse, en grados */
const GIRO_MAX = 14;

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
  private readonly foto = viewChild.required<ElementRef<HTMLElement>>('foto');
  private readonly giro = viewChild.required<ElementRef<HTMLElement>>('giro');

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
    afterNextRender(() => {
      const t = this.tarjeta();
      const inicial = t.colores.find((c) => c.id === this.colorInicial()) ?? t.colores[0];
      this.colorId.set(inicial?.id ?? null);
      this.capacidad.set(t.capacidades.find((cap) => this.hayCombo(inicial?.id ?? null, cap)) ?? t.capacidades[0] ?? null);

      // La página de fondo deja de scrollear sola mientras está abierto (html:has(dialog[open]) en styles.scss)
      this.dialogo().nativeElement.showModal();
      this.inclinarConMouse();
    });
  }

  /** La foto se inclina hacia donde está el mouse y vuelve a su lugar al salir. Con el dedo no hace nada. */
  private inclinarConMouse(): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const foto = this.foto().nativeElement;
    const giro = this.giro().nativeElement;
    foto.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = foto.getBoundingClientRect();
      // -0.5 a 0.5 desde el centro de la foto
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      giro.style.transform = `perspective(1800px) rotateX(${-y * GIRO_MAX}deg) rotateY(${x * 2 * GIRO_MAX}deg)`;
    });
    foto.addEventListener('pointerleave', () => (giro.style.transform = ''));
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
