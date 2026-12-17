import { Component, ElementRef, effect, input, output, signal, viewChild } from '@angular/core';
import { CATEGORIAS, COLOR_UNICO } from '../../core/tipos';
import { ProductoConModelo } from '../admin-datos';
import { Icono } from '../icono';

export type TipoLista = 'Nuevo' | 'Usado' | 'Gremio';

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

/** Encabezado de cada categoría en la lista de nuevos (iPhone va con el encabezado general) */
const SECCION_NUEVOS: Record<string, string> = {
  Mac: '💻 *MAC SELLADA · 12 meses de garantía*',
  iPad: '🖥️ *IPAD SELLADO · 12 meses de garantía*',
  Audio: '🎧 *AUDIO ORIGINAL · 12 meses de garantía*',
  Accesorios: '🔌 *ACCESORIOS ORIGINALES*',
  Consolas: '🎮 *CONSOLAS · 12 meses de garantía*',
};
/** Categorías que se anuncian como "sellado" */
const SELLADOS = new Set(['iPhone', 'iPad', 'Mac']);

const NUMERO = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

/** Lo que se puede ofrecer: con stock, con precio, visible, modelo activo y no en el técnico */
function ofrecible(p: ProductoConModelo): boolean {
  return p.cantidad > 0 && p.precio !== null && p.visible && p.modelos.activo && !p.en_tecnico;
}

function precioFinal(p: ProductoConModelo): number {
  return p.precio_descuento ?? p.precio!;
}

/** "$760us" (nuevos) / "$525usd" (usados) / "$150.000" (pesos) */
function precioTexto(p: ProductoConModelo, sufijoUsd: string): string {
  const n = NUMERO.format(precioFinal(p));
  return p.precio_moneda === 'USD' ? `$${n}${sufijoUsd}` : `$${n}`;
}

function ordenCategoria(c: string): number {
  const i = (CATEGORIAS as readonly string[]).indexOf(c);
  return i === -1 ? CATEGORIAS.length : i;
}

/** Categoría, modelo (con números en orden natural: 9 < 11 < 15) y capacidad */
function comparar(a: ProductoConModelo, b: ProductoConModelo): number {
  return (
    ordenCategoria(a.modelos.categoria) - ordenCategoria(b.modelos.categoria) ||
    a.modelos.categoria.localeCompare(b.modelos.categoria) ||
    a.modelos.nombre.localeCompare(b.modelos.nombre, 'es', { numeric: true }) ||
    (a.capacidad ?? '').localeCompare(b.capacidad ?? '', 'es', { numeric: true }) ||
    precioFinal(a) - precioFinal(b)
  );
}

/** "· iPhone 15 sellado 128GB · *$760us*" */
function lineaNuevo(p: ProductoConModelo): string {
  const cap = p.capacidad ? ' ' + p.capacidad.replace(/\s+GB$/i, 'GB').replace(/\s+TB$/i, 'TB') : '';
  const sellado = SELLADOS.has(p.modelos.categoria) ? ' sellado' : '';
  return `· ${p.modelos.nombre}${sellado}${cap} · *${precioTexto(p, 'us')}*`;
}

/** "· 14 pro 128gb negro 100% · $550usd" (en iPhone se saca la palabra "iPhone") */
function lineaUsado(p: ProductoConModelo): string {
  const nombre = p.modelos.categoria === 'iPhone' ? p.modelos.nombre.replace(/^iPhone\s+/i, '').toLowerCase() : p.modelos.nombre;
  const partes = [nombre];
  if (p.capacidad) partes.push(p.capacidad.replace(/\s+/g, '').toLowerCase());
  if (p.modelo_colores.nombre && p.modelo_colores.nombre !== COLOR_UNICO) partes.push(p.modelo_colores.nombre.toLowerCase());
  if (p.bateria !== null) partes.push(`${p.bateria}%`);
  return `· ${partes.join(' ')} · ${precioTexto(p, 'usd')}`;
}

/** Gremio: usados con precio gremio, con stock, modelo activo y no en el técnico (no importa si se ven en la tienda) */
function paraGremio(p: ProductoConModelo): boolean {
  return p.condicion === 'Usado' && p.precio_gremio !== null && p.cantidad > 0 && p.modelos.activo && !p.en_tecnico;
}

/** "· 14 pro 128gb negro · bat 87% · muy bueno · $480usd" */
function lineaGremio(p: ProductoConModelo): string {
  const nombre = p.modelos.categoria === 'iPhone' ? p.modelos.nombre.replace(/^iPhone\s+/i, '').toLowerCase() : p.modelos.nombre;
  const partes = [nombre];
  if (p.capacidad) partes.push(p.capacidad.replace(/\s+/g, '').toLowerCase());
  if (p.modelo_colores.nombre && p.modelo_colores.nombre !== COLOR_UNICO) partes.push(p.modelo_colores.nombre.toLowerCase());
  const detalle = [partes.join(' ')];
  if (p.bateria !== null) detalle.push(`bat ${p.bateria}%`);
  if (p.estado_estetico) detalle.push(p.estado_estetico.toLowerCase());
  if (p.cantidad > 1) detalle.push(`x${p.cantidad}`);
  const n = NUMERO.format(p.precio_gremio!);
  detalle.push(p.precio_moneda === 'USD' ? `*$${n}usd*` : `*$${n}*`);
  return `· ${detalle.join(' · ')}`;
}

/** Lista para el gremio (precios mayoristas, uso interno: no sale de la tienda) */
function generarGremio(productos: ProductoConModelo[]): string {
  const lista = productos
    .filter(paraGremio)
    // como comparar(), pero sin el precio de venta (puede no tener) y ordenando por precio gremio
    .sort(
      (a, b) =>
        ordenCategoria(a.modelos.categoria) - ordenCategoria(b.modelos.categoria) ||
        a.modelos.categoria.localeCompare(b.modelos.categoria) ||
        a.modelos.nombre.localeCompare(b.modelos.nombre, 'es', { numeric: true }) ||
        (a.capacidad ?? '').localeCompare(b.capacidad ?? '', 'es', { numeric: true }) ||
        a.precio_gremio! - b.precio_gremio!,
    );
  const salida = ['🤝 *LISTA GREMIO · USADOS*', '💵 *PRECIOS AL CONTADO*'];
  let anterior = '';
  for (const p of lista) {
    if (p.modelo_id !== anterior) salida.push('');
    anterior = p.modelo_id;
    salida.push(lineaGremio(p));
  }
  if (!lista.length) salida.push('', '(No hay equipos marcados para el gremio)');
  return salida.join('\n');
}

/** Nuevos: las unidades iguales (modelo, capacidad y precio) van en una sola línea */
function sinRepetidas(lineas: string[]): string[] {
  return [...new Set(lineas)];
}

/** Arma el mensaje de WhatsApp con la lista de precios de nuevos o usados */
export function generarLista(productos: ProductoConModelo[], tipo: TipoLista, hoy = new Date()): string {
  if (tipo === 'Gremio') return generarGremio(productos);
  const usados = tipo === 'Usado';
  const lista = productos.filter((p) => ofrecible(p) && (usados ? p.condicion === 'Usado' : p.condicion !== 'Usado')).sort(comparar);
  const normales = lista.filter((p) => p.precio_descuento === null);
  const ofertas = lista.filter((p) => p.precio_descuento !== null);

  const salida: string[] = usados
    ? ['*USADOS · única mano · garantía 30 días*', '💵 *PRECIOS AL CONTADO*']
    : ['📲 *NUEVOS CAJA SELLADA · 12 meses de garantía*', '💵 *PRECIOS AL CONTADO*'];

  if (usados) {
    // una línea por unidad; renglón en blanco al cambiar de modelo
    let anterior = '';
    for (const p of normales) {
      if (p.modelo_id !== anterior) salida.push('');
      anterior = p.modelo_id;
      salida.push(lineaUsado(p));
    }
  } else {
    let categoria = '';
    for (const p of normales) {
      if (p.modelos.categoria !== categoria) {
        const titulo = p.modelos.categoria === 'iPhone' ? null : SECCION_NUEVOS[p.modelos.categoria] ?? `*${p.modelos.categoria.toUpperCase()}*`;
        salida.push('');
        if (titulo) salida.push(titulo);
        categoria = p.modelos.categoria;
      }
      const linea = lineaNuevo(p);
      if (salida[salida.length - 1] !== linea) salida.push(linea); // ordenadas: las iguales quedan juntas
    }
  }

  if (ofertas.length) {
    salida.push('', `🔥 *OFERTA ${MESES[hoy.getMonth()]}* 🔥`, '');
    salida.push(...(usados ? ofertas.map(lineaUsado) : sinRepetidas(ofertas.map(lineaNuevo))));
  }

  if (!normales.length && !ofertas.length) salida.push('', '(No hay equipos para ofrecer)');
  return salida.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** Pop up con el mensaje armado: se puede retocar antes de copiarlo */
@Component({
  selector: 'app-lista-whatsapp',
  imports: [Icono],
  template: `
    <dialog #dialogo class="a-dialogo a-dialogo--form a-lista-wa" aria-labelledby="lista-wa-titulo" (close)="cerrado.emit()">
      <div class="a-dialogo__cabeza">
        <h2 id="lista-wa-titulo">{{ tipo() === 'Gremio' ? 'Lista para el gremio' : 'Lista de ' + (tipo() === 'Usado' ? 'usados' : 'nuevos') }}</h2>
        <button class="a-icono-btn" type="button" aria-label="Cerrar" (click)="dialogo.close()"><app-icono nombre="cerrar" /></button>
      </div>
      @if (tipo() === 'Gremio') {
        <p class="a-ayuda">Usados con la opción “Gremio” activada, con stock y que no están en el técnico, con su precio gremio.
          Podés retocar el texto antes de copiarlo.</p>
      } @else {
        <p class="a-ayuda">Equipos con stock, precio, visibles y que no están en el técnico. Las ofertas van al final con su precio final.
          Podés retocar el texto antes de copiarlo para WhatsApp, Instagram o donde lo mandes.</p>
      }
      <textarea class="a-input a-lista-wa__texto" rows="16" spellcheck="false" aria-label="Mensaje para copiar"
        [value]="texto()" (input)="texto.set($any($event.target).value)"></textarea>
      <div class="a-acciones-form">
        <button class="a-btn a-btn--sec" type="button" (click)="dialogo.close()">Cerrar</button>
        <button class="a-btn" type="button" (click)="copiar()">
          <app-icono [nombre]="copiado() ? 'check' : 'copiar'" [tam]="16" /> {{ copiado() ? 'Copiado' : 'Copiar' }}
        </button>
      </div>
      @if (error()) { <p class="a-error" role="alert">{{ error() }}</p> }
    </dialog>
  `,
  styleUrl: './lista-whatsapp.scss',
})
export class ListaWhatsapp {
  readonly tipo = input.required<TipoLista>();
  readonly productos = input.required<ProductoConModelo[]>();
  readonly cerrado = output<void>();

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly texto = signal('');
  protected readonly copiado = signal(false);
  protected readonly error = signal('');

  constructor() {
    effect(() => {
      this.texto.set(generarLista(this.productos(), this.tipo()));
      queueMicrotask(() => {
        const d = this.dialogo().nativeElement;
        if (!d.open) d.showModal();
      });
    });
  }

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.texto());
      this.copiado.set(true);
      this.error.set('');
      setTimeout(() => this.copiado.set(false), 2000);
    } catch {
      this.error.set('No se pudo copiar. Seleccioná el texto y copialo a mano.');
    }
  }
}
