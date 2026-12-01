// Tipos de la base de datos (ver supabase/migrations)

export const CATEGORIAS = ['iPhone', 'Mac', 'iPad', 'Audio', 'Accesorios'] as const;
export const ESTADOS_ESTETICOS = ['Excelente', 'Muy bueno', 'Bueno', 'Con detalles'] as const;

export type Condicion = 'Nuevo' | 'Usado';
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
  creado_en: string;
  actualizado_en: string;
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
}
