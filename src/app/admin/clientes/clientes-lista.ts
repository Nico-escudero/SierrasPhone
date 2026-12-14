import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Cliente } from '../../core/tipos';
import { normalizar } from '../../core/texto';
import { GestionDatos } from '../gestion-datos';
import { Icono } from '../icono';
import { ClienteForm } from './cliente-form';
import { OrdenCol, OrdenTabla } from '../orden-tabla';

const COLUMNAS = 'minmax(200px, 2fr) 1fr 1.2fr 1.2fr 0.9fr 150px';

/** Busca por nombre, apellido o DNI (con o sin puntos) */
export function filtrarClientes(lista: Cliente[], texto: string): Cliente[] {
  const terminos = normalizar(texto).split(/\s+/).filter(Boolean);
  if (!terminos.length) return lista;
  return lista.filter((c) => {
    const nombre = normalizar(c.nombre);
    return terminos.every((t) => {
      const digitos = t.replace(/\./g, '');
      return nombre.includes(t) || (/^\d+$/.test(digitos) && c.dni.includes(digitos));
    });
  });
}

@Component({
  selector: 'app-admin-clientes',
  imports: [Icono, ClienteForm, DatePipe, OrdenCol],
  template: `
    <div class="a-encabezado">
      <div>
        <h1>Clientes</h1>
        <p>Datos de contacto de quienes compran en el local.</p>
      </div>
      <div class="a-encabezado__acciones">
        <label class="a-busqueda">
          <app-icono nombre="buscar" />
          <input class="a-input" type="search" placeholder="Nombre, apellido o DNI" aria-label="Buscar por nombre, apellido o DNI"
            [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
        </label>
        <button class="a-btn" type="button" (click)="abrir(null)"><app-icono nombre="mas" /> Nuevo cliente</button>
      </div>
    </div>

    @if (error()) {
      <p class="a-error" role="alert" style="margin-bottom:14px">{{ error() }}</p>
    }

    @if (cargando()) {
      <p class="a-vacio" role="status">Cargando…</p>
    } @else if (filtrados().length === 0) {
      <p class="a-vacio">
        @if (clientes().length === 0) { Todavía no hay clientes. Cargá el primero con “Nuevo cliente”. }
        @else { Ningún cliente coincide con “{{ busqueda() }}”. }
      </p>
    } @else {
      <p class="a-ayuda">{{ filtrados().length }} de {{ clientes().length }} clientes</p>
      <ul class="a-tabla" [style.--cols]="columnas">
        <li class="a-fila-t a-tabla__cabeza">
          <app-orden-col [orden]="orden" clave="cliente" etiqueta="Cliente" /><span>DNI</span><span>Celular</span><span>Instagram</span><span>Alta</span><span></span>
        </li>
        @for (c of ordenados(); track c.id) {
          <li class="a-fila-t a-fila-cliente">
            <div class="c-prod">
              <span class="a-avatar" aria-hidden="true">{{ inicial(c.nombre) }}</span>
              <div><strong class="a-nombre">{{ c.nombre }}</strong></div>
            </div>
            <div class="c-texto c-dni"><span class="a-etiqueta-m">DNI</span> {{ dniConPuntos(c.dni) }}</div>
            <div class="c-texto c-cel">
              @if (c.celular) {
                <a [href]="'https://wa.me/' + whatsapp(c.celular)" target="_blank" rel="noopener">{{ c.celular }}</a>
              } @else { <span class="a-sub">Sin celular</span> }
            </div>
            <div class="c-texto c-ig">
              @if (c.instagram) {
                <a [href]="'https://instagram.com/' + c.instagram" target="_blank" rel="noopener">&#64;{{ c.instagram }}</a>
              } @else { <span class="a-sub">—</span> }
            </div>
            <div class="c-texto c-alta a-sub">{{ c.creado_en | date: 'dd/MM/yyyy' }}</div>
            <div class="c-acc">
              <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="abrir(c)">
                <app-icono nombre="editar" [tam]="14" /> Editar
              </button>
              <button class="a-btn a-btn--sec a-btn--chico" type="button" [attr.aria-label]="'Borrar ' + c.nombre"
                (click)="pedirBorrado(c)"><app-icono nombre="borrar" [tam]="14" /></button>
            </div>
          </li>
        }
      </ul>
    }

    <button class="a-fab" type="button" (click)="abrir(null)"><app-icono nombre="mas" /> Nuevo</button>

    <dialog #dialogo class="a-dialogo a-dialogo--form" aria-labelledby="cliente-titulo" (close)="abierto.set(false)">
      <div class="a-dialogo__cabeza">
        <h2 id="cliente-titulo">{{ editando() ? 'Editar cliente' : 'Nuevo cliente' }}</h2>
        <button class="a-icono-btn" type="button" aria-label="Cerrar" (click)="dialogo.close()"><app-icono nombre="cerrar" /></button>
      </div>
      @if (abierto()) {
        <app-cliente-form [cliente]="editando()" [sugerido]="editando() ? '' : busqueda()"
          (guardado)="guardado($event)" (cancelar)="dialogo.close()" />
      }
    </dialog>

    <dialog #dialogoBorrar class="a-dialogo" aria-labelledby="borrar-titulo" (close)="aBorrar.set(null)">
      <h2 id="borrar-titulo">¿Borrar cliente?</h2>
      <p>
        Se va a borrar <strong>{{ aBorrar()?.nombre }}</strong>. No se puede deshacer.
        Si tiene ventas o reservas registradas no se va a poder borrar.
      </p>
      <div>
        <button class="a-btn a-btn--sec" type="button" (click)="dialogoBorrar.close()">Cancelar</button>
        <button class="a-btn a-btn--peligro" type="button" (click)="borrar()">Borrar</button>
      </div>
    </dialog>
  `,
})
export class ClientesLista {
  private readonly datos = inject(GestionDatos);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly dialogoBorrar = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoBorrar');

  protected readonly columnas = COLUMNAS;
  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal('');
  protected readonly busqueda = signal('');
  protected readonly abierto = signal(false);
  protected readonly editando = signal<Cliente | null>(null);
  protected readonly aBorrar = signal<Cliente | null>(null);

  protected readonly filtrados = computed(() => filtrarClientes(this.clientes(), this.busqueda()));

  /** Orden por columna (cabecera de la tabla) */
  protected readonly orden = new OrdenTabla<Cliente>({
    cliente: (c) => c.nombre,
  });
  protected readonly ordenados = computed(() => this.orden.aplicar(this.filtrados()));

  constructor() {
    this.cargar();
  }

  private async cargar(): Promise<void> {
    try {
      this.clientes.set(await this.datos.clientes());
      this.error.set('');
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  protected abrir(c: Cliente | null): void {
    this.editando.set(c);
    this.abierto.set(true);
    this.dialogo().nativeElement.showModal();
  }

  protected guardado(c: Cliente): void {
    this.clientes.update((l) => {
      const resto = l.filter((x) => x.id !== c.id);
      return [...resto, c].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    });
    this.dialogo().nativeElement.close();
  }

  protected pedirBorrado(c: Cliente): void {
    this.aBorrar.set(c);
    this.dialogoBorrar().nativeElement.showModal();
  }

  protected async borrar(): Promise<void> {
    const c = this.aBorrar();
    this.dialogoBorrar().nativeElement.close();
    if (!c) return;
    try {
      await this.datos.borrarCliente(c.id);
      this.clientes.update((l) => l.filter((x) => x.id !== c.id));
      this.error.set('');
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  protected inicial(nombre: string): string {
    return nombre.trim().charAt(0).toUpperCase();
  }

  protected dniConPuntos(dni: string): string {
    return dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  /** wa.me necesita el número con código de país; si no lo tiene se asume Argentina (54 9) */
  protected whatsapp(cel: string): string {
    const d = cel.replace(/\D/g, '');
    return d.startsWith('54') ? d : `549${d.replace(/^0/, '')}`;
  }
}
