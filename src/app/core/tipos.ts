// Tipos de la base de datos (ver supabase/migrations)

export const CATEGORIAS = ['iPhone', 'Mac', 'iPad', 'Audio', 'Accesorios'] as const;
export const ESTADOS_ESTETICOS = ['Excelente', 'Muy bueno', 'Bueno', 'Con detalles'] as const;

export type Condicion = 'Nuevo' | 'Usado';

/** Nombre automático de un color que se cargó sin nombre (solo foto). No se menciona en los mensajes de WhatsApp. */
export const COLOR_UNICO = 'Único';
export type EstadoEstetico = (typeof ESTADOS_ESTETICOS)[number];

export interface Modelo {
  id: string;
  marca: string;
  nombre: string;
  categoria: string;
  capacidades: string[];
  specs: string[];
  activo: boolean;
  creado_en: string;
}

export interface ModeloColor {
  id: string;
  modelo_id: string;
  nombre: string;
  hex: string | null;
  imagen_path: string | null;
  imagen_actualizada: string | null;
  orden: number;
  /** Variante a la que pertenece (uno de modelo.capacidades). Null = vale para todo el modelo. */
  variante: string | null;
}

export interface ModeloConColores extends Modelo {
  modelo_colores: ModeloColor[];
}

export interface Producto {
  id: string;
  modelo_id: string;
  color_id: string;
  capacidad: string | null;
  condicion: Condicion;
  bateria: number | null;
  estado_estetico: EstadoEstetico | null;
  cantidad: number;
  destacado: boolean;
  visible: boolean;
  notas: string | null;
  /** La unidad está en el servicio técnico (el motivo va en las notas) */
  en_tecnico: boolean;
  /** Desde cuándo está en el técnico (lo pone la base) */
  tecnico_desde: string | null;
  creado_en: string;
  actualizado_en: string;
}

// ---------- Gestión del local (solo panel) ----------

export const ROLES_STAFF = ['Dueño', 'Empleado'] as const;
export type RolStaff = (typeof ROLES_STAFF)[number];

export const METODOS_PAGO = [
  { metodo: 'Efectivo', moneda: 'ARS' },
  { metodo: 'Efectivo USD', moneda: 'USD' },
  { metodo: 'Transferencia', moneda: 'ARS' },
  { metodo: 'USDT', moneda: 'USDT' },
  /** Equipo que el cliente entrega como parte de pago (valuado en dólares) */
  { metodo: 'Canje', moneda: 'USD' },
] as const;
export type MetodoPago = (typeof METODOS_PAGO)[number]['metodo'];
export type MonedaPago = (typeof METODOS_PAGO)[number]['moneda'];
export type Moneda = 'USD' | 'ARS';
export type EstadoVenta = 'publicada' | 'borrador';

export interface Cliente {
  id: string;
  dni: string;
  nombre: string;
  celular: string | null;
  instagram: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface Staff {
  id: string;
  nombre: string;
  rol: RolStaff;
  imagen_path: string | null;
  user_id: string | null;
  activo: boolean;
  creado_en: string;
  actualizado_en: string;
}

export interface Venta {
  id: string;
  numero: number;
  estado: EstadoVenta;
  fecha: string | null;
  cliente_id: string | null;
  vendedor_id: string | null;
  comision: number;
  comision_moneda: Moneda;
  tc_dolar: number | null;
  total_usd: number;
  total_ars: number | null;
  observaciones: string | null;
  instrucciones_pickup: string | null;
  notas_internas: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface VentaItem {
  id: string;
  venta_id: string;
  producto_id: string | null;
  descripcion: string;
  codigo_serie: string | null;
  precio: number;
  moneda: Moneda;
  cantidad: number;
  orden: number;
  /** Copias al momento de vender: precio de lista, costo y categoría */
  precio_lista: number | null;
  costo: number | null;
  costo_moneda: Moneda;
  categoria: string | null;
}

export interface VentaPago {
  id: string;
  venta_id: string;
  metodo: MetodoPago;
  moneda: MonedaPago;
  monto: number;
  /** Cuenta donde entró la transferencia */
  cuenta_id: string | null;
  /** Canje: qué equipo se recibió */
  detalle: string | null;
}

export interface VentaHistorial {
  id: string;
  venta_id: string;
  accion: string;
  detalle: string | null;
  usuario_id: string | null;
  creado_en: string;
}

export interface Egreso {
  id: string;
  fecha: string;
  concepto: string;
  monto: number;
  moneda: Moneda;
  tc_dolar: number | null;
  notas: string | null;
  creado_por: string | null;
  creado_en: string;
}

export interface Reserva {
  id: string;
  fecha: string;
  titulo: string;
  cliente_id: string | null;
  descripcion: string | null;
  etiqueta: string | null;
  sena: number | null;
  sena_moneda: Moneda;
  borrador: boolean;
  estado: 'pendiente' | 'cumplida';
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface CuentaCobro {
  id: string;
  nombre: string;
  activo: boolean;
  orden: number;
}

/** Fila de la vista productos_tienda */
export interface ProductoTienda {
  producto_id: string;
  modelo_id: string;
  marca: string;
  nombre: string;
  categoria: string;
  specs: string[];
  color_id: string;
  color: string;
  hex: string | null;
  imagen_path: string | null;
  color_orden: number;
  capacidad: string | null;
  condicion: Condicion;
  bateria: number | null;
  estado_estetico: EstadoEstetico | null;
  destacado: boolean;
  creado_en: string;
  imagen_actualizada: string | null;
  /** Variante del color (fundas por modelo de iPhone). Null = color común. */
  color_variante: string | null;
}
