import { Component, ElementRef, HostListener, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { Icono } from './icono';
import { DolarService } from './dolar';

/**
 * Calculadora del panel (solo desktop): flota al lado del menú lateral sin tapar la pantalla,
 * así se pueden mirar precios mientras se calcula.
 *   - Respeta la precedencia (× ÷ antes que + −).
 *   - % como en las calculadoras de mostrador: "1.000 + 10%" = 1.100; "200 × 15%" = 30.
 *   - US$ → $ y $ → US$ con el dólar blue del panel (o un TC escrito a mano).
 *   - Teclado: números, + − * / x %, Enter o =, Backspace, Supr (borra todo), Escape (cierra).
 */

interface Cuenta {
  cuenta: string;
  res: number;
}

const OPERADORES = '+-*/';
const LARGO_MAX = 60;
const HISTORIAL_MAX = 30;
/** Cuánto de la calculadora tiene que quedar siempre dentro de la pantalla al arrastrarla */
const MARGEN = 8;

const formato = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

/** Evalúa la cuenta (sin eval): números con punto decimal, + - * / y % */
export function evaluar(fuente: string): number | null {
  const s = fuente.replace(/[+\-*/]+$/, '');
  if (!s) return null;
  let i = 0;

  const numero = (): { v: number; pct: boolean } | null => {
    let signo = 1;
    while (s[i] === '-' || s[i] === '+') {
      if (s[i] === '-') signo = -signo;
      i++;
    }
    const txt = /^\d*\.?\d*/.exec(s.slice(i))?.[0] ?? '';
    if (!txt || txt === '.') return null;
    i += txt.length;
    const pct = s[i] === '%';
    if (pct) i++;
    return { v: signo * parseFloat(txt), pct };
  };

  const termino = (): { v: number; pct: boolean; base: number } | null => {
    const a = numero();
    if (!a) return null;
    let v = a.pct ? a.v / 100 : a.v;
    let pct = a.pct;
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i++];
      const b = numero();
      if (!b) return null;
      const bv = b.pct ? b.v / 100 : b.v;
      v = op === '*' ? v * bv : v / bv;
      pct = false;
    }
    return { v, pct, base: a.v };
  };

  const primero = termino();
  if (!primero) return null;
  let total = primero.v;
  while (s[i] === '+' || s[i] === '-') {
    const op = s[i++];
    const t = termino();
    if (!t) return null;
    // "a + b%" suma el b% de a (recargo / descuento)
    const tv = t.pct ? (total * t.base) / 100 : t.v;
    total = op === '+' ? total + tv : total - tv;
  }
  if (i !== s.length || !Number.isFinite(total)) return null;
  return parseFloat(total.toPrecision(12));
}

/** Cuenta cruda ("1500.5*2") a texto lindo ("1.500,5 × 2") */
function visible(crudo: string): string {
  return crudo
    .replace(/\d+(\.\d*)?/g, (m) => {
      const [ent, dec] = m.split('.');
      const e = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      return dec === undefined ? e : `${e},${dec}`;
    })
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\+/g, ' + ')
    .replace(/-/g, ' − ')
    .trim();
}

/** Número a cuenta cruda, sin notación exponencial */
function crudo(n: number): string {
  const t = String(n);
  return t.includes('e') ? n.toFixed(2).replace(/\.?0+$/, '') : t;
}

@Component({
  selector: 'app-calculadora',
  imports: [Icono],
  template: `
    @if (abierta()) {
      <section #caja id="a-calc" class="a-calc" [class.a-calc--arrastrando]="arrastrando()" role="dialog" aria-label="Calculadora" tabindex="-1"
        [style.left.px]="pos()?.x" [style.top.px]="pos()?.y" [style.bottom]="pos() ? 'auto' : null">
        <!-- La cabecera es la manija: se arrastra con el mouse -->
        <header class="a-calc__cabeza" (pointerdown)="empezarArrastre($event)" (pointermove)="arrastrar($event)"
          (pointerup)="soltar($event)" (pointercancel)="soltar($event)" (dblclick)="pos.set(null)" title="Arrastrá para mover · doble click para volver al lugar">
          <span class="a-calc__titulo"><app-icono nombre="calculadora" [tam]="14" /> Calculadora</span>
          <div class="a-calc__acciones">
            <button type="button" class="a-calc__x" [class.activo]="verHistorial()" (click)="verHistorial.update(v => !v)"
              [attr.aria-pressed]="verHistorial()" aria-label="Historial" title="Historial">
              <app-icono nombre="reloj" [tam]="16" />
            </button>
            <button type="button" class="a-calc__x" (click)="cerrar.emit()" aria-label="Cerrar calculadora" title="Cerrar (Esc)">
              <app-icono nombre="cerrar" [tam]="18" />
            </button>
          </div>
        </header>

        <div class="a-calc__pantalla">
          <p class="a-calc__chico">{{ lineaChica() }}</p>
          <p class="a-calc__grande" aria-live="polite">{{ lineaGrande() }}</p>
          <button type="button" class="a-calc__copiar" (click)="copiar()" [disabled]="resultado() === null"
            [attr.aria-label]="copiado() ? 'Copiado' : 'Copiar resultado'" [title]="copiado() ? 'Copiado' : 'Copiar resultado'">
            <app-icono [nombre]="copiado() ? 'check' : 'copiar'" [tam]="14" />
          </button>
        </div>

        <div class="a-calc__cuerpo">
        <div class="a-calc__tc">
          <label>
            <span>TC {{ tcManual() === null ? 'blue' : 'manual' }}</span>
            <input type="number" min="1" step="1" inputmode="decimal" [value]="tc() ?? ''" (input)="cambiarTc($any($event.target).value)"
              aria-label="Tipo de cambio" placeholder="—" />
          </label>
          @if (tcManual() !== null && dolar.tc()) {
            <button type="button" class="a-calc__reset" (click)="tcManual.set(null)" title="Volver al dólar blue">↺</button>
          }
          <button type="button" class="a-calc__moneda" (click)="convertir('pesos')" [disabled]="!tc() || resultado() === null">US$ → $</button>
          <button type="button" class="a-calc__moneda" (click)="convertir('dolares')" [disabled]="!tc() || resultado() === null">$ → US$</button>
        </div>

        <div class="a-calc__teclas">
          @for (t of teclas; track t.k) {
            <button type="button" [class]="'a-calc__tecla a-calc__tecla--' + t.tipo" (click)="tecla(t.k)" [attr.aria-label]="t.aria ?? null">{{ t.txt }}</button>
          }
        </div>

        <!-- Historial: tapa el teclado (como la calculadora de Windows) -->
        @if (verHistorial()) {
          <div class="a-calc__historial" role="region" aria-label="Historial">
            @if (historial().length) {
              <ol>
                @for (h of historial(); track $index) {
                  <li>
                    <button type="button" (click)="reusar(h)" title="Usar este resultado">
                      <span>{{ h.cuenta }}</span><strong>{{ f(h.res) }}</strong>
                    </button>
                  </li>
                }
              </ol>
              <button type="button" class="a-calc__vaciar" (click)="historial.set([])" aria-label="Borrar historial" title="Borrar historial">
                <app-icono nombre="borrar" [tam]="16" />
              </button>
            } @else {
              <p class="a-calc__sin">No hay historial todavía.</p>
            }
          </div>
        }
        </div>
      </section>
    }
  `,
})
export class Calculadora {
  protected readonly dolar = inject(DolarService);
  readonly abierta = input(false);
  readonly cerrar = output<void>();

  private readonly caja = viewChild<ElementRef<HTMLElement>>('caja');

  protected readonly expr = signal('');
  /** Recién se apretó "=" (o se convirtió): el próximo número empieza una cuenta nueva */
  private readonly hecho = signal(false);
  private readonly cuentaAnterior = signal('');
  protected readonly historial = signal<Cuenta[]>([]);
  protected readonly tcManual = signal<number | null>(null);
  protected readonly copiado = signal(false);
  protected readonly verHistorial = signal(false);
  /** Posición elegida arrastrando (null = lugar de siempre, al lado del menú) */
  protected readonly pos = signal<{ x: number; y: number } | null>(null);
  protected readonly arrastrando = signal(false);
  private agarre = { dx: 0, dy: 0 };

  protected readonly tc = computed(() => this.tcManual() ?? this.dolar.tc());
  protected readonly resultado = computed(() => evaluar(this.expr()));

  protected readonly lineaGrande = computed(() => visible(this.expr()) || '0');
  protected readonly lineaChica = computed(() => {
    if (this.hecho()) return this.cuentaAnterior();
    const r = this.resultado();
    const tieneOperacion = /[+\-*/%]/.test(this.expr().slice(1));
    return r !== null && tieneOperacion ? `= ${this.f(r)}` : ' ';
  });

  protected readonly teclas = [
    { k: 'AC', txt: 'AC', tipo: 'fn', aria: 'Borrar todo' },
    { k: '⌫', txt: '⌫', tipo: 'fn', aria: 'Borrar último' },
    { k: '%', txt: '%', tipo: 'fn', aria: 'Porcentaje' },
    { k: '/', txt: '÷', tipo: 'op', aria: 'Dividir' },
    { k: '7', txt: '7', tipo: 'num' },
    { k: '8', txt: '8', tipo: 'num' },
    { k: '9', txt: '9', tipo: 'num' },
    { k: '*', txt: '×', tipo: 'op', aria: 'Multiplicar' },
    { k: '4', txt: '4', tipo: 'num' },
    { k: '5', txt: '5', tipo: 'num' },
    { k: '6', txt: '6', tipo: 'num' },
    { k: '-', txt: '−', tipo: 'op', aria: 'Restar' },
    { k: '1', txt: '1', tipo: 'num' },
    { k: '2', txt: '2', tipo: 'num' },
    { k: '3', txt: '3', tipo: 'num' },
    { k: '+', txt: '+', tipo: 'op', aria: 'Sumar' },
    { k: '00', txt: '00', tipo: 'num' },
    { k: '0', txt: '0', tipo: 'num' },
    { k: '.', txt: ',', tipo: 'num', aria: 'Coma decimal' },
    { k: '=', txt: '=', tipo: 'igual', aria: 'Igual' },
  ];

  private timerCopia: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Al abrir, el foco va a la calculadora (así el teclado escribe ahí)
    effect(() => this.caja()?.nativeElement.focus());
  }

  protected f(n: number): string {
    return formato.format(n);
  }

  protected tecla(k: string): void {
    const e = this.expr();
    const ultimo = e.at(-1) ?? '';

    if (k === 'AC') return this.limpiar();
    if (k === '⌫') {
      if (this.hecho()) return this.limpiar();
      this.expr.set(e.slice(0, -1));
      return;
    }
    if (k === '=') return this.igual();

    if (/^\d+$/.test(k)) {
      if (this.hecho()) {
        this.hecho.set(false);
        this.expr.set(k === '00' ? '0' : k);
        return;
      }
      if (ultimo === '%') return;
      this.agregar(k);
      return;
    }

    if (k === '.') {
      if (this.hecho()) {
        this.hecho.set(false);
        this.expr.set('0.');
        return;
      }
      const tramo = e.split(/[+\-*/]/).at(-1) ?? '';
      if (tramo.includes('.') || tramo.includes('%')) return;
      this.agregar(tramo === '' ? '0.' : '.');
      return;
    }

    if (k === '%') {
      if (/[\d.]/.test(ultimo)) {
        this.hecho.set(false);
        this.agregar('%');
      }
      return;
    }

    if (OPERADORES.includes(k)) {
      this.hecho.set(false);
      if (!e) {
        if (k === '-') this.expr.set('-');
        return;
      }
      if (e === '-') return;
      this.agregar(OPERADORES.includes(ultimo) ? null : k, OPERADORES.includes(ultimo) ? k : null);
    }
  }

  /** Agrega texto (o reemplaza el último operador) respetando el largo máximo */
  private agregar(txt: string | null, reemplazo: string | null = null): void {
    const e = this.expr();
    const nuevo = reemplazo !== null ? e.slice(0, -1) + reemplazo : e + (txt ?? '');
    if (nuevo.length <= LARGO_MAX) this.expr.set(nuevo);
  }

  private limpiar(): void {
    this.expr.set('');
    this.hecho.set(false);
    this.cuentaAnterior.set('');
  }

  private igual(): void {
    const r = this.resultado();
    if (r === null || this.hecho()) return;
    if (!/[+\-*/%]/.test(this.expr().slice(1))) return; // un número solo: nada que calcular
    this.cerrarCuenta(`${visible(this.expr())} =`, r);
  }

  protected convertir(a: 'pesos' | 'dolares'): void {
    const v = this.resultado();
    const tc = this.tc();
    if (v === null || !tc) return;
    const r = parseFloat((a === 'pesos' ? v * tc : v / tc).toPrecision(12));
    const cuenta = a === 'pesos' ? `US$ ${this.f(v)} × TC ${this.f(tc)} =` : `$ ${this.f(v)} ÷ TC ${this.f(tc)} =`;
    this.cerrarCuenta(cuenta, r);
  }

  private cerrarCuenta(cuenta: string, r: number): void {
    this.historial.update((h) => [{ cuenta, res: r }, ...h].slice(0, HISTORIAL_MAX));
    this.cuentaAnterior.set(cuenta);
    this.expr.set(crudo(r));
    this.hecho.set(true);
  }

  protected reusar(h: Cuenta): void {
    this.expr.set(crudo(h.res));
    this.cuentaAnterior.set(h.cuenta);
    this.hecho.set(true);
    this.verHistorial.set(false);
    this.caja()?.nativeElement.focus();
  }

  // ---------- Arrastre (desde la cabecera) ----------
  protected empezarArrastre(ev: PointerEvent): void {
    if (ev.button !== 0 || (ev.target as HTMLElement).closest('button')) return;
    const caja = this.caja()?.nativeElement;
    if (!caja) return;
    const r = caja.getBoundingClientRect();
    this.agarre = { dx: ev.clientX - r.left, dy: ev.clientY - r.top };
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    this.arrastrando.set(true);
    ev.preventDefault();
  }

  protected arrastrar(ev: PointerEvent): void {
    if (!this.arrastrando()) return;
    this.mover(ev.clientX - this.agarre.dx, ev.clientY - this.agarre.dy);
  }

  protected soltar(ev: PointerEvent): void {
    if (!this.arrastrando()) return;
    this.arrastrando.set(false);
    (ev.currentTarget as HTMLElement).releasePointerCapture?.(ev.pointerId);
  }

  /** Mueve sin dejar que se salga de la pantalla */
  private mover(x: number, y: number): void {
    const caja = this.caja()?.nativeElement;
    if (!caja) return;
    const maxX = window.innerWidth - caja.offsetWidth - MARGEN;
    const maxY = window.innerHeight - caja.offsetHeight - MARGEN;
    this.pos.set({ x: Math.round(Math.min(Math.max(MARGEN, x), maxX)), y: Math.round(Math.min(Math.max(MARGEN, y), maxY)) });
  }

  @HostListener('window:resize')
  protected alRedimensionar(): void {
    const p = this.pos();
    if (p) this.mover(p.x, p.y);
  }

  protected cambiarTc(valor: string): void {
    const n = parseFloat(valor);
    this.tcManual.set(Number.isFinite(n) && n > 0 ? n : null);
  }

  protected async copiar(): Promise<void> {
    const r = this.resultado();
    if (r === null) return;
    try {
      // Formato argentino sin separador de miles: se pega bien en planillas y en los campos de precio
      await navigator.clipboard.writeText(String(Math.round(r * 100) / 100).replace('.', ','));
      this.copiado.set(true);
      if (this.timerCopia) clearTimeout(this.timerCopia);
      this.timerCopia = setTimeout(() => this.copiado.set(false), 1500);
    } catch {
      /* sin permiso de portapapeles */
    }
  }

  @HostListener('document:keydown', ['$event'])
  protected alTeclear(ev: KeyboardEvent): void {
    if (!this.abierta() || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (!matchMedia('(min-width: 900px)').matches) return;
    // Hay un diálogo del panel abierto: el teclado es de él
    if (document.querySelector('dialog[open]')) return;
    const t = ev.target as HTMLElement | null;
    if (t?.closest('input, textarea, select, [contenteditable="true"]')) return;

    const k = ev.key;
    let tecla: string | null = null;
    if (/^[0-9]$/.test(k)) tecla = k;
    else if (k === '.' || k === ',') tecla = '.';
    else if (OPERADORES.includes(k)) tecla = k;
    else if (k === 'x' || k === 'X') tecla = '*';
    else if (k === '%') tecla = '%';
    else if (k === 'Enter' || k === '=') tecla = '=';
    else if (k === 'Backspace') tecla = '⌫';
    else if (k === 'Delete') tecla = 'AC';
    else if (k === 'Escape') {
      ev.preventDefault();
      // Primero cierra el historial; si no está abierto, la calculadora
      if (this.verHistorial()) this.verHistorial.set(false);
      else this.cerrar.emit();
      return;
    }
    if (tecla === null) return;
    ev.preventDefault();
    this.tecla(tecla);
  }
}
