import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminDatos } from '../admin-datos';
import { ModeloConColores } from '../../core/tipos';
import { urlImagen } from '../../core/imagenes';
import { normalizar } from '../../core/texto';
import { procesarImagen } from '../procesar-imagen';
import { CATEGORIAS } from '../../core/tipos';
import { Icono } from '../icono';
import { Paginacion, Paginador } from '../paginacion';

@Component({
  selector: 'app-admin-modelos',
  imports: [RouterLink, Icono, Paginador],
  template: `
    <div class="a-encabezado">
      <div>
        <h1>Plantillas</h1>
        <p>Modelos con sus fotos por color. Se cargan una vez y el inventario los reutiliza.</p>
      </div>
      <div class="a-encabezado__acciones">
        <label class="a-busqueda">
          <app-icono nombre="buscar" />
          <input class="a-input" type="search" placeholder="Buscar modelo" aria-label="Buscar modelo"
            [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
        </label>
        @if (pendientes().length && !optimizando()) {
          <button class="a-btn a-btn--sec" type="button" (click)="optimizar()">
            Optimizar fotos ({{ pendientes().length }})
          </button>
        }
        <a class="a-btn" routerLink="nuevo"><app-icono nombre="mas" /> Nuevo modelo</a>
      </div>
    </div>

    @if (optimizando()) {
      <p class="a-ok" role="status" style="margin-bottom:16px">
        Optimizando fotos: {{ progreso() }} de {{ totalOptimizar() }}… No cierres esta página.
      </p>
    } @else if (resultadoOptimizar()) {
      <p class="a-ok" role="status" style="margin-bottom:16px">{{ resultadoOptimizar() }}</p>
    }
    @for (e of erroresOptimizar(); track $index) {
      <p class="a-error" style="margin-bottom:8px">{{ e }}</p>
    }

    @if (!cargando()) {
      <dl class="a-numeros">
        <div><dt>Modelos</dt><dd>{{ modelos().length }}</dd></div>
        <div><dt>Activos</dt><dd>{{ activos() }}</dd></div>
        <div><dt>Colores cargados</dt><dd>{{ totalColores() }}</dd></div>
        <div><dt>Colores sin foto</dt><dd>{{ sinFoto() }}</dd></div>
      </dl>

      <div class="a-chips" role="group" aria-label="Filtrar por categoría">
        @for (c of categorias(); track c.valor) {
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
      <p class="a-vacio">No hay modelos con ese filtro.</p>
    } @else {
      <ul class="a-tabla" [style.--cols]="columnas">
        <li class="a-fila-t a-tabla__cabeza" aria-hidden="true">
          <span>Modelo</span><span>Categoría</span><span>Colores</span><span>Capacidades</span><span>Activo</span><span></span>
        </li>
        @for (m of pag.visibles(); track m.id) {
          <li class="a-fila-t a-fila-modelo" [style.--i]="$index < 14 ? $index : 14" [class.apagado]="!m.activo">
            <div class="c-prod">
              @if (foto(m); as src) {
                <img class="a-mini" [src]="src" alt="" width="48" height="48" loading="lazy" />
              } @else {
                <span class="a-mini">Sin foto</span>
              }
              <div>
                <a class="a-nombre" [routerLink]="m.id">{{ m.nombre }}</a>
                <span class="a-sub">{{ m.marca }}{{ m.activo ? '' : ' · Inactivo' }}</span>
              </div>
            </div>
            <div class="c-cat c-texto">{{ m.categoria }}</div>
            <div class="c-var a-variante">
              @for (c of m.modelo_colores; track c.id) {
                <span class="a-punto" [style.background]="c.hex ?? 'transparent'" [title]="c.nombre"></span>
              }
              <small>
                @if (m.modelo_colores.length) {
                  {{ m.modelo_colores.length }} {{ m.modelo_colores.length === 1 ? 'color' : 'colores' }} · {{ fotos(m) }}/{{ m.modelo_colores.length }} fotos
                } @else { Sin colores }
              </small>
            </div>
            <div class="c-stock c-texto">{{ m.capacidades.length ? m.capacidades.join(', ') : '—' }}</div>
            <div class="c-vis c-switch">
              <label>
                <input class="a-switch" type="checkbox" role="switch" [checked]="m.activo"
                  (change)="activar(m, $any($event.target).checked)" />
                {{ m.activo ? 'Activo' : 'Inactivo' }}
              </label>
            </div>
            <div class="c-acc">
              <a class="a-btn a-btn--sec a-btn--chico" [routerLink]="m.id"><app-icono nombre="editar" [tam]="14" /> Editar</a>
              <button class="a-btn a-btn--sec a-btn--chico" type="button" [attr.aria-label]="'Borrar ' + m.nombre"
                (click)="pedirBorrado(m)"><app-icono nombre="borrar" [tam]="14" /></button>
            </div>
          </li>
        }
      </ul>
      <app-paginador que="plantillas" [pagina]="pag.actual()" [total]="pag.total()" (cambio)="pag.pagina.set($event)" />
    }

    <a class="a-fab" routerLink="nuevo"><app-icono nombre="mas" /> Nuevo</a>

    <dialog #dialogo class="a-dialogo" aria-labelledby="borrar-titulo" (close)="aBorrar.set(null)">
      <h2 id="borrar-titulo">¿Borrar plantilla?</h2>
      <p>
        Se va a borrar <strong>{{ aBorrar()?.marca }} {{ aBorrar()?.nombre }}</strong> con sus colores y fotos. No se puede deshacer.
        Si tiene productos cargados no se va a poder borrar: en ese caso apagá “Activo”.
      </p>
      <div>
        <button class="a-btn a-btn--sec" type="button" (click)="dialogo.close()">Cancelar</button>
        <button class="a-btn a-btn--peligro" type="button" (click)="borrar()">Borrar</button>
      </div>
    </dialog>
  `,
})
export class ModelosLista {
  private readonly datos = inject(AdminDatos);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly modelos = signal<ModeloConColores[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal('');
  protected readonly busqueda = signal('');
  protected readonly categoria = signal('Todas');
  protected readonly aBorrar = signal<ModeloConColores | null>(null);

  // ---------- Optimizar fotos ya subidas (PNG/JPG -> WebP normalizado) ----------
  protected readonly optimizando = signal(false);
  protected readonly progreso = signal(0);
  protected readonly totalOptimizar = signal(0);
  protected readonly resultadoOptimizar = signal('');
  protected readonly erroresOptimizar = signal<string[]>([]);

  /** Colores con foto que todavía no pasó por el procesador (no es .webp) */
  protected readonly pendientes = computed(() =>
    this.modelos().flatMap((m) =>
      m.modelo_colores.filter((c) => c.imagen_path && !c.imagen_path.endsWith('.webp')).map((c) => ({ m, c })),
    ),
  );

  protected readonly columnas = 'minmax(220px, 2.2fr) 0.9fr 1.6fr 1.4fr 1fr 150px';

  protected readonly activos = computed(() => this.modelos().filter((m) => m.activo).length);
  protected readonly totalColores = computed(() => this.modelos().reduce((n, m) => n + m.modelo_colores.length, 0));
  protected readonly sinFoto = computed(() =>
    this.modelos().reduce((n, m) => n + m.modelo_colores.filter((c) => !c.imagen_path).length, 0),
  );

  protected readonly categorias = computed(() => {
    const presentes = new Set(this.modelos().map((m) => m.categoria));
    const orden = [
      ...CATEGORIAS.filter((c) => presentes.has(c)),
      ...[...presentes].filter((c) => !(CATEGORIAS as readonly string[]).includes(c)).sort(),
    ];
    return [
      { valor: 'Todas', cantidad: this.modelos().length },
      ...orden.map((c) => ({ valor: c, cantidad: this.modelos().filter((m) => m.categoria === c).length })),
    ];
  });

  protected readonly filtrados = computed(() => {
    const q = normalizar(this.busqueda());
    const cat = this.categoria();
    return this.modelos().filter(
      (m) => (cat === 'Todas' || m.categoria === cat) && (!q || normalizar(`${m.marca} ${m.nombre} ${m.categoria}`).includes(q)),
    );
  });
  /** De a 15 por página; vuelve a la 1 al cambiar búsqueda o categoría */
  protected readonly pag = new Paginacion(this.filtrados, () => [this.busqueda(), this.categoria()]);

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    try {
      this.modelos.set(await this.datos.modelos());
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  protected foto(m: ModeloConColores) {
    const c = m.modelo_colores.find((x) => x.imagen_path);
    return urlImagen(c?.imagen_path, c?.imagen_actualizada);
  }

  protected fotos(m: ModeloConColores): number {
    return m.modelo_colores.filter((c) => c.imagen_path).length;
  }

  protected async optimizar(): Promise<void> {
    const lista = this.pendientes();
    this.optimizando.set(true);
    this.progreso.set(0);
    this.totalOptimizar.set(lista.length);
    this.resultadoOptimizar.set('');
    this.erroresOptimizar.set([]);
    let ok = 0;

    for (const { m, c } of lista) {
      this.progreso.update((n) => n + 1);
      try {
        const r = await fetch(urlImagen(c.imagen_path, c.imagen_actualizada)!, { cache: 'no-store' });
        if (!r.ok) throw new Error(`no se pudo descargar (HTTP ${r.status})`);
        const { blob } = await procesarImagen(await r.blob());
        const viejo = c.imagen_path!;
        const nuevo = await this.datos.subirImagen(m.marca, m.nombre, c.nombre, blob, c.variante);
        const version = await this.datos.actualizarFotoColor(c.id, nuevo);
        if (viejo !== nuevo) await this.datos.borrarImagen(viejo).catch(() => {});
        this.modelos.update((l) =>
          l.map((x) =>
            x.id !== m.id
              ? x
              : { ...x, modelo_colores: x.modelo_colores.map((y) => (y.id === c.id ? { ...y, imagen_path: nuevo, imagen_actualizada: version } : y)) },
          ),
        );
        ok++;
      } catch (e) {
        this.erroresOptimizar.update((l) => [...l, `${m.nombre} · ${c.nombre}: ${(e as Error).message}`]);
      }
    }

    this.optimizando.set(false);
    this.resultadoOptimizar.set(`Listo: ${ok} ${ok === 1 ? 'foto convertida' : 'fotos convertidas'} a WebP y normalizadas.`);
  }

  protected async activar(m: ModeloConColores, activo: boolean): Promise<void> {
    this.modelos.update((l) => l.map((x) => (x.id === m.id ? { ...x, activo } : x)));
    try {
      await this.datos.activarModelo(m.id, activo);
      this.error.set('');
    } catch (e) {
      this.modelos.update((l) => l.map((x) => (x.id === m.id ? { ...x, activo: !activo } : x)));
      this.error.set((e as Error).message);
    }
  }

  protected pedirBorrado(m: ModeloConColores): void {
    this.aBorrar.set(m);
    this.dialogo().nativeElement.showModal();
  }

  protected async borrar(): Promise<void> {
    const m = this.aBorrar();
    this.dialogo().nativeElement.close();
    if (!m) return;
    try {
      await this.datos.borrarModelo(m);
      this.modelos.update((l) => l.filter((x) => x.id !== m.id));
      this.error.set('');
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
