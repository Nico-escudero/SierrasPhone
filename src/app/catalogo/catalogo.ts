import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  PLATFORM_ID,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { urlImagen } from '../core/imagenes';
import { environment } from '../../environments/environment';
import { ProductoTienda } from '../core/tipos';
import {
  CAT_USADOS,
  ColorStock,
  Filtros,
  ORDENES,
  Orden,
  Tarjeta,
  agrupar,
  categoriasConStock,
  filtrar,
  linkWhatsapp,
  opcionesFiltro,
  ordenar,
  resumen,
} from './catalogo-logica';

type Estado = 'cargando' | 'listo' | 'error';
type ClaveFiltro = 'cat' | 'marca' | 'cap' | 'color' | 'orden' | 'q';

const ESPERA_BUSQUEDA_MS = 250;

@Component({
  selector: 'app-catalogo',
  standalone: false,
  templateUrl: './catalogo.html',
  styleUrls: ['./catalogo.scss', './catalogo-estados.scss', './catalogo-mobile.scss'],
})
export class Catalogo {
  private readonly esNavegador = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly panelFiltros = viewChild<ElementRef<HTMLElement>>('panelFiltros');
  private readonly botonFiltrar = viewChild<ElementRef<HTMLButtonElement>>('botonFiltrar');
  private readonly inicioResultados = viewChild<ElementRef<HTMLElement>>('inicioResultados');

  protected readonly ordenes = ORDENES;
  protected readonly catUsados = CAT_USADOS;
  protected readonly esqueletos = Array.from({ length: 8 }, (_, i) => i);

  protected readonly estado = signal<Estado>('cargando');
  protected readonly filas = signal<ProductoTienda[]>([]);
  protected readonly filtrosAbiertos = signal(false);
  protected readonly seleccionada = signal<Tarjeta | null>(null);

  /** Texto del buscador (inmediato). El filtro usa ?q= de la URL, que se actualiza con 250 ms de espera. */
  protected readonly textoBusqueda = signal('');
  private esperaBusqueda: ReturnType<typeof setTimeout> | null = null;

  // ---------- Filtros: la URL es la fuente de verdad ----------
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });

  protected readonly filtros = computed<Filtros>(() => {
    const p = this.params();
    const orden = p.get('orden') as Orden | null;
    return {
      q: p.get('q') ?? '',
      cat: p.get('cat'),
      marca: p.get('marca'),
      cap: p.get('cap'),
      color: p.get('color'),
      orden: orden && ORDENES.some((o) => o.valor === orden) ? orden : 'destacados',
    };
  });

  private readonly tarjetas = computed(() => agrupar(this.filas()));
  protected readonly opciones = computed(() => opcionesFiltro(this.filas()));

  protected readonly resultados = computed(() => ordenar(filtrar(this.tarjetas(), this.filtros()), this.filtros().orden));

  /** Chips: Todo, Usados y cada categoría con stock, con su cantidad (respetando búsqueda y filtros extra) */
  protected readonly chips = computed(() => {
    const base = filtrar(this.tarjetas(), this.filtros(), true);
    const chips = [{ valor: null as string | null, texto: 'Todo', cantidad: base.length }];
    const usados = base.filter((t) => t.condicion === 'Usado').length;
    if (this.tarjetas().some((t) => t.condicion === 'Usado')) {
      chips.push({ valor: CAT_USADOS, texto: 'Usados', cantidad: usados });
    }
    for (const c of categoriasConStock(this.tarjetas())) {
      chips.push({ valor: c, texto: c, cantidad: base.filter((t) => t.categoria === c).length });
    }
    return chips;
  });

  protected readonly filtrosExtraActivos = computed(() => {
    const f = this.filtros();
    return [f.marca, f.cap, f.color].filter(Boolean).length;
  });

  protected readonly hayFiltros = computed(() => {
    const f = this.filtros();
    return !!(f.q || f.cat || f.marca || f.cap || f.color);
  });

  constructor() {
    // Si la URL cambia desde afuera (atrás, link del footer), el buscador se pone al día
    effect(() => {
      const q = this.filtros().q;
      untracked(() => {
        if (!this.esperaBusqueda && q !== this.textoBusqueda()) this.textoBusqueda.set(q);
      });
    });

    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => this.esperaBusqueda && clearTimeout(this.esperaBusqueda));

    // Datos solo en el navegador (el prerender muestra las tarjetas esqueleto)
    afterNextRender(() => this.cargar());
  }

  /**
   * Lee la vista productos_tienda por la API REST de Supabase (con la publishable key, rol anon).
   * Se usa fetch directo para no sumar supabase-js al bundle inicial de la home.
   */
  protected async cargar(): Promise<void> {
    if (!this.esNavegador) return;
    this.estado.set('cargando');
    try {
      const r = await fetch(`${environment.supabaseUrl}/rest/v1/productos_tienda?select=*`, {
        headers: {
          apikey: environment.supabasePublishableKey,
          Accept: 'application/json',
        },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      this.filas.set((await r.json()) as ProductoTienda[]);
      this.estado.set('listo');
    } catch {
      this.estado.set('error');
    }
  }

  // ---------- Cambiar filtros (actualiza la URL sin mover el scroll) ----------
  private cambiarUrl(cambios: Partial<Record<ClaveFiltro, string | null>>, reemplazar = false): void {
    const queryParams: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(cambios)) queryParams[k] = v ? v : null;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: reemplazar,
      scroll: 'manual',
    });
  }

  protected buscar(texto: string): void {
    this.textoBusqueda.set(texto);
    if (this.esperaBusqueda) clearTimeout(this.esperaBusqueda);
    this.esperaBusqueda = setTimeout(() => {
      this.esperaBusqueda = null;
      // escribir no llena el historial: solo la primera letra crea una entrada nueva
      this.cambiarUrl({ q: texto.trim() || null }, !!this.filtros().q);
    }, ESPERA_BUSQUEDA_MS);
  }

  protected limpiarBusqueda(campo: HTMLInputElement): void {
    if (this.esperaBusqueda) clearTimeout(this.esperaBusqueda);
    this.esperaBusqueda = null;
    this.textoBusqueda.set('');
    this.cambiarUrl({ q: null });
    campo.focus();
  }

  protected elegirCategoria(valor: string | null): void {
    if (valor === this.filtros().cat) return;
    this.cambiarUrl({ cat: valor });
    this.volverAlInicio();
  }

  protected alternar(clave: 'marca' | 'cap' | 'color', valor: string): void {
    this.cambiarUrl({ [clave]: this.filtros()[clave] === valor ? null : valor });
  }

  protected elegirOrden(valor: string): void {
    this.cambiarUrl({ orden: valor === 'destacados' ? null : valor });
  }

  protected limpiarFiltros(): void {
    if (this.esperaBusqueda) clearTimeout(this.esperaBusqueda);
    this.esperaBusqueda = null;
    this.textoBusqueda.set('');
    this.cambiarUrl({ q: null, cat: null, marca: null, cap: null, color: null });
  }

  /** Si la barra ya está pegada arriba, sube hasta el principio de los resultados */
  private volverAlInicio(): void {
    const ancla = this.inicioResultados()?.nativeElement;
    if (!ancla) return;
    // dónde termina la barra pegada (cambia si el nav está escondido o según el ancho)
    const barraEl = ancla.parentElement?.querySelector<HTMLElement>('.barra');
    const barra = barraEl ? barraEl.getBoundingClientRect().bottom + 8 : 220;
    if (ancla.getBoundingClientRect().top < barra - 1) {
      const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const y = ancla.getBoundingClientRect().top + window.scrollY - barra;
      window.scrollTo({ top: y, behavior: reducido ? 'auto' : 'smooth' });
    }
  }

  // ---------- Panel "Filtrar" ----------
  protected abrirFiltros(): void {
    this.filtrosAbiertos.set(true);
    setTimeout(() => this.panelFiltros()?.nativeElement.focus());
  }

  protected cerrarFiltros(devolverFoco = true): void {
    if (!this.filtrosAbiertos()) return;
    this.filtrosAbiertos.set(false);
    if (devolverFoco) this.botonFiltrar()?.nativeElement.focus();
  }

  protected teclaPanel(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.stopPropagation();
      this.cerrarFiltros();
    }
  }

  // ---------- Tarjetas ----------
  protected img(path: string | null, version: string | null = null): string | null {
    return urlImagen(path, version);
  }

  protected fotoTarjeta(t: Tarjeta): ColorStock | undefined {
    // Si se filtró por color, se muestra ese color
    const color = this.filtros().color;
    const elegido = color ? t.colores.find((c) => c.nombre.toLowerCase() === color.toLowerCase()) : undefined;
    return elegido ?? t.colores.find((c) => c.imagen_path) ?? t.colores[0];
  }

  protected resumen(t: Tarjeta): string {
    return resumen(t);
  }

  protected abrir(t: Tarjeta): void {
    this.seleccionada.set(t);
  }

  protected readonly whatsappSinResultados = computed(() => {
    const q = this.filtros().q.trim();
    return linkWhatsapp(
      q
        ? `Hola SierrasPhone! Estoy buscando ${q}. ¿Lo tienen o lo pueden conseguir?`
        : 'Hola SierrasPhone! Quiero consultar por un equipo que no encontré en el catálogo.',
    );
  });
}
