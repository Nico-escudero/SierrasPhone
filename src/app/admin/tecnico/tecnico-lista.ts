import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminDatos, ProductoConModelo } from '../admin-datos';
import { normalizar } from '../../core/texto';
import { Icono } from '../icono';
import { Paginacion, Paginador } from '../paginacion';

const COLUMNAS = '96px minmax(220px, 1.4fr) minmax(240px, 2fr) 90px 210px';

/**
 * Servicio técnico: las unidades del inventario marcadas "Va al técnico" (formulario de producto),
 * con lo que dicen sus notas internas. Al volver, se marcan como "Volvió" y salen de la lista.
 */
@Component({
  selector: 'app-admin-tecnico',
  imports: [DatePipe, RouterLink, Icono, Paginador],
  template: `
    <div class="a-encabezado">
      <div>
        <h1>Servicio técnico</h1>
        <p>Equipos del inventario que están en el técnico (no se muestran en la tienda). El detalle sale de sus notas internas.</p>
      </div>
      <div class="a-encabezado__acciones">
        <label class="a-busqueda">
          <app-icono nombre="buscar" />
          <input class="a-input" type="search" placeholder="Buscar equipo, S/N o nota" aria-label="Buscar equipo, código de serie o nota"
            [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
        </label>
      </div>
    </div>

    @if (error()) {
      <p class="a-error" role="alert" style="margin-bottom:14px">{{ error() }}</p>
    }

    @if (cargando()) {
      <p class="a-vacio" role="status">Cargando…</p>
    } @else if (filtrados().length === 0) {
      <p class="a-vacio">
        @if (enTecnico().length === 0) {
          No hay equipos en el técnico. Para mandar uno, activá “Va al técnico” al cargarlo o editarlo en Inventario.
        } @else { Ningún equipo coincide con “{{ busqueda() }}”. }
      </p>
    } @else {
      <p class="a-ayuda">{{ enTecnico().length }} {{ enTecnico().length === 1 ? 'equipo' : 'equipos' }} en el técnico</p>
      <ul class="a-tabla" [style.--cols]="columnas">
        <li class="a-fila-t a-tabla__cabeza">
          <span>Desde</span><span>Equipo</span><span>Notas internas</span><span>Días</span><span></span>
        </li>
        @for (p of pag.visibles(); track p.id) {
          <li class="a-fila-t a-fila-tecnico">
            <div class="c-fecha">
              <strong>{{ p.tecnico_desde | date: 'dd/MM/yy' }}</strong>
            </div>
            <div class="c-prod">
              <div>
                <a class="a-nombre" [routerLink]="['/admin/productos', p.id]">{{ p.modelos.nombre }}{{ p.capacidad ? ' ' + p.capacidad : '' }}</a>
                <span class="a-sub">{{ p.modelo_colores.nombre }} · {{ p.condicion }}</span>
                @if (p.codigo_serie) { <span class="a-serie">S/N {{ p.codigo_serie }}</span> }
              </div>
            </div>
            <div class="c-notas">{{ p.notas || 'Sin notas' }}</div>
            <div class="c-dias c-texto"><span class="a-etiqueta-m">Hace</span> {{ dias(p) }} {{ dias(p) === 1 ? 'día' : 'días' }}</div>
            <div class="c-acc">
              <a class="a-btn a-btn--sec a-btn--chico" [routerLink]="['/admin/productos', p.id]" title="Editar notas o datos"
                [attr.aria-label]="'Editar ' + p.modelos.nombre"><app-icono nombre="editar" [tam]="14" /></a>
              <button class="a-btn a-btn--chico" type="button" [disabled]="volviendo() === p.id" (click)="volvio(p)">
                <app-icono nombre="check" [tam]="14" /> Volvió del técnico
              </button>
            </div>
          </li>
        }
      </ul>
      <app-paginador que="equipos" [pagina]="pag.actual()" [total]="pag.total()" (cambio)="pag.pagina.set($event)" />
    }
  `,
  styleUrl: './tecnico.scss',
})
export class TecnicoLista {
  private readonly datos = inject(AdminDatos);

  protected readonly columnas = COLUMNAS;
  protected readonly productos = signal<ProductoConModelo[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal('');
  protected readonly busqueda = signal('');
  protected readonly volviendo = signal<string | null>(null);

  /** Los que están en el técnico, el más antiguo primero (es el que más urge) */
  protected readonly enTecnico = computed(() =>
    this.productos()
      .filter((p) => p.en_tecnico)
      .sort((a, b) => (a.tecnico_desde ?? '').localeCompare(b.tecnico_desde ?? '')),
  );

  protected readonly filtrados = computed(() => {
    const terminos = normalizar(this.busqueda()).split(/\s+/).filter(Boolean);
    if (!terminos.length) return this.enTecnico();
    return this.enTecnico().filter((p) => {
      const texto = normalizar(`${p.modelos.nombre} ${p.capacidad ?? ''} ${p.modelo_colores.nombre} ${p.codigo_serie ?? ''} ${p.notas ?? ''}`);
      return terminos.every((t) => texto.includes(t));
    });
  });

  protected readonly pag = new Paginacion(this.filtrados, () => [this.busqueda()]);

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    try {
      this.productos.set(await this.datos.productos());
      this.error.set('');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  protected dias(p: ProductoConModelo): number {
    if (!p.tecnico_desde) return 0;
    return Math.max(0, Math.floor((Date.now() - new Date(p.tecnico_desde).getTime()) / 86_400_000));
  }

  protected async volvio(p: ProductoConModelo): Promise<void> {
    this.volviendo.set(p.id);
    try {
      await this.datos.cambiarProducto(p.id, { en_tecnico: false });
      this.productos.update((l) => l.map((x) => (x.id === p.id ? { ...x, en_tecnico: false, tecnico_desde: null } : x)));
      this.error.set('');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.volviendo.set(null);
    }
  }
}
