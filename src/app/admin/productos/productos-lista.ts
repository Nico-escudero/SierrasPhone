import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminDatos, ProductoConModelo } from '../admin-datos';
import { urlImagen } from '../../core/imagenes';
import { normalizar } from '../../core/texto';
import { CATEGORIAS } from '../../core/tipos';
import { Icono } from '../icono';
import { dinero } from '../ventas/ventas-util';
import { DolarService } from '../dolar';
import { OrdenCol, OrdenTabla } from '../orden-tabla';
import { Paginacion, Paginador } from '../paginacion';
import { ListaWhatsapp, TipoLista } from './lista-whatsapp';
import { CatalogoDetalle } from '../../catalogo/catalogo-detalle';
import { Tarjeta, agrupar } from '../../catalogo/catalogo-logica';

const USADOS = 'Usados';
const NUEVOS = 'Nuevos';

/** Filtro "Nuevos": sin accesorios (fundas, cables…), que son muchos y tienen su propio chip */
function esNuevoSinAccesorios(p: ProductoConModelo): boolean {
  return p.condicion !== 'Usado' && p.modelos.categoria !== 'Accesorios';
}

@Component({
  selector: 'app-admin-productos',
  imports: [RouterLink, Icono, OrdenCol, DatePipe, CatalogoDetalle, Paginador, ListaWhatsapp],
  template: `
    <div class="a-encabezado">
      <div>
        <h1>Inventario</h1>
        <p>Cargá equipos, marcá el stock y elegí qué destacar en la tienda.</p>
      </div>
      <div class="a-encabezado__acciones">
        <label class="a-busqueda">
          <app-icono nombre="buscar" />
          <input class="a-input" type="search" placeholder="Buscar producto o S/N" aria-label="Buscar producto o código de serie"
            [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
        </label>
        <a class="a-btn" routerLink="nuevo"><app-icono nombre="mas" /> Nuevo producto</a>
      </div>
    </div>

    @if (!cargando()) {
      <dl class="a-numeros">
        <div><dt>Productos cargados</dt><dd>{{ numeros().total }}</dd></div>
        <div><dt>En stock</dt><dd>{{ numeros().enStock }}</dd></div>
        <div><dt>Sin stock</dt><dd>{{ numeros().sinStock }}</dd></div>
        <div><dt>Destacados en la tienda</dt><dd>{{ numeros().destacados }}</dd></div>
      </dl>

      <div class="a-inv-barra">
        <div class="a-opciones a-opciones--stock" role="group" aria-label="Qué productos mostrar">
          <button type="button" [attr.aria-pressed]="vista() === 'stock'" (click)="vista.set('stock')">En stock <span>{{ numeros().enStock }}</span></button>
          <button type="button" [attr.aria-pressed]="vista() === 'sin'" (click)="vista.set('sin')">Vendidos / sin stock <span>{{ numeros().vendidosOSin }}</span></button>
        </div>
        <!-- Listas de precios para copiar y mandar (WhatsApp, Instagram…): lista-whatsapp.ts -->
        <div class="a-inv-listas">
          <button class="a-btn" type="button" (click)="lista.set('Nuevo')"
            title="Armar la lista de precios de los nuevos para copiar y mandar"><app-icono nombre="copiar" /> Lista Nuevos</button>
          <button class="a-btn" type="button" (click)="lista.set('Usado')"
            title="Armar la lista de precios de los usados para copiar y mandar"><app-icono nombre="copiar" /> Lista Usados</button>
          <button class="a-btn" type="button" (click)="lista.set('Gremio')"
            title="Armar la lista de usados con precio gremio (mayorista) para copiar y mandar"><app-icono nombre="copiar" /> Lista Gremio</button>
        </div>
      </div>

      <div class="a-chips" role="group" aria-label="Filtrar por categoría">
        @for (c of chips(); track c.valor) {
          <button type="button" [attr.aria-pressed]="categoria() === c.valor" (click)="categoria.set(c.valor)">
            {{ c.valor }}<span>{{ c.cantidad }}</span>
          </button>
        }
      </div>
    }

    @if (error()) {
      <p class="a-error" role="alert" style="margin-top:14px">{{ error() }}</p>
    }

    @if (cargando()) {
      <ul class="a-tabla" aria-hidden="true">
        @for (i of [0, 1, 2, 3, 4, 5]; track i) {
          <li class="a-fila-t a-esqueleto-fila">
            <span class="a-esq a-esq--foto"></span>
            <span class="a-esq--texto"><span class="a-esq a-esq--larga"></span><span class="a-esq a-esq--corta"></span></span>
          </li>
        }
      </ul>
      <p class="a-oculto" role="status">Cargando…</p>
    } @else if (filtrados().length === 0) {
      <p class="a-vacio">
        @if (productos().length === 0) { Todavía no hay productos. Cargá el primero con “Nuevo producto”. }
        @else if (vista() === 'sin' && !numeros().vendidosOSin) { No hay productos vendidos ni sin stock. }
        @else { No hay productos con ese filtro. }
      </p>
    } @else {
      <ul class="a-tabla a-tabla--prod">
        <li class="a-fila-t a-tabla__cabeza">
          <app-orden-col [orden]="orden" clave="fecha" etiqueta="Cargado" /><app-orden-col [orden]="orden" clave="producto" etiqueta="Producto" /><app-orden-col [orden]="orden" clave="condicion" etiqueta="Condición" /><span>Variante</span>
          <app-orden-col [orden]="orden" clave="precio" etiqueta="Precio" /><span>Stock</span><span class="c-vis">En la tienda</span><span class="c-dest" title="Destacado"><span class="a-cab-larga">Destacado</span><app-icono class="a-cab-corta" nombre="estrella" [tam]="13" /></span><span></span>
        </li>
        @for (p of pag.visibles(); track p.id) {
          <li class="a-fila-t a-fila-prod" [style.--i]="$index < 14 ? $index : 14" [class.apagado]="p.cantidad === 0 || !p.modelos.activo">
            <div class="c-fecha"><strong>{{ p.creado_en | date: 'dd/MM/yy' }}</strong></div>
            <div class="c-prod">
              @if (img(p); as src) {
                <img class="a-mini" [src]="src" alt="" width="48" height="48" loading="lazy" />
              } @else {
                <span class="a-mini">Sin foto</span>
              }
              <div>
                <a class="a-nombre" [routerLink]="p.id">{{ p.modelos.nombre }}{{ p.capacidad ? ' ' + p.capacidad : '' }}</a>
                <span class="a-sub">{{ sub(p) }}</span>
                @if (p.codigo_serie) { <span class="a-serie">S/N {{ p.codigo_serie }}</span> }
                @if (p.en_tecnico) { <a class="a-pastilla a-pastilla--tecnico" routerLink="/admin/tecnico">En el técnico</a> }
              </div>
            </div>
            <div class="c-cond">
              <span class="a-pastilla" [class.a-pastilla--usado]="p.condicion === 'Usado'">{{ p.condicion }}</span>
            </div>
            <div class="c-var a-variante">
              <span class="a-punto" [style.background]="p.modelo_colores.hex ?? 'transparent'"></span>
              {{ p.modelo_colores.nombre }}
              @if (p.condicion === 'Usado') {
                <small>Batería {{ p.bateria ?? '—' }} % · {{ p.estado_estetico ?? 'sin estado' }}</small>
              }
            </div>
            <div class="c-precio c-texto">
              @if (p.precio !== null && p.precio_descuento !== null) {
                <strong>{{ dinero(p.precio_descuento, p.precio_moneda) }}</strong>
                <s class="a-sub">{{ dinero(p.precio, p.precio_moneda) }}</s>
              } @else if (p.precio !== null) { <strong>{{ dinero(p.precio, p.precio_moneda) }}</strong> }
              @else { <span class="a-pastilla a-pastilla--off">Sin precio</span> }
            </div>
            <div class="c-stock c-texto">
              @if (p.cantidad > 0) { {{ p.cantidad }} u. } @else { <span class="a-pastilla a-pastilla--off">Sin stock</span> }
              @if (vendidos(p)) { <span class="a-sub">{{ vendidos(p) }} vendido{{ vendidos(p) === 1 ? '' : 's' }}</span> }
            </div>
            <div class="c-vis c-switch">
              <label [attr.title]="p.en_tecnico && p.visible ? 'Oculto mientras esté en el técnico' : null">
                <input class="a-switch" type="checkbox" role="switch" [checked]="p.visible"
                  (change)="cambiar(p, 'visible', $any($event.target).checked)" />
                <span class="a-switch-txt">{{ p.en_tecnico && p.visible ? 'Técnico' : p.visible ? 'Visible' : 'Oculto' }}</span>
              </label>
            </div>
            <div class="c-dest">
              <button class="a-estrella" type="button" [attr.aria-pressed]="p.destacado"
                [attr.aria-label]="(p.destacado ? 'Quitar de destacados: ' : 'Destacar: ') + p.modelos.nombre"
                (click)="cambiar(p, 'destacado', !p.destacado)">
                <app-icono nombre="estrella" [tam]="14" /><span>Destacado</span>
              </button>
            </div>
            <div class="c-acc">
              <button class="a-btn a-btn--sec a-btn--chico" type="button" [attr.aria-label]="'Ver ' + p.modelos.nombre + ' como en la tienda'"
                title="Ver como en la tienda" (click)="vistaPrevia.set(tarjeta(p))"><app-icono nombre="ojo" [tam]="14" /></button>
              <a class="a-btn a-btn--sec a-btn--chico" [routerLink]="p.id" [attr.aria-label]="'Editar ' + p.modelos.nombre" title="Editar"><app-icono nombre="editar" [tam]="14" /></a>
              <button class="a-btn a-btn--sec a-btn--chico" type="button" [attr.aria-label]="'Borrar ' + p.modelos.nombre"
                (click)="pedirBorrado(p)"><app-icono nombre="borrar" [tam]="14" /></button>
            </div>
          </li>
        }
      </ul>
      <app-paginador que="productos" [pagina]="pag.actual()" [total]="pag.total()" (cambio)="pag.pagina.set($event)" />
    }

    <!-- Vista previa: el mismo pop up de detalle que ve el cliente en la tienda -->
    @if (vistaPrevia(); as t) {
      <app-catalogo-detalle [tarjeta]="t" (cerrado)="vistaPrevia.set(null)" />
    }

    @if (lista(); as tipo) {
      <app-lista-whatsapp [tipo]="tipo" [productos]="productos()" (cerrado)="lista.set(null)" />
    }

    <a class="a-fab" routerLink="nuevo"><app-icono nombre="mas" /> Nuevo</a>

    <dialog #dialogo class="a-dialogo" aria-labelledby="borrar-titulo" (close)="aBorrar.set(null)">
      <h2 id="borrar-titulo">¿Borrar producto?</h2>
      <p>
        Se va a borrar <strong>{{ aBorrar()?.modelos?.nombre }} {{ aBorrar()?.capacidad ?? '' }}
        ({{ aBorrar()?.modelo_colores?.nombre }}, {{ aBorrar()?.condicion }})</strong>. No se puede deshacer.
        Si solo querés sacarlo de la tienda, apagá “Visible”.
      </p>
      <div>
        <button class="a-btn a-btn--sec" type="button" (click)="dialogo.close()">Cancelar</button>
        <button class="a-btn a-btn--peligro" type="button" (click)="borrar()">Borrar</button>
      </div>
    </dialog>
  `,
  styles: `
    .a-inv-barra { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
    .a-inv-barra .a-opciones--stock { margin-bottom: 0; }
    .a-inv-listas { display: flex; flex-wrap: wrap; gap: 8px; }
  `,
})
export class ProductosLista {
  private readonly datos = inject(AdminDatos);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly dinero = dinero;
  protected readonly productos = signal<ProductoConModelo[]>([]);
  /** Unidades vendidas por producto (ventas registradas) */
  private readonly vendidosMapa = signal<Map<string, number>>(new Map());
  protected readonly cargando = signal(true);
  protected readonly error = signal('');
  protected readonly busqueda = signal('');
  protected readonly categoria = signal('Todas');
  /** Por defecto solo lo que hay para vender; lo vendido (stock 0) queda en su propia pestaña */
  protected readonly vista = signal<'stock' | 'sin'>('stock');
  protected readonly aBorrar = signal<ProductoConModelo | null>(null);

  protected readonly numeros = computed(() => {
    const l = this.productos();
    return {
      total: l.length,
      enStock: l.filter((p) => p.cantidad > 0).length,
      sinStock: l.filter((p) => p.cantidad === 0).length,
      vendidosOSin: l.filter((p) => this.enVendidos(p)).length,
      destacados: l.filter((p) => p.destacado && p.visible && p.cantidad > 0 && p.modelos.activo).length,
    };
  });

  /** Productos que coinciden con la búsqueda (los chips cuentan sobre esto) */
  private readonly buscados = computed(() => {
    const terminos = normalizar(this.busqueda()).split(/\s+/).filter(Boolean);
    const vista = this.vista();
    // "Vendidos / sin stock": lo que tiene alguna venta registrada (aunque le quede stock) o se quedó en 0
    const deLaVista = this.productos().filter((p) => (vista === 'stock' ? p.cantidad > 0 : this.enVendidos(p)));
    if (!terminos.length) return deLaVista;
    return deLaVista.filter((p) => {
      const texto = normalizar(
        [p.modelos.marca, p.modelos.nombre, p.modelos.categoria, p.modelo_colores.nombre, p.capacidad, p.condicion, p.notas, p.codigo_serie].join(' '),
      );
      return terminos.every((t) => texto.includes(t));
    });
  });

  protected readonly chips = computed(() => {
    const l = this.buscados();
    const presentes = new Set(this.productos().map((p) => p.modelos.categoria));
    const orden = [
      ...CATEGORIAS.filter((c) => presentes.has(c)),
      ...[...presentes].filter((c) => !(CATEGORIAS as readonly string[]).includes(c)).sort(),
    ];
    const chips = [{ valor: 'Todas', cantidad: l.length }];
    // "Nuevos" y "Usados" van justo después de "Todas", antes de las categorías
    if (this.productos().some(esNuevoSinAccesorios)) {
      chips.push({ valor: NUEVOS, cantidad: l.filter(esNuevoSinAccesorios).length });
    }
    if (this.productos().some((p) => p.condicion === 'Usado')) {
      chips.push({ valor: USADOS, cantidad: l.filter((p) => p.condicion === 'Usado').length });
    }
    for (const c of orden) {
      chips.push({ valor: c, cantidad: l.filter((p) => p.modelos.categoria === c).length });
    }
    return chips;
  });

  protected readonly filtrados = computed(() => {
    const cat = this.categoria();
    return this.buscados().filter((p) =>
      cat === 'Todas' ? true : cat === USADOS ? p.condicion === 'Usado' : cat === NUEVOS ? esNuevoSinAccesorios(p) : p.modelos.categoria === cat,
    );
  });

  private readonly dolar = inject(DolarService);

  /** Orden por columna (cabecera de la tabla). Precio: los de pesos se comparan pasados a dólares. */
  protected readonly orden = new OrdenTabla<ProductoConModelo>({
    fecha: (p) => p.creado_en,
    producto: (p) => `${p.modelos.nombre} ${p.capacidad ?? ''}`,
    condicion: (p) => p.condicion,
    precio: (p) => (p.precio === null ? null : p.precio_moneda === 'ARS' ? p.precio / (this.dolar.tc() ?? 1) : p.precio),
  });
  protected readonly ordenados = computed(() => this.orden.aplicar(this.filtrados()));
  /** De a 15 por página; vuelve a la 1 al cambiar búsqueda, vista, categoría u orden */
  protected readonly pag = new Paginacion(this.ordenados, () => [
    this.busqueda(), this.vista(), this.categoria(), this.orden.clave(), this.orden.direccion(),
  ]);

  protected vendidos(p: ProductoConModelo): number {
    return this.vendidosMapa().get(p.id) ?? 0;
  }

  private enVendidos(p: ProductoConModelo): boolean {
    return p.cantidad === 0 || this.vendidos(p) > 0;
  }

  /** Producto que se está viendo como en la tienda (null = pop up cerrado) */
  protected readonly vistaPrevia = signal<Tarjeta | null>(null);
  /** Lista de precios para copiar y mandar que se está armando (null = pop up cerrado) */
  protected readonly lista = signal<TipoLista | null>(null);

  constructor() {
    this.cargar();
  }

  /** Arma la tarjeta de la tienda con esta sola unidad (para el pop up de vista previa) */
  protected tarjeta(p: ProductoConModelo): Tarjeta {
    const color = p.modelo_colores as ProductoConModelo['modelo_colores'] & { orden?: number; variante?: string | null };
    return agrupar([
      {
        producto_id: p.id,
        modelo_id: p.modelo_id,
        marca: p.modelos.marca,
        nombre: p.modelos.nombre,
        categoria: p.modelos.categoria,
        specs: p.modelos.specs ?? [],
        color_id: p.color_id,
        color: color.nombre,
        hex: color.hex,
        imagen_path: color.imagen_path,
        color_orden: color.orden ?? 0,
        capacidad: p.capacidad,
        condicion: p.condicion,
        bateria: p.bateria,
        estado_estetico: p.estado_estetico,
        destacado: p.destacado,
        creado_en: p.creado_en,
        imagen_actualizada: color.imagen_actualizada,
        color_variante: color.variante ?? null,
      },
    ])[0];
  }

  protected img(p: ProductoConModelo) {
    return urlImagen(p.modelo_colores.imagen_path, p.modelo_colores.imagen_actualizada);
  }

  protected sub(p: ProductoConModelo): string {
    const partes: string[] = [];
    if (p.modelos.specs?.[0]) partes.push(p.modelos.specs[0]);
    if (p.modelos.specs?.[1]) partes.push(p.modelos.specs[1]);
    if (!p.modelos.activo) partes.push('Modelo inactivo');
    return partes.join(' · ') || p.modelos.categoria;
  }

  private async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const [productos, vendidos] = await Promise.all([
        this.datos.productos(),
        // si falla, la lista igual se muestra (sin el dato de vendidos)
        this.datos.vendidosPorProducto().catch(() => new Map<string, number>()),
      ]);
      this.productos.set(productos);
      this.vendidosMapa.set(vendidos);
      this.error.set('');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  protected async cambiar(p: ProductoConModelo, campo: 'visible' | 'destacado', valor: boolean): Promise<void> {
    this.productos.update((lista) => lista.map((x) => (x.id === p.id ? { ...x, [campo]: valor } : x)));
    try {
      await this.datos.cambiarProducto(p.id, { [campo]: valor });
      this.error.set('');
    } catch (e) {
      // vuelve atrás si falló
      this.productos.update((lista) => lista.map((x) => (x.id === p.id ? { ...x, [campo]: !valor } : x)));
      this.error.set((e as Error).message);
    }
  }

  protected pedirBorrado(p: ProductoConModelo): void {
    this.aBorrar.set(p);
    this.dialogo().nativeElement.showModal();
  }

  protected async borrar(): Promise<void> {
    const p = this.aBorrar();
    this.dialogo().nativeElement.close();
    if (!p) return;
    try {
      await this.datos.borrarProducto(p.id);
      this.productos.update((lista) => lista.filter((x) => x.id !== p.id));
      this.error.set('');
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
