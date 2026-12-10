import { Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { VentaHistorial } from '../../core/tipos';
import { VentaCompleta } from '../gestion-datos';
import { Icono } from '../icono';
import { htmlComprobante } from './comprobante';
import { aUsd } from './ventas-stats';
import { dinero } from './ventas-util';

/** Fecha de la venta (si se cargó "sin fecha", la de registro) */
export function fechaVenta(v: VentaCompleta): Date {
  return new Date(v.fecha ?? v.creado_en);
}

const ICONO_PAGO: Record<string, string> = {
  Efectivo: 'egreso',
  'Efectivo USD': 'egreso',
  Transferencia: 'tarjeta',
  USDT: 'tarjeta',
  Canje: 'canje',
};

@Component({
  selector: 'app-venta-detalle',
  imports: [DatePipe, RouterLink, Icono],
  template: `
    @let v = venta();
    @let r = resumen();
    <div class="a-vd">
      <div class="a-vd__hero">
        <button class="a-icono-btn a-vd__cerrar" type="button" aria-label="Cerrar" (click)="cerrar.emit()"><app-icono nombre="cerrar" /></button>
        <span>Total de la venta</span>
        <strong id="venta-titulo">{{ dinero(v.total_usd, 'USD') }}</strong>
        @if (v.total_ars) { <small>≈ {{ dinero(v.total_ars, 'ARS') }}</small> }
      </div>

      <dl class="a-vd__filas">
        <div><dt>Número</dt><dd>#{{ v.numero }}</dd></div>
        <div>
          <dt>Estado</dt>
          <dd>
            @if (v.estado === 'publicada') { <span class="a-vd__estado a-vd__estado--ok">Registrada</span> }
            @else { <span class="a-vd__estado">Borrador · no descontó stock</span> }
          </dd>
        </div>
        <div><dt>Fecha</dt><dd>{{ fecha(v) | date: 'dd/MM/yyyy HH:mm' }}{{ v.fecha ? '' : ' (hora de registro)' }}</dd></div>
        <div><dt>Cliente</dt><dd>{{ v.clientes ? v.clientes.nombre + ' · DNI ' + v.clientes.dni : 'Sin cliente' }}</dd></div>
        <div>
          <dt>Vendedor</dt>
          <dd>{{ v.staff?.nombre ?? '—' }}{{ v.comision ? ' · comisión ' + dinero(v.comision, v.comision_moneda) : '' }}</dd>
        </div>
        <div><dt>Creada por</dt><dd>{{ nombre(v.creado_por) }}</dd></div>
        <div><dt>Cotización dólar</dt><dd>{{ v.tc_dolar ? dinero(v.tc_dolar, 'ARS') : '—' }}</dd></div>
      </dl>

      <h3 class="a-vd__sub">Resumen</h3>
      <dl class="a-vd__filas a-vd__filas--caja">
        <div><dt>Precio original</dt><dd>{{ dinero(r.original, 'USD') }}</dd></div>
        <div><dt>Descuentos aplicados</dt><dd>{{ r.descuento > 0.009 ? '− ' + dinero(r.descuento, 'USD') : 'Sin descuentos' }}</dd></div>
        <div class="a-vd__fuerte"><dt>Total orden</dt><dd>{{ dinero(v.total_usd, 'USD') }}</dd></div>
        <div class="a-vd__fuerte"><dt>Total abonado</dt><dd>{{ dinero(r.pagado, 'USD') }}</dd></div>
      </dl>

      <h3 class="a-vd__sub">Productos ({{ v.venta_items.length }})</h3>
      <ul class="a-vd__productos">
        @for (it of v.venta_items; track it.id) {
          <li>
            <strong>{{ it.cantidad > 1 ? it.cantidad + ' × ' : '' }}{{ it.descripcion }}</strong>
            <div class="a-vd__tags">
              @if (it.categoria) { <span>{{ it.categoria }}</span> }
              @if (it.codigo_serie) { <span class="a-serie">S/N {{ it.codigo_serie }}</span> }
            </div>
            <dl>
              <div><dt>Precio original</dt><dd>{{ dinero(lista(it) * it.cantidad, it.moneda) }}</dd></div>
              <div><dt>Descuento</dt><dd>{{ (lista(it) - it.precio) > 0.009 ? '− ' + dinero((lista(it) - it.precio) * it.cantidad, it.moneda) : '—' }}</dd></div>
              <div class="a-vd__fuerte"><dt>Precio final</dt><dd>{{ dinero(it.precio * it.cantidad, it.moneda) }}</dd></div>
            </dl>
          </li>
        }
      </ul>

      <h3 class="a-vd__sub">Métodos de pago</h3>
      @if (v.venta_pagos.length) {
        <ul class="a-vd__pagos">
          @for (p of v.venta_pagos; track p.id) {
            <li>
              <span class="a-vd__pago-icono"><app-icono [nombre]="iconoPago(p.metodo)" [tam]="16" /></span>
              <span class="a-vd__pago-texto">
                <strong>{{ p.metodo }}</strong>
                @if (p.cuentas_cobro) { <small>{{ p.cuentas_cobro.nombre }}</small> }
                @if (p.detalle) { <small>{{ p.detalle }}</small> }
              </span>
              <strong>+{{ dinero(p.monto, p.moneda) }}</strong>
            </li>
          }
        </ul>
      } @else {
        <p class="a-ayuda">Sin pagos cargados.</p>
      }

      <h3 class="a-vd__sub">Estado del cobro</h3>
      <div class="a-vd__cobro" [class.a-vd__cobro--alerta]="r.estado !== 'completo'">
        <app-icono [nombre]="r.estado === 'completo' ? 'check' : 'ayuda'" [tam]="16" />
        <div>
          <strong>{{ r.estadoTexto }}</strong>
          <small>{{ r.estadoAyuda }}</small>
        </div>
      </div>
      <dl class="a-vd__filas a-vd__filas--caja">
        <div><dt>Total de la venta</dt><dd>{{ dinero(v.total_usd, 'USD') }}</dd></div>
        <div><dt>Cobrado (neto de comisiones)</dt><dd>{{ dinero(r.neto, 'USD') }}</dd></div>
      </dl>

      @if (v.observaciones || v.instrucciones_pickup || v.notas_internas) {
        <h3 class="a-vd__sub">Notas</h3>
        <dl class="a-vd__notas">
          @if (v.observaciones) { <div><dt>Observaciones</dt><dd>{{ v.observaciones }}</dd></div> }
          @if (v.instrucciones_pickup) { <div><dt>Retiro</dt><dd>{{ v.instrucciones_pickup }}</dd></div> }
          @if (v.notas_internas) { <div><dt>Internas</dt><dd>{{ v.notas_internas }}</dd></div> }
        </dl>
      }

      <h3 class="a-vd__sub">Comprobante</h3>
      <button class="a-vd__comprobante" type="button" (click)="imprimir()">
        <app-icono nombre="recibo" [tam]="18" />
        <span><strong>Ver comprobante de venta</strong><small>Se abre listo para imprimir o guardar en PDF</small></span>
        <span class="a-vd__abrir" aria-hidden="true">Abrir</span>
      </button>

      <h3 class="a-vd__sub">Historial de actividad</h3>
      @for (g of historial(); track g.dia) {
        <p class="a-vd__dia">{{ g.dia }}</p>
        <ul class="a-vd__historial">
          @for (h of g.items; track h.id) {
            <li>
              <span class="a-vd__h-icono" [class.a-vd__h-icono--edit]="h.accion === 'Venta editada'">
                <app-icono [nombre]="h.accion === 'Venta editada' ? 'editar' : h.accion === 'Orden creada' ? 'carrito' : 'check'" [tam]="12" />
              </span>
              <div>
                <strong>{{ h.accion }}</strong>
                <small>por {{ nombre(h.usuario_id) }}{{ h.detalle ? ' · ' + h.detalle : '' }}</small>
              </div>
              <time [attr.datetime]="h.creado_en">{{ h.creado_en | date: 'HH:mm' }}</time>
            </li>
          }
        </ul>
      } @empty {
        <p class="a-ayuda">Sin actividad registrada.</p>
      }

      @if (error()) { <p class="a-error" role="alert">{{ error() }}</p> }

      <div class="a-vd__acciones">
        @if (v.estado === 'borrador') {
          @if (confirmarBorrado()) {
            <p class="a-error">¿Borrar el borrador #{{ v.numero }}? No se puede deshacer.</p>
            <button class="a-btn a-btn--sec" type="button" (click)="cancelarBorrado.emit()">No, volver</button>
            <button class="a-btn a-btn--peligro" type="button" (click)="borrar.emit()" [disabled]="trabajando()">Sí, borrar</button>
          } @else {
            <button class="a-btn a-btn--sec" type="button" (click)="pedirBorrado.emit()" [disabled]="trabajando()">Borrar borrador</button>
            <a class="a-btn a-btn--sec" [routerLink]="['/admin/ventas', v.id, 'editar']" (click)="cerrar.emit()"><app-icono nombre="editar" [tam]="14" /> Editar</a>
            <button class="a-btn" type="button" (click)="publicar.emit()" [disabled]="trabajando()">Registrar venta</button>
          }
        } @else {
          <a class="a-btn" [routerLink]="['/admin/ventas', v.id, 'editar']" (click)="cerrar.emit()"><app-icono nombre="editar" [tam]="14" /> Editar venta</a>
        }
      </div>
    </div>
  `,
})
export class VentaDetalle {
  readonly venta = input.required<VentaCompleta>();
  /** user_id → nombre (staff vinculado) */
  readonly nombres = input<Map<string, string>>(new Map());
  readonly error = input('');
  readonly trabajando = input(false);
  readonly confirmarBorrado = input(false);

  readonly cerrar = output<void>();
  readonly publicar = output<void>();
  readonly borrar = output<void>();
  readonly pedirBorrado = output<void>();
  readonly cancelarBorrado = output<void>();

  protected readonly dinero = dinero;
  protected readonly fecha = fechaVenta;

  protected readonly resumen = computed(() => {
    const v = this.venta();
    const tc = v.tc_dolar ? Number(v.tc_dolar) : null;
    let original = 0;
    for (const it of v.venta_items) original += aUsd(this.lista(it) * it.cantidad, it.moneda, tc);
    const total = Number(v.total_usd);
    const pagado = v.venta_pagos.reduce((t, p) => t + aUsd(Number(p.monto), p.moneda, tc), 0);
    const neto = pagado - aUsd(Number(v.comision), v.comision_moneda, tc);
    const dif = Math.round((pagado - total) * 100) / 100;
    let estado: 'completo' | 'falta' | 'sobra' | 'sin' = 'completo';
    let estadoTexto = 'Pago completo';
    let estadoAyuda = 'Lo cobrado coincide con el total de la venta.';
    if (!v.venta_pagos.length) {
      estado = 'sin';
      estadoTexto = 'Sin pagos';
      estadoAyuda = 'Todavía no se cargó cómo se pagó.';
    } else if (dif < -0.009) {
      estado = 'falta';
      estadoTexto = `Falta cobrar ${dinero(-dif, 'USD')}`;
      estadoAyuda = 'Lo cobrado no cubre el total.';
    } else if (dif > 0.009) {
      estado = 'sobra';
      estadoTexto = `Cobrado de más ${dinero(dif, 'USD')}`;
      estadoAyuda = 'Lo cobrado supera el total (¿vuelto?).';
    }
    return { original, descuento: Math.max(0, original - total), pagado, neto, estado, estadoTexto, estadoAyuda };
  });

  protected readonly historial = computed(() => {
    const fmt = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
    const grupos = new Map<string, VentaHistorial[]>();
    for (const h of [...this.venta().venta_historial].reverse()) {
      const dia = fmt.format(new Date(h.creado_en));
      grupos.set(dia, [...(grupos.get(dia) ?? []), h]);
    }
    return [...grupos].map(([dia, items]) => ({ dia: dia.charAt(0).toUpperCase() + dia.slice(1), items }));
  });

  /** Precio de lista del producto (si no se guardó, el final) */
  protected lista(it: { precio_lista: number | null; precio: number }): number {
    const l = it.precio_lista === null ? null : Number(it.precio_lista);
    return l !== null && l >= Number(it.precio) ? l : Number(it.precio);
  }

  protected nombre(userId: string | null): string {
    if (!userId) return '—';
    return this.nombres().get(userId) ?? 'Admin';
  }

  protected iconoPago(metodo: string): string {
    return ICONO_PAGO[metodo] ?? 'tarjeta';
  }

  /** Comprobante para el cliente, en una ventana lista para imprimir o guardar en PDF */
  protected imprimir(): void {
    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) return;
    w.document.open();
    w.document.write(htmlComprobante(this.venta(), window.location.origin));
    w.document.close();
  }
}
