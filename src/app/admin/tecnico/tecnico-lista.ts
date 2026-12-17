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
    } @else {
      <!-- Resumen: siempre visible, aunque no haya equipos -->
      <dl class="a-numeros">
        <div><dt>En el técnico</dt><dd>{{ enTecnico().length }}</dd></div>
        <div><dt>Hace más de {{ diasDemora }} días</dt><dd [class.a-tec-alerta]="demorados() > 0">{{ demorados() }}</dd></div>
        <div><dt>Promedio en el técnico</dt><dd>{{ enTecnico().length ? duracion(promedio()) : '—' }}</dd></div>
        <div><dt>El más antiguo se mandó</dt><dd>{{ enTecnico().length ? textoDias(masAntiguo()) : '—' }}</dd></div>
      </dl>
    }

    @if (cargando()) {
      <!-- (el "Cargando…" ya está arriba) -->
    } @else if (enTecnico().length === 0) {
      <!-- Vacío: cómo se usa el módulo -->
      <section class="a-tec-vacio" aria-labelledby="tec-vacio-titulo">
        <div class="a-tec-vacio__cabeza">
          <span class="a-tec-vacio__icono"><app-icono nombre="check" [tam]="26" /></span>
          <div>
            <h2 id="tec-vacio-titulo">Todo en orden: no hay equipos en el técnico</h2>
            <p>Cuando mandes uno a reparar, va a aparecer acá con lo que hay que hacerle y hace cuántos días que está.</p>
          </div>
          <a class="a-btn" routerLink="/admin/productos"><app-icono nombre="productos" [tam]="16" /> Ir al inventario</a>
        </div>
        <ol class="a-tec-pasos">
          <li>
            <span class="a-tec-pasos__num">1</span>
            <app-icono nombre="editar" [tam]="20" />
            <strong>Mandalo al técnico</strong>
            <p>En Inventario, editá el equipo y activá <b>“Va al técnico”</b>. Se oculta de la tienda mientras tanto.</p>
          </li>
          <li>
            <span class="a-tec-pasos__num">2</span>
            <app-icono nombre="tecnico" [tam]="20" />
            <strong>Anotá qué tiene</strong>
            <p>En las <b>notas internas</b> poné la falla y qué hay que hacerle. Es lo que se ve en esta lista.</p>
          </li>
          <li>
            <span class="a-tec-pasos__num">3</span>
            <app-icono nombre="reloj" [tam]="20" />
            <strong>Seguilo y marcá la vuelta</strong>
            <p>Acá ves cuántos días lleva. Cuando vuelve, tocá <b>“Volvió del técnico”</b> y queda otra vez a la venta.</p>
          </li>
        </ol>
      </section>
    } @else if (filtrados().length === 0) {
      <p class="a-vacio">Ningún equipo coincide con “{{ busqueda() }}”.</p>
    } @else {
      <ul class="a-tabla" [style.--cols]="columnas">
        <li class="a-fila-t a-tabla__cabeza">
          <span>Desde</span><span>Equipo</span><span>Notas internas</span><span>Se mandó</span><span></span>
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
            <div class="c-dias c-texto" [class.a-tec-alerta]="dias(p) > diasDemora"><span class="a-etiqueta-m">Se mandó</span> {{ textoDias(dias(p)) }}</div>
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

  /** Desde cuántos días se considera que un equipo está demorado */
  protected readonly diasDemora = 7;
  protected readonly demorados = computed(() => this.enTecnico().filter((p) => this.dias(p) > this.diasDemora).length);
  protected readonly masAntiguo = computed(() => (this.enTecnico()[0] ? this.dias(this.enTecnico()[0]) : 0));
  protected readonly promedio = computed(() => {
    const l = this.enTecnico();
    return l.length ? Math.round(l.reduce((s, p) => s + this.dias(p), 0) / l.length) : 0;
  });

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

  /** Días de calendario desde que se mandó (mandado ayer a la noche = 1 día, aunque no hayan pasado 24 h) */
  protected dias(p: ProductoConModelo): number {
    if (!p.tecnico_desde) return 0;
    const desde = new Date(p.tecnico_desde);
    desde.setHours(0, 0, 0, 0);
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((hoy.getTime() - desde.getTime()) / 86_400_000));
  }

  /** 0 → "Hoy", 1 → "Ayer", n → "Hace n días" */
  protected textoDias(n: number): string {
    return n === 0 ? 'Hoy' : n === 1 ? 'Ayer' : `Hace ${n} días`;
  }

  /** Para el promedio: 0 → "Menos de 1 día", 1 → "1 día", n → "n días" */
  protected duracion(n: number): string {
    return n === 0 ? 'Menos de 1 día' : n === 1 ? '1 día' : `${n} días`;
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
