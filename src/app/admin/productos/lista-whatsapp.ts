import { Component, ElementRef, computed, effect, input, output, signal, viewChild } from '@angular/core';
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

/** "•  iPhone 15 sellado 128GB · *$760us*" */
function lineaNuevo(p: ProductoConModelo): string {
  const cap = p.capacidad ? ' ' + p.capacidad.replace(/\s+GB$/i, 'GB').replace(/\s+TB$/i, 'TB') : '';
  const sellado = SELLADOS.has(p.modelos.categoria) ? ' sellado' : '';
  return `•  ${p.modelos.nombre}${sellado}${cap} · *${precioTexto(p, 'us')}*`;
}

/** "256gb" / "1tb" en negrita (resaltan las capacidades grandes); "64gb" / "128gb" quedan normales */
function capacidadUsado(capacidad: string): string {
  const c = capacidad.replace(/\s+/g, '').toLowerCase();
  const gb = parseFloat(c);
  return c.endsWith('tb') || gb >= 256 ? `*${c}*` : c;
}

/** "•  16 pro *256gb* natural 89% · $850usd" (como la arma el local; en iPhone se saca la palabra "iPhone") */
function lineaUsado(p: ProductoConModelo): string {
  const nombre = p.modelos.categoria === 'iPhone' ? p.modelos.nombre.replace(/^iPhone\s+/i, '').toLowerCase() : p.modelos.nombre;
  const partes = [nombre];
  if (p.capacidad) partes.push(capacidadUsado(p.capacidad));
  if (p.modelo_colores.nombre && p.modelo_colores.nombre !== COLOR_UNICO) partes.push(p.modelo_colores.nombre.toLowerCase());
  if (p.bateria !== null) partes.push(`${p.bateria}%`);
  return `•  ${partes.join(' ')} · ${precioTexto(p, 'usd')}`;
}

/** Grupo de la lista de usados: en iPhone, la generación (16, 16 Pro y 16 Pro Max van juntos); si no, el modelo */
function grupoUsado(p: ProductoConModelo): string {
  const gen = p.modelos.categoria === 'iPhone' ? /\d+/.exec(p.modelos.nombre)?.[0] : undefined;
  return gen ? `iphone-${gen}` : p.modelo_id;
}

/** Líneas de usados con un renglón en blanco al cambiar de grupo */
function bloquesUsados(lista: ProductoConModelo[]): string[] {
  const salida: string[] = [];
  let anterior = '';
  for (const p of lista) {
    const grupo = grupoUsado(p);
    if (grupo !== anterior) salida.push('');
    anterior = grupo;
    salida.push(lineaUsado(p));
  }
  return salida;
}

/** Gremio: usados con precio gremio, con stock, modelo activo y no en el técnico (no importa si se ven en la tienda) */
function paraGremio(p: ProductoConModelo): boolean {
  return p.condicion === 'Usado' && p.precio_gremio !== null && p.cantidad > 0 && p.modelos.activo && !p.en_tecnico;
}

/** "•  14 pro 128gb negro · bat 87% · muy bueno · $480usd" */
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
  return `•  ${detalle.join(' · ')}`;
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

/** Lo que va en la lista de nuevos o en la de usados */
function enLista(p: ProductoConModelo, usados: boolean): boolean {
  return ofrecible(p) && (usados ? p.condicion === 'Usado' : p.condicion !== 'Usado');
}

/** Se le puede restar el monto (en USD): precio en dólares y que quede algo para cobrar */
function admiteRebaja(p: ProductoConModelo, monto: number): boolean {
  return p.precio_moneda === 'USD' && precioFinal(p) > monto;
}

/** Copias con el monto restado, solo para armar el mensaje: los productos originales no se tocan */
function rebajar(productos: ProductoConModelo[], monto: number): ProductoConModelo[] {
  return productos.map((p) =>
    p.precio !== null && admiteRebaja(p, monto)
      ? { ...p, precio: p.precio - monto, precio_descuento: p.precio_descuento === null ? null : p.precio_descuento - monto }
      : p,
  );
}

/** Arma el mensaje de WhatsApp con la lista de precios de nuevos o usados */
export function generarLista(productos: ProductoConModelo[], tipo: TipoLista, hoy = new Date()): string {
  if (tipo === 'Gremio') return generarGremio(productos);
  const usados = tipo === 'Usado';
  const lista = productos.filter((p) => enLista(p, usados)).sort(comparar);
  const normales = lista.filter((p) => p.precio_descuento === null);
  const ofertas = lista.filter((p) => p.precio_descuento !== null);

  const salida: string[] = usados
    ? ['*USADOS · única mano · garantía 30 días*', '💵 *PRECIOS AL CONTADO*']
    : ['📲 *NUEVOS CAJA SELLADA · 12 meses de garantía*', '💵 *PRECIOS AL CONTADO*'];

  if (usados) {
    // una línea por unidad; renglón en blanco al cambiar de generación
    salida.push(...bloquesUsados(normales));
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

  if (ofertas.length && usados) salida.push('', `🔥*OFERTA ${MESES[hoy.getMonth()]}*🔥`, ...bloquesUsados(ofertas));
  else if (ofertas.length) salida.push('', `🔥 *OFERTA ${MESES[hoy.getMonth()]}* 🔥`, '', ...sinRepetidas(ofertas.map(lineaNuevo)));

  if (!normales.length && !ofertas.length) salida.push('', '(No hay equipos para ofrecer)');
  return salida.join('\n').replace(/\n{3,}/g, '\n\n');
}

/**
 * Instagram corta los mensajes directos en 1.000 caracteres. Se deja margen porque muchos
 * sistemas cuentan cada emoji como 2: por eso se mide con .length (unidades UTF-16), que hace lo mismo.
 */
export const LIMITE_INSTAGRAM = 950;

/** Corta en el último salto de línea que entra; si no hay, en el último espacio; si no, a lo bruto */
function cortarLargo(texto: string, limite: number): string[] {
  const partes: string[] = [];
  let resto = texto;
  while (resto.length > limite) {
    let corte = resto.lastIndexOf('\n', limite);
    if (corte <= 0) corte = resto.lastIndexOf(' ', limite);
    if (corte <= 0) corte = limite;
    partes.push(resto.slice(0, corte).trimEnd());
    resto = resto.slice(corte).replace(/^[ \n]+/, '');
  }
  if (resto) partes.push(resto);
  return partes;
}

/** Título de sección: un renglón con *negrita* que no es un producto ("•  …" / "· …") */
function esTitulo(linea: string): boolean {
  return linea.includes('*') && !/^\s*[•·]/.test(linea);
}

/** Lugar que se reserva en cada parte para repetir el título de la sección */
const RESERVA_TITULO = 80;

/**
 * Divide el mensaje en partes de hasta `limite` caracteres sin partir un modelo/sección:
 * junta bloques enteros (separados por un renglón en blanco) mientras entren.
 * Un bloque que solo ya es más largo se corta entre líneas.
 * Si una parte arranca en medio de una sección (por ejemplo, las ofertas), repite arriba su título.
 */
export function dividirMensaje(texto: string, limite = LIMITE_INSTAGRAM): string[] {
  const limpio = texto.replace(/[ \t]+$/gm, '').trim();
  if (limpio.length <= limite) return limpio ? [limpio] : [];
  const bloques = limpio.split(/\n{2,}/).flatMap((b) => cortarLargo(b, limite - RESERVA_TITULO));
  const partes: string[] = [];
  let actual = '';
  let titulo = '';
  for (const b of bloques) {
    const abreSeccion = esTitulo(b.split('\n')[0]);
    const junto = actual ? `${actual}\n\n${b}` : b;
    if (junto.length <= limite) actual = junto;
    else {
      partes.push(actual);
      const sigue = !abreSeccion && titulo ? `${titulo} (continuación)` : '';
      actual = sigue && sigue.length + b.length + 2 <= limite ? `${sigue}\n\n${b}` : b;
    }
    if (abreSeccion) titulo = b.split('\n')[0];
  }
  if (actual) partes.push(actual);
  return partes;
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
      @if (partes().length > 1) {
        <!-- Más largo de lo que entra en un mensaje de Instagram: solo las partes, para copiar de a una -->
        <ol class="a-lista-wa__partes">
          @for (parte of partes(); track $index; let i = $index) {
            <li class="a-lista-wa__parte" [class.a-lista-wa__parte--hecha]="copiados().has(i)">
              <div class="a-lista-wa__parte-cabeza">
                <span><strong>Mensaje {{ i + 1 }} de {{ partes().length }}</strong> ·
                  <span [class.a-lista-wa__pasa]="parte.length > LIMITE_REAL">{{ entero(parte.length) }} caracteres</span></span>
                <button class="a-btn a-btn--sec a-lista-wa__parte-btn" type="button" (click)="copiarParte(i)"
                  [attr.aria-label]="'Copiar mensaje ' + (i + 1) + ' de ' + partes().length">
                  <app-icono [nombre]="copiados().has(i) ? 'check' : 'copiar'" [tam]="15" /> {{ copiados().has(i) ? 'Copiado' : 'Copiar' }}
                </button>
              </div>
              <textarea class="a-input a-lista-wa__texto a-lista-wa__texto--parte" rows="9" spellcheck="false"
                [attr.aria-label]="'Mensaje ' + (i + 1) + ' de ' + partes().length"
                [value]="parte" (input)="editarParte(i, $any($event.target).value)"></textarea>
              @if (parte.length > LIMITE_REAL) { <small class="a-lista-wa__pasa" role="alert">Pasa los 1.000 caracteres: Instagram no lo va a dejar entero.</small> }
            </li>
          }
        </ol>
      } @else {
        <textarea class="a-input a-lista-wa__texto" rows="16" spellcheck="false" aria-label="Mensaje para copiar"
          [value]="completo()" (input)="editarParte(0, $any($event.target).value)"></textarea>
        <p class="a-lista-wa__largo" [class.a-lista-wa__pasa]="largo() > LIMITE_REAL" aria-live="polite">
          {{ entero(largo()) }} caracteres
          @if (largo() > LIMITE_REAL) { · pasa el límite de Instagram (1.000) }
        </p>
      }

      @if (rebaja() > 0) {
        <p class="a-lista-wa__largo" role="status">
          Lista con US$ {{ entero(rebaja()) }} menos por equipo. Los precios guardados no cambian.
          @if (sinRebaja(); as n) {
            <strong class="a-lista-wa__pasa">{{ n === 1 ? '1 producto queda' : n + ' productos quedan' }} a precio normal (en pesos o de menor valor que el descuento).</strong>
          }
        </p>
      }

      <div class="a-acciones-form a-lista-wa__acciones">
        @if (tipo() !== 'Gremio') {
          @if (cotizando()) {
            <div class="a-lista-wa__cotizar">
              <label for="lista-wa-rebaja">Descontar US$</label>
              <input #campoRebaja id="lista-wa-rebaja" class="a-input" type="number" inputmode="decimal" min="0" step="1" placeholder="0"
                (input)="cambiarRebaja($any($event.target).value)" />
              <button class="a-icono-btn" type="button" aria-label="Quitar descuento" (click)="quitarRebaja()"><app-icono nombre="cerrar" /></button>
            </div>
          } @else {
            <button class="a-btn a-btn--sec a-lista-wa__cotizar" type="button" (click)="cotizando.set(true)">
              <app-icono nombre="etiqueta" [tam]="16" /> Cotizar
            </button>
          }
        }
        <button class="a-btn a-btn--sec" type="button" (click)="dialogo.close()">Cerrar</button>
        <button class="a-btn" type="button" (click)="copiar()">
          <app-icono [nombre]="copiado() ? 'check' : 'copiar'" [tam]="16" />
          {{ copiado() ? 'Copiado' : (partes().length > 1 ? 'Copiar lista entera' : 'Copiar') }}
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
  /** El mensaje, ya dividido para Instagram (una sola parte si entra entero). Cada parte se puede retocar. */
  protected readonly partes = signal<string[]>([]);
  protected readonly copiado = signal(false);
  protected readonly error = signal('');
  protected readonly entero = (n: number) => NUMERO.format(n);
  /** Límite real de Instagram (el corte deja margen: LIMITE_INSTAGRAM) */
  protected readonly LIMITE_REAL = 1000;

  /** Lista completa: las partes unidas (es lo que va a WhatsApp) */
  protected readonly completo = computed(() => this.partes().join('\n\n'));
  /** Largo tal como lo cuenta Instagram (emojis = 2) */
  protected readonly largo = computed(() => this.completo().length);
  /** Partes ya copiadas (para que se note por cuál va); al retocar una, pierde la marca */
  protected readonly copiados = signal<ReadonlySet<number>>(new Set());

  /** Cotizar: dólares que se le restan a cada equipo, solo en este mensaje (se pierde al cerrar) */
  protected readonly cotizando = signal(false);
  protected readonly rebaja = signal(0);
  private readonly campoRebaja = viewChild<ElementRef<HTMLInputElement>>('campoRebaja');
  /** Productos de la lista a los que no se les pudo restar */
  protected readonly sinRebaja = computed(
    () => this.productos().filter((p) => enLista(p, this.tipo() === 'Usado') && !admiteRebaja(p, this.rebaja())).length,
  );

  constructor() {
    effect(() => this.campoRebaja()?.nativeElement.focus());
    effect(() => {
      const monto = this.rebaja();
      const productos = monto > 0 ? rebajar(this.productos(), monto) : this.productos();
      this.partes.set(dividirMensaje(generarLista(productos, this.tipo())));
      this.copiados.set(new Set());
      this.copiado.set(false);
      queueMicrotask(() => {
        const d = this.dialogo().nativeElement;
        if (!d.open) d.showModal();
      });
    });
  }

  protected cambiarRebaja(valor: string): void {
    const n = Number(valor);
    this.rebaja.set(Number.isFinite(n) && n > 0 ? n : 0);
  }

  protected quitarRebaja(): void {
    this.rebaja.set(0);
    this.cotizando.set(false);
  }

  protected editarParte(i: number, valor: string): void {
    this.partes.update((ps) => ps.map((p, j) => (j === i ? valor : p)));
    this.copiados.update((s) => {
      const n = new Set(s);
      n.delete(i);
      return n;
    });
  }

  protected async copiarParte(i: number): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.partes()[i]);
      this.copiados.update((s) => new Set(s).add(i));
      this.error.set('');
    } catch {
      this.error.set('No se pudo copiar. Seleccioná el texto y copialo a mano.');
    }
  }

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.completo());
      this.copiado.set(true);
      this.error.set('');
      setTimeout(() => this.copiado.set(false), 2000);
    } catch {
      this.error.set('No se pudo copiar. Seleccioná el texto y copialo a mano.');
    }
  }
}
