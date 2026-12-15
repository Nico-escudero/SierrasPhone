import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Cliente, Moneda, Reserva } from '../../core/tipos';
import { normalizar } from '../../core/texto';
import { GestionDatos, ReservaEditable } from '../gestion-datos';
import { ClienteForm } from '../clientes/cliente-form';
import { filtrarClientes } from '../clientes/clientes-lista';
import { Icono } from '../icono';
import { aLocalDia, aLocalInput, dinero } from './ventas-util';

const CLAVE_OCULTA = 'sp-reservas-oculta';
const DIA = 86400000;

/** Días enteros (calendario local) entre hoy y la fecha: 0 = hoy, 1 = mañana, -1 = ayer */
function diasHasta(fecha: Date, ahora: number): number {
  const a = new Date(fecha);
  a.setHours(0, 0, 0, 0);
  const b = new Date(ahora);
  b.setHours(0, 0, 0, 0);
  return Math.round((a.getTime() - b.getTime()) / DIA);
}

/** Cuenta regresiva por días (las reservas no tienen hora): "Hoy" / "Mañana" / "En 3 días" / "Hace 2 días" */
export function cuentaRegresiva(fecha: Date, ahora: number): string {
  const dias = diasHasta(fecha, ahora);
  if (dias === 0) return 'Hoy';
  if (dias === 1) return 'Mañana';
  if (dias === -1) return 'Ayer';
  return dias > 0 ? `En ${dias} días` : `Hace ${-dias} días`;
}

function csv(valor: unknown): string {
  const t = valor === null || valor === undefined ? '' : String(valor);
  return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

@Component({
  selector: 'app-reservas',
  imports: [Icono, NgTemplateOutlet, ClienteForm],
  template: `
    <section class="a-tarjeta a-reservas" aria-labelledby="reservas-titulo">
      <div class="a-reservas__cabeza">
        <h2 id="reservas-titulo">
          <app-icono nombre="rayo" [tam]="16" /> Reservas
          <span class="a-stat__ayuda" tabindex="0" role="img" aria-label="Ayuda"
            title="Ayuda memoria del local: señas, equipos apartados, pedidos y entregas. Solo las ve el staff.">
            <app-icono nombre="ayuda" [tam]="13" /></span>
          @if (proximas().length) { <b class="a-contador">{{ proximas().length }}</b> }
        </h2>
        <div class="a-reservas__herr">
          <button class="a-btn a-btn--chico" type="button" (click)="abrir()">
            <app-icono nombre="mas" [tam]="14" /> Nueva reserva
          </button>
          <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="exportar()" [disabled]="!reservas().length">
            <app-icono nombre="descargar" [tam]="14" /> Exportar
          </button>
          <button class="a-icono-btn" type="button" (click)="alternarOculta()"
            [attr.aria-label]="oculta() ? 'Mostrar reservas' : 'Ocultar reservas'" [attr.aria-expanded]="!oculta()">
            <app-icono [nombre]="oculta() ? 'ojo-tachado' : 'ojo'" />
          </button>
        </div>
      </div>

      @if (!oculta()) {
        <label class="a-busqueda a-busqueda--ancha">
          <app-icono nombre="buscar" />
          <input class="a-input" type="search" placeholder="Buscar cliente, equipo, IMEI, nota, etiqueta…" aria-label="Buscar reserva"
            [value]="busqueda()" (input)="busqueda.set($any($event.target).value)" />
        </label>

        @if (error()) { <p class="a-error" role="alert">{{ error() }}</p> }

        @if (cargando()) {
          <p class="a-ayuda" role="status">Cargando…</p>
        } @else if (!reservas().length) {
          <p class="a-vacio a-vacio--chico">No hay reservas. Anotá señas, equipos apartados o entregas con “Nueva reserva”.</p>
        } @else {
          @if (!grupos().length && !pasadas().length) {
            <p class="a-ayuda">No hay reservas con esa búsqueda.</p>
          }
          @if (grupos().length) {
            <div class="a-reservas__pista" role="region" aria-label="Próximas reservas" tabindex="0">
              @for (g of grupos(); track g.dia) {
                <div class="a-reservas__grupo">
                  <h3 class="a-reservas__dia">{{ g.titulo }}</h3>
                  <ul class="a-reservas__lista">
                    @for (r of g.items; track r.id) {
                      <ng-container [ngTemplateOutlet]="tarjeta" [ngTemplateOutletContext]="{ $implicit: r }" />
                    }
                  </ul>
                </div>
              }
            </div>
          }

          @if (pasadas().length) {
            <button class="a-reservas__pasadas" type="button" (click)="verPasadas.set(!verPasadas())" [attr.aria-expanded]="verPasadas()">
              <app-icono nombre="chevron" [tam]="12" /> Pasadas y cumplidas ({{ pasadas().length }})
            </button>
            @if (verPasadas()) {
              <div class="a-reservas__pista" role="region" aria-label="Reservas pasadas y cumplidas" tabindex="0">
                <ul class="a-reservas__lista">
                  @for (r of pasadas(); track r.id) {
                    <ng-container [ngTemplateOutlet]="tarjeta" [ngTemplateOutletContext]="{ $implicit: r }" />
                  }
                </ul>
              </div>
            }
          }
        }

        <ul class="a-reservas__leyenda" aria-label="Referencias">
          <li><span class="a-reservas__chip">Borrador</span> Reservas en borrador</li>
          <li><span class="a-punto a-punto--vivo"></span> Próximas</li>
          <li><span class="a-punto"></span> Pasadas — tocá para expandir</li>
        </ul>
      }
    </section>

    <ng-template #tarjeta let-r>
      @let pasada = esPasada(r);
      <li class="a-reserva" [class.a-reserva--pasada]="pasada" [class.a-reserva--cumplida]="r.estado === 'cumplida'"
        [class.a-reserva--borrador]="r.borrador">
        <div class="a-reserva__arriba">
          <time class="a-reserva__hora" [attr.datetime]="r.fecha" [title]="'Llega el ' + llegadaLarga(r)">{{ llegada(r) }}</time>
          @if (r.borrador) { <span class="a-reservas__chip">Borrador</span> }
          @if (r.estado === 'cumplida') { <span class="a-pastilla a-pastilla--usado">Cumplida</span> }
        </div>
        <strong class="a-reserva__titulo">{{ r.titulo }}</strong>
        <div class="a-reserva__meta">
          <span class="a-reserva__cuenta"><app-icono nombre="reloj" [tam]="12" /> {{ regresiva(r) }}</span>
          @if (r.sena) { <span class="a-reserva__sena">Seña {{ dinero(r.sena, r.sena_moneda) }}</span> }
          @if (r.etiqueta) { <span class="a-reserva__etiqueta">{{ r.etiqueta }}</span> }
        </div>
        @if (nombreCliente(r); as c) { <p class="a-reserva__cliente"><app-icono nombre="persona" [tam]="12" /> {{ c }}</p> }
        @if (r.descripcion) { <p class="a-reserva__desc">{{ r.descripcion }}</p> }

        @if (confirmando() === r.id) {
          <div class="a-reserva__confirmar" role="group" aria-label="Confirmar borrado">
            <span>¿Borrar?</span>
            <button class="a-btn a-btn--sec a-btn--chico" type="button" (click)="confirmando.set(null)">No</button>
            <button class="a-btn a-btn--peligro a-btn--chico" type="button" (click)="borrar(r)">Sí, borrar</button>
          </div>
        } @else {
          <div class="a-reserva__acciones">
            <button type="button" class="a-reserva__accion a-reserva__accion--editar" (click)="abrir(r)" [attr.aria-label]="'Editar ' + r.titulo" title="Editar">
              <app-icono nombre="editar" [tam]="14" /></button>
            @if (r.estado === 'pendiente') {
              <button type="button" class="a-reserva__accion a-reserva__accion--ok" (click)="cumplir(r, true)" [attr.aria-label]="'Marcar cumplida: ' + r.titulo" title="Marcar cumplida">
                <app-icono nombre="check" [tam]="14" /></button>
            } @else {
              <button type="button" class="a-reserva__accion" (click)="cumplir(r, false)" [attr.aria-label]="'Volver a pendiente: ' + r.titulo" title="Volver a pendiente">
                <app-icono nombre="volver" [tam]="14" /></button>
            }
            <button type="button" class="a-reserva__accion" (click)="posponer(r)" [attr.aria-label]="'Pasar a mañana: ' + r.titulo" title="Posponer 1 día">
              <app-icono nombre="reloj" [tam]="14" /></button>
            <button type="button" class="a-reserva__accion a-reserva__accion--borrar" (click)="confirmando.set(r.id)" [attr.aria-label]="'Borrar ' + r.titulo" title="Borrar">
              <app-icono nombre="borrar" [tam]="14" /></button>
          </div>
        }
      </li>
    </ng-template>

    <!-- Alta / edición -->
    <dialog #dialogo class="a-dialogo a-dialogo--form" aria-labelledby="reserva-form-titulo" (close)="editando.set(null)">
      <div class="a-dialogo__cabeza">
        <h2 id="reserva-form-titulo">{{ editando()?.id ? 'Editar reserva' : conSena() ? 'Pago adelantado' : 'Nueva reserva' }}</h2>
        <button class="a-icono-btn" type="button" aria-label="Cerrar" (click)="dialogo.close()"><app-icono nombre="cerrar" /></button>
      </div>
      <form class="a-reserva-form" (submit)="$event.preventDefault(); guardar()" novalidate>
        <label class="a-campo">
          Título *
          <input class="a-input" type="text" maxlength="80" placeholder="Ej: Juan Pérez · iPhone 15 apartado" [value]="titulo()"
            (input)="titulo.set($any($event.target).value)" required />
        </label>
        <div class="a-fila">
          <label class="a-campo">
            Fecha de llegada *
            <input class="a-input" type="date" aria-describedby="reserva-llegada-ayuda" [value]="fecha()"
              (input)="fecha.set($any($event.target).value)" required />
            <span id="reserva-llegada-ayuda" class="a-ayuda">Día en que llega el producto reservado.</span>
          </label>
          <div class="a-campo">
            <span id="reserva-cliente-titulo">Cliente</span>
            @if (cliente(); as c) {
              <div class="a-cliente-elegido">
                <div class="a-cliente-elegido__datos">
                  <strong>{{ c.nombre }}</strong>
                  <span>DNI {{ c.dni }}{{ c.celular ? ' · ' + c.celular : '' }}</span>
                </div>
                <button class="a-btn a-btn--chico a-cliente-elegido__cambiar" type="button" (click)="clienteId.set(null)"
                  [attr.aria-label]="'Cambiar cliente (' + c.nombre + ')'">Cambiar</button>
              </div>
            } @else {
              <div class="a-buscador">
                <input class="a-input" type="search" autocomplete="off" placeholder="Buscar por nombre o DNI…"
                  aria-labelledby="reserva-cliente-titulo" role="combobox" aria-controls="sug-clientes-reserva" aria-autocomplete="list"
                  [attr.aria-expanded]="clienteAbierto() && sugClientes().length > 0"
                  [value]="busquedaCliente()" (input)="busquedaCliente.set($any($event.target).value); clienteAbierto.set(true)"
                  (keydown.enter)="$event.preventDefault(); sugClientes()[0] && elegirCliente(sugClientes()[0])"
                  (focus)="clienteAbierto.set(true)" (blur)="cerrarClientes()" />
                @if (clienteAbierto() && sugClientes().length) {
                  <ul id="sug-clientes-reserva" class="a-sugerencias" role="listbox" aria-label="Clientes">
                    @for (c of sugClientes(); track c.id) {
                      <li role="option" aria-selected="false" (mousedown)="$event.preventDefault(); elegirCliente(c)">
                        <span>{{ c.nombre }}</span><small>DNI {{ c.dni }}</small>
                      </li>
                    }
                  </ul>
                }
              </div>
              <span class="a-ayuda">
                @if (busquedaCliente().trim() && !sugClientes().length) { No hay clientes con ese dato. }
                <button class="a-btn a-btn--texto a-btn--chico" type="button" (click)="abrirNuevoCliente()"><app-icono nombre="mas" [tam]="14" /> Cargar cliente nuevo</button>
              </span>
            }
          </div>
        </div>
        <label class="a-campo">
          Detalle
          <textarea class="a-input" placeholder="Equipo, IMEI, qué hay que preparar…" [value]="descripcion()"
            (input)="descripcion.set($any($event.target).value)"></textarea>
        </label>
        <div class="a-fila">
          <label class="a-campo">
            Etiqueta
            <input class="a-input" type="text" maxlength="30" placeholder="Ej: entrega, pedido, service" [value]="etiqueta()"
              (input)="etiqueta.set($any($event.target).value)" />
          </label>
          <div class="a-campo">
            <label for="reserva-sena">Seña / pago adelantado</label>
            <div class="a-precio">
              <input id="reserva-sena" class="a-input" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0,00"
                [value]="sena() ?? ''" (input)="sena.set(numero($any($event.target).value))" />
              <div class="a-opciones a-opciones--moneda" role="group" aria-label="Moneda de la seña">
                <button type="button" [attr.aria-pressed]="senaMoneda() === 'USD'" (click)="senaMoneda.set('USD')">US$</button>
                <button type="button" [attr.aria-pressed]="senaMoneda() === 'ARS'" (click)="senaMoneda.set('ARS')">$ ARS</button>
              </div>
            </div>
          </div>
        </div>
        <div class="a-interruptores">
          <label><input class="a-switch" type="checkbox" role="switch" [checked]="borrador()"
            (change)="borrador.set($any($event.target).checked)" /> Borrador (todavía no confirmada)</label>
        </div>
        @if (errorForm()) { <p class="a-error" role="alert">{{ errorForm() }}</p> }
        <div class="a-cliente-form__acciones">
          <button class="a-btn a-btn--sec" type="button" (click)="dialogo.close()">Cancelar</button>
          <button class="a-btn" type="submit" [disabled]="guardando()">{{ guardando() ? 'Guardando…' : 'Guardar' }}</button>
        </div>
      </form>
    </dialog>

    <!-- Cliente nuevo: pop up encima de la reserva (fuera de su <form>: el de cliente tiene el suyo) -->
    <dialog #dialogoCliente class="a-dialogo a-dialogo--form" aria-labelledby="reserva-nuevo-cliente" (close)="nuevoCliente.set(false)">
      <div class="a-dialogo__cabeza">
        <h2 id="reserva-nuevo-cliente">Nuevo cliente</h2>
        <button class="a-icono-btn" type="button" aria-label="Cerrar" (click)="dialogoCliente.close()"><app-icono nombre="cerrar" /></button>
      </div>
      @if (nuevoCliente()) {
        <app-cliente-form [sugerido]="busquedaCliente()" (guardado)="clienteCreado($event)" (cancelar)="dialogoCliente.close()" />
      }
    </dialog>
  `,
})
export class Reservas {
  private readonly datos = inject(GestionDatos);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly dialogoCliente = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoCliente');

  protected readonly dinero = dinero;
  protected readonly reservas = signal<Reserva[]>([]);
  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal('');
  protected readonly busqueda = signal('');
  protected readonly verPasadas = signal(false);
  protected readonly confirmando = signal<string | null>(null);
  protected readonly oculta = signal(this.leerOculta());
  /** Reloj para las cuentas regresivas (se actualiza cada 30 s) */
  protected readonly ahora = signal(Date.now());

  // Formulario
  protected readonly editando = signal<Partial<Reserva> | null>(null);
  protected readonly conSena = signal(false);
  protected readonly titulo = signal('');
  protected readonly fecha = signal('');
  protected readonly clienteId = signal<string | null>(null);
  /** Buscador de cliente: los resultados aparecen recién al escribir */
  protected readonly busquedaCliente = signal('');
  protected readonly clienteAbierto = signal(false);
  protected readonly nuevoCliente = signal(false);
  protected readonly descripcion = signal('');
  protected readonly etiqueta = signal('');
  protected readonly sena = signal<number | null>(null);
  protected readonly senaMoneda = signal<Moneda>('USD');
  protected readonly borrador = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errorForm = signal('');

  private readonly clientesPorId = computed(() => new Map(this.clientes().map((c) => [c.id, c])));
  protected readonly cliente = computed(() => (this.clienteId() ? (this.clientesPorId().get(this.clienteId()!) ?? null) : null));
  protected readonly sugClientes = computed(() =>
    this.busquedaCliente().trim() ? filtrarClientes(this.clientes(), this.busquedaCliente()).slice(0, 8) : [],
  );

  private readonly filtradas = computed(() => {
    const terminos = normalizar(this.busqueda()).split(/\s+/).filter(Boolean);
    if (!terminos.length) return this.reservas();
    return this.reservas().filter((r) => {
      const c = r.cliente_id ? this.clientesPorId().get(r.cliente_id) : null;
      const texto = normalizar([r.titulo, r.descripcion, r.etiqueta, c?.nombre, c?.dni].join(' '));
      return terminos.every((t) => texto.includes(t));
    });
  });

  /** Pendientes que todavía no pasaron (o de hoy) */
  protected readonly proximas = computed(() => this.filtradas().filter((r) => !this.esPasada(r)));
  protected readonly pasadas = computed(() =>
    this.filtradas()
      .filter((r) => this.esPasada(r))
      .sort((a, b) => b.fecha.localeCompare(a.fecha)),
  );

  protected readonly grupos = computed(() => {
    const fmt = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
    const hoy = new Date(this.ahora());
    hoy.setHours(0, 0, 0, 0);
    const mapa = new Map<string, Reserva[]>();
    for (const r of this.proximas()) {
      const d = new Date(r.fecha);
      const dia = aLocalInput(d).slice(0, 10);
      mapa.set(dia, [...(mapa.get(dia) ?? []), r]);
    }
    return [...mapa]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dia, items]) => {
        const d = new Date(`${dia}T00:00`);
        const dif = Math.round((d.getTime() - hoy.getTime()) / DIA);
        const base = fmt.format(d);
        const titulo = dif === 0 ? `Hoy · ${base}` : dif === 1 ? `Mañana · ${base}` : base;
        return { dia, titulo: titulo.charAt(0).toUpperCase() + titulo.slice(1), items };
      });
  });

  constructor() {
    this.cargar();
    const reloj = setInterval(() => this.ahora.set(Date.now()), 30000);
    inject(DestroyRef).onDestroy(() => clearInterval(reloj));
  }

  private async cargar(): Promise<void> {
    try {
      const [reservas, clientes] = await Promise.all([this.datos.reservas(), this.datos.clientes()]);
      this.reservas.set(reservas);
      this.clientes.set(clientes);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  private leerOculta(): boolean {
    try {
      return localStorage.getItem(CLAVE_OCULTA) === '1';
    } catch {
      return false;
    }
  }

  protected alternarOculta(): void {
    this.oculta.set(!this.oculta());
    try {
      localStorage.setItem(CLAVE_OCULTA, this.oculta() ? '1' : '0');
    } catch {
      /* sin localStorage */
    }
  }

  /** Pasada = cumplida, o pendiente cuyo día de llegada ya pasó (el día de llegada sigue siendo próxima) */
  protected esPasada(r: Reserva): boolean {
    return r.estado === 'cumplida' || diasHasta(new Date(r.fecha), this.ahora()) < 0;
  }

  /** Fecha de llegada del producto para la tarjeta: "Llega mié 16/12" */
  protected llegada(r: Reserva): string {
    const d = new Date(r.fecha);
    const dia = d.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');
    const fecha = d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });
    return `Llega ${dia} ${fecha}`;
  }

  protected llegadaLarga(r: Reserva): string {
    return new Date(r.fecha).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  protected regresiva(r: Reserva): string {
    return cuentaRegresiva(new Date(r.fecha), this.ahora());
  }

  protected nombreCliente(r: Reserva): string | null {
    if (!r.cliente_id) return null;
    const c = this.clientesPorId().get(r.cliente_id);
    return c ? `${c.nombre}${c.celular ? ' · ' + c.celular : ''}` : null;
  }

  protected numero(valor: string): number | null {
    if (valor === '') return null;
    const n = Math.round(Number(valor) * 100) / 100;
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  /** Abre el formulario: sin reserva = nueva; conSena = "Pago adelantado" */
  abrir(r: Reserva | null = null, conSena = false): void {
    if (this.oculta()) this.alternarOculta();
    this.conSena.set(conSena);
    this.editando.set(r ?? {});
    const manana = new Date(Date.now() + DIA);
    this.titulo.set(r?.titulo ?? '');
    this.fecha.set(aLocalDia(r ? new Date(r.fecha) : manana));
    this.clienteId.set(r?.cliente_id ?? null);
    this.busquedaCliente.set('');
    this.clienteAbierto.set(false);
    this.descripcion.set(r?.descripcion ?? '');
    this.etiqueta.set(r?.etiqueta ?? (conSena ? 'seña' : ''));
    this.sena.set(r?.sena === null || r?.sena === undefined ? null : Number(r.sena));
    this.senaMoneda.set(r?.sena_moneda ?? 'USD');
    this.borrador.set(r?.borrador ?? false);
    this.errorForm.set('');
    this.dialogo().nativeElement.showModal();
  }

  protected elegirCliente(c: Cliente): void {
    this.clienteId.set(c.id);
    this.busquedaCliente.set('');
    this.clienteAbierto.set(false);
  }

  protected cerrarClientes(): void {
    setTimeout(() => this.clienteAbierto.set(false), 120);
  }

  /** Abre el pop up de cliente nuevo (precarga lo que se buscó: DNI o nombre) */
  protected abrirNuevoCliente(): void {
    this.clienteAbierto.set(false);
    this.nuevoCliente.set(true);
    this.dialogoCliente().nativeElement.showModal();
  }

  protected clienteCreado(c: Cliente): void {
    this.clientes.update((l) => [...l, c]);
    this.elegirCliente(c);
    this.dialogoCliente().nativeElement.close();
  }

  protected async guardar(): Promise<void> {
    const titulo = this.titulo().trim();
    if (!titulo) return this.errorForm.set('Poné un título (cliente o equipo).');
    // solo día: se guarda al mediodía local para que ningún huso horario lo corra de fecha
    const fecha = new Date(`${this.fecha()}T12:00`);
    if (!this.fecha() || Number.isNaN(fecha.getTime())) return this.errorForm.set('Elegí la fecha de llegada del producto.');
    if (this.conSena() && !this.sena()) return this.errorForm.set('Cargá el monto del pago adelantado.');
    const datos: ReservaEditable = {
      titulo,
      fecha: fecha.toISOString(),
      cliente_id: this.clienteId(),
      descripcion: this.descripcion().trim() || null,
      etiqueta: this.etiqueta().trim() || null,
      sena: this.sena() || null,
      sena_moneda: this.senaMoneda(),
      borrador: this.borrador(),
      estado: (this.editando()?.estado as Reserva['estado']) ?? 'pendiente',
    };
    this.guardando.set(true);
    this.errorForm.set('');
    try {
      const id = this.editando()?.id ?? null;
      const guardada = await this.datos.guardarReserva(id, datos);
      this.reemplazar(guardada, !id);
      this.dialogo().nativeElement.close();
    } catch (e) {
      this.errorForm.set((e as Error).message);
    } finally {
      this.guardando.set(false);
    }
  }

  private reemplazar(r: Reserva, nueva = false): void {
    this.reservas.update((l) => (nueva ? [...l, r] : l.map((x) => (x.id === r.id ? r : x))).sort((a, b) => a.fecha.localeCompare(b.fecha)));
  }

  private async cambiar(r: Reserva, cambios: Partial<ReservaEditable>): Promise<void> {
    this.error.set('');
    try {
      this.reemplazar(await this.datos.guardarReserva(r.id, cambios));
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  protected cumplir(r: Reserva, hecho: boolean): void {
    this.cambiar(r, { estado: hecho ? 'cumplida' : 'pendiente' });
  }

  /** Pasa la reserva a mañana (si ya pasó) o un día más adelante */
  protected posponer(r: Reserva): void {
    const d = new Date(r.fecha);
    const base = new Date(Math.max(d.getTime(), this.ahora()));
    base.setHours(12, 0, 0, 0);
    this.cambiar(r, { fecha: new Date(base.getTime() + DIA).toISOString(), estado: 'pendiente' });
  }

  protected async borrar(r: Reserva): Promise<void> {
    this.confirmando.set(null);
    this.error.set('');
    try {
      await this.datos.borrarReserva(r.id);
      this.reservas.update((l) => l.filter((x) => x.id !== r.id));
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  /** CSV para Excel (separado por ; y con BOM para que respete los acentos) */
  protected exportar(): void {
    const filas = [
      ['Llega el', 'Título', 'Cliente', 'DNI', 'Detalle', 'Etiqueta', 'Seña', 'Moneda', 'Estado', 'Borrador'],
      ...this.filtradas().map((r) => {
        const d = new Date(r.fecha);
        const c = r.cliente_id ? this.clientesPorId().get(r.cliente_id) : null;
        return [
          d.toLocaleDateString('es-AR'),
          r.titulo,
          c?.nombre ?? '',
          c?.dni ?? '',
          r.descripcion ?? '',
          r.etiqueta ?? '',
          r.sena ?? '',
          r.sena ? r.sena_moneda : '',
          r.estado,
          r.borrador ? 'Sí' : 'No',
        ];
      }),
    ];
    const texto = '﻿' + filas.map((f) => f.map(csv).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `reservas-${aLocalInput(new Date()).slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
