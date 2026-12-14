import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../core/supabase';
import {
  Cliente, CuentaCobro, Egreso, EstadoVenta, MetodoPago, Moneda, MonedaPago, Reserva, Staff, Venta, VentaHistorial, VentaItem, VentaPago,
} from '../core/tipos';
import { environment } from '../../environments/environment';
import { traducir } from './admin-datos';

export type ClienteEditable = Pick<Cliente, 'dni' | 'nombre' | 'celular' | 'instagram'>;
export type StaffEditable = Pick<Staff, 'nombre' | 'rol' | 'imagen_path' | 'user_id' | 'activo'>;

export interface VentaCompleta extends Venta {
  clientes: Pick<Cliente, 'id' | 'nombre' | 'dni' | 'celular'> | null;
  staff: Pick<Staff, 'id' | 'nombre'> | null;
  venta_items: VentaItem[];
  venta_pagos: (VentaPago & { cuentas_cobro: Pick<CuentaCobro, 'nombre'> | null })[];
  venta_historial: VentaHistorial[];
}

export type EgresoNuevo = Pick<Egreso, 'fecha' | 'concepto' | 'monto' | 'moneda' | 'tc_dolar' | 'notas'>;
export type ReservaEditable = Pick<
  Reserva,
  'fecha' | 'titulo' | 'cliente_id' | 'descripcion' | 'etiqueta' | 'sena' | 'sena_moneda' | 'borrador' | 'estado'
>;

export interface VentaNueva {
  estado: EstadoVenta;
  fecha: string | null;
  cliente_id: string | null;
  vendedor_id: string | null;
  comision: number;
  comision_moneda: Moneda;
  tc_dolar: number | null;
  observaciones: string;
  instrucciones_pickup: string;
  notas_internas: string;
  /** Solo al editar: por qué se corrigió (queda en el historial) */
  motivo?: string;
}

export interface ItemNuevo {
  producto_id: string | null;
  descripcion: string;
  codigo_serie: string | null;
  precio: number;
  moneda: Moneda;
  cantidad: number;
  precio_lista: number | null;
  costo: number | null;
  costo_moneda: Moneda;
  categoria: string | null;
}

export interface PagoNuevo {
  metodo: MetodoPago;
  moneda: MonedaPago;
  monto: number;
  cuenta_id: string | null;
  detalle: string | null;
}

/** URL pública de una foto del bucket "staff" */
export function urlStaff(path: string | null | undefined, version?: string | null): string | null {
  if (!path) return null;
  const ruta = path.split('/').map(encodeURIComponent).join('/');
  const url = `${environment.supabaseUrl}/storage/v1/object/public/${environment.bucketStaff}/${ruta}`;
  const v = version ? Date.parse(version) : NaN;
  return Number.isNaN(v) ? url : `${url}?v=${v}`;
}

/** Clientes, staff y ventas. Todo pasa por RLS: solo funciona con un usuario admin. */
@Injectable({ providedIn: 'root' })
export class GestionDatos {
  private readonly sb = inject(SupabaseService);

  private get db() {
    return this.sb.cliente;
  }

  // ---------- Clientes ----------

  async clientes(): Promise<Cliente[]> {
    const { data, error } = await this.db.from('clientes').select('*').order('nombre');
    if (error) throw traducir(error);
    return data as Cliente[];
  }

  async guardarCliente(id: string | null, datos: ClienteEditable): Promise<Cliente> {
    const consulta = id
      ? this.db.from('clientes').update(datos).eq('id', id).select('*').single()
      : this.db.from('clientes').insert(datos).select('*').single();
    const { data, error } = await consulta;
    if (error) throw traducir(error);
    return data as Cliente;
  }

  /**
   * Borra un cliente solo si no tiene ventas ni reservas. La FK es "on delete set null",
   * así que la base lo dejaría borrar y esas ventas quedarían sin cliente: se frena antes.
   */
  async borrarCliente(id: string): Promise<void> {
    const [ventas, reservas] = await Promise.all([
      this.db.from('ventas').select('id', { count: 'exact', head: true }).eq('cliente_id', id),
      this.db.from('reservas').select('id', { count: 'exact', head: true }).eq('cliente_id', id),
    ]);
    if (ventas.error) throw traducir(ventas.error);
    if (reservas.error) throw traducir(reservas.error);
    if (ventas.count || reservas.count) {
      const partes = [
        ventas.count ? `${ventas.count} ${ventas.count === 1 ? 'venta' : 'ventas'}` : '',
        reservas.count ? `${reservas.count} ${reservas.count === 1 ? 'reserva' : 'reservas'}` : '',
      ].filter(Boolean);
      throw new Error(`No se puede borrar: tiene ${partes.join(' y ')} registradas.`);
    }
    const { error } = await this.db.from('clientes').delete().eq('id', id);
    if (error) throw traducir(error);
  }

  // ---------- Staff ----------

  async staff(): Promise<Staff[]> {
    const { data, error } = await this.db.from('staff').select('*').order('rol').order('nombre');
    if (error) throw traducir(error);
    return data as Staff[];
  }

  /** La persona del staff vinculada al usuario que inició sesión (o null) */
  async miPerfil(userId: string): Promise<Staff | null> {
    const { data, error } = await this.db.from('staff').select('*').eq('user_id', userId).maybeSingle();
    if (error) return null;
    return data as Staff | null;
  }

  async guardarStaff(id: string | null, datos: StaffEditable): Promise<Staff> {
    const consulta = id
      ? this.db.from('staff').update(datos).eq('id', id).select('*').single()
      : this.db.from('staff').insert(datos).select('*').single();
    const { data, error } = await consulta;
    if (error) throw traducir(error);
    return data as Staff;
  }

  async borrarStaff(id: string): Promise<void> {
    const { error } = await this.db.from('staff').delete().eq('id', id);
    if (error) throw traducir(error);
  }

  /** Sube la foto (ya convertida a WebP) con nombre único, así nunca queda la vieja en cache */
  async subirFotoStaff(webp: Blob): Promise<string> {
    if (webp.type !== 'image/webp') throw new Error('La imagen tiene que estar convertida a WebP.');
    const path = `${crypto.randomUUID()}.webp`;
    const { error } = await this.db.storage
      .from(environment.bucketStaff)
      .upload(path, webp, { contentType: 'image/webp', cacheControl: '31536000' });
    if (error) throw new Error(`No se pudo subir la imagen: ${error.message}`);
    return path;
  }

  async borrarFotoStaff(path: string): Promise<void> {
    await this.db.storage.from(environment.bucketStaff).remove([path]);
  }

  // ---------- Ventas ----------

  /** Cuentas activas para cobrar transferencias */
  async cuentasCobro(): Promise<CuentaCobro[]> {
    const { data, error } = await this.db.from('cuentas_cobro').select('*').eq('activo', true).order('orden');
    if (error) throw traducir(error);
    return data as CuentaCobro[];
  }

  async ventas(): Promise<VentaCompleta[]> {
    const { data, error } = await this.db
      .from('ventas')
      .select('*, clientes(id, nombre, dni, celular), staff(id, nombre), venta_items(*), venta_pagos(*, cuentas_cobro(nombre)), venta_historial(*)')
      .order('creado_en', { ascending: false })
      .limit(1000);
    if (error) throw traducir(error);
    return (data as VentaCompleta[]).map((v) => ({
      ...v,
      venta_items: [...v.venta_items].sort((a, b) => a.orden - b.orden),
      venta_historial: [...(v.venta_historial ?? [])].sort((a, b) => a.creado_en.localeCompare(b.creado_en)),
    }));
  }

  async venta(id: string): Promise<VentaCompleta> {
    const { data, error } = await this.db
      .from('ventas')
      .select('*, clientes(id, nombre, dni, celular), staff(id, nombre), venta_items(*), venta_pagos(*, cuentas_cobro(nombre)), venta_historial(*)')
      .eq('id', id)
      .single();
    if (error) throw traducir(error);
    const v = data as VentaCompleta;
    return { ...v, venta_items: [...v.venta_items].sort((a, b) => a.orden - b.orden) };
  }

  /** Corrige una venta: reemplaza productos y pagos y ajusta el stock (ver editar_venta) */
  async editarVenta(id: string, venta: VentaNueva, items: ItemNuevo[], pagos: PagoNuevo[]): Promise<void> {
    const { error } = await this.db.rpc('editar_venta', { p_id: id, p_venta: venta, p_items: items, p_pagos: pagos });
    if (error) throw traducir(error);
  }

  /** Guarda la venta completa en una transacción (ver registrar_venta en la migración) */
  async registrarVenta(venta: VentaNueva, items: ItemNuevo[], pagos: PagoNuevo[]): Promise<string> {
    const { data, error } = await this.db.rpc('registrar_venta', { p_venta: venta, p_items: items, p_pagos: pagos });
    if (error) throw traducir(error);
    return data as string;
  }

  /** Publica un borrador y descuenta el stock */
  async publicarVenta(id: string): Promise<void> {
    const { error } = await this.db.rpc('publicar_venta', { p_id: id });
    if (error) throw traducir(error);
  }

  /** Solo borradores (la base no deja borrar ventas publicadas) */
  async borrarBorrador(id: string): Promise<void> {
    const { data, error } = await this.db.from('ventas').delete().eq('id', id).eq('estado', 'borrador').select('id');
    if (error) throw traducir(error);
    if (!data?.length) throw new Error('Solo se pueden borrar borradores.');
  }

  // ---------- Egresos ----------

  async egresos(): Promise<Egreso[]> {
    const { data, error } = await this.db.from('egresos').select('*').order('fecha', { ascending: false }).limit(2000);
    if (error) throw traducir(error);
    return data as Egreso[];
  }

  async guardarEgreso(datos: EgresoNuevo): Promise<Egreso> {
    const { data, error } = await this.db.from('egresos').insert(datos).select('*').single();
    if (error) throw traducir(error);
    return data as Egreso;
  }

  async borrarEgreso(id: string): Promise<void> {
    const { error } = await this.db.from('egresos').delete().eq('id', id);
    if (error) throw traducir(error);
  }

  // ---------- Reservas ----------

  async reservas(): Promise<Reserva[]> {
    const { data, error } = await this.db.from('reservas').select('*').order('fecha').limit(2000);
    if (error) throw traducir(error);
    return data as Reserva[];
  }

  async guardarReserva(id: string | null, datos: Partial<ReservaEditable>): Promise<Reserva> {
    const consulta = id
      ? this.db.from('reservas').update(datos).eq('id', id).select('*').single()
      : this.db.from('reservas').insert(datos).select('*').single();
    const { data, error } = await consulta;
    if (error) throw traducir(error);
    return data as Reserva;
  }

  async borrarReserva(id: string): Promise<void> {
    const { error } = await this.db.from('reservas').delete().eq('id', id);
    if (error) throw traducir(error);
  }
}
