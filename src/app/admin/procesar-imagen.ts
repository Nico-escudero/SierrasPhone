// Normaliza las fotos de producto en el navegador antes de subirlas:
//   1. Recorta los bordes vacíos (transparentes, o del color del fondo si la foto no es transparente).
//   2. Centra el producto en un lienzo cuadrado fijo, ocupando siempre el mismo espacio.
//   3. Exporta a WebP.
// Así todas las tarjetas del catálogo muestran el producto del mismo tamaño, sin importar la foto original.

/** Lado del lienzo final (px) */
export const LADO = 1200;
/** Espacio máximo que ocupa el producto dentro del lienzo (el resto es margen) */
const OCUPA = 0.84;
const CALIDAD_WEBP = 0.86;
/** Píxeles con alfa por debajo de esto cuentan como vacíos */
const ALFA_MIN = 12;
/** Diferencia máxima con el color del fondo para considerarlo fondo (fotos sin transparencia) */
const TOLERANCIA_FONDO = 24;

export interface ImagenProcesada {
  blob: Blob;
  /** el producto ocupaba esta fracción del lienzo original (para informar) */
  ocupabaAntes: number;
}

export async function procesarImagen(archivo: Blob): Promise<ImagenProcesada> {
  const bitmap = await createImageBitmap(archivo).catch(() => {
    throw new Error('No se pudo leer la imagen. Probá con otro archivo (WEBP, PNG o JPG).');
  });
  const { width: w, height: h } = bitmap;

  // Leer píxeles
  const origen = document.createElement('canvas');
  origen.width = w;
  origen.height = h;
  const ctxOrigen = origen.getContext('2d', { willReadFrequently: true })!;
  ctxOrigen.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data } = ctxOrigen.getImageData(0, 0, w, h);

  // ¿Tiene fondo transparente? Se mira el alfa de las 4 esquinas.
  const alfa = (x: number, y: number) => data[(y * w + x) * 4 + 3];
  const transparente = [alfa(0, 0), alfa(w - 1, 0), alfa(0, h - 1), alfa(w - 1, h - 1)].some((a) => a < ALFA_MIN);
  const fondo = [data[0], data[1], data[2]];

  const esContenido = (i: number): boolean => {
    if (transparente) return data[i + 3] >= ALFA_MIN;
    return (
      Math.abs(data[i] - fondo[0]) > TOLERANCIA_FONDO ||
      Math.abs(data[i + 1] - fondo[1]) > TOLERANCIA_FONDO ||
      Math.abs(data[i + 2] - fondo[2]) > TOLERANCIA_FONDO
    );
  };

  // Caja que contiene al producto
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (esContenido((y * w + x) * 4)) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) {
    // imagen vacía o de un solo color: se usa entera
    x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1;
  }
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;

  // Lienzo final: producto centrado, escalado para ocupar OCUPA del lado más largo
  const escala = (LADO * OCUPA) / Math.max(cw, ch);
  const dw = Math.round(cw * escala);
  const dh = Math.round(ch * escala);

  const destino = document.createElement('canvas');
  destino.width = LADO;
  destino.height = LADO;
  const ctx = destino.getContext('2d')!;
  if (!transparente) {
    ctx.fillStyle = `rgb(${fondo[0]}, ${fondo[1]}, ${fondo[2]})`;
    ctx.fillRect(0, 0, LADO, LADO);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(origen, x0, y0, cw, ch, Math.round((LADO - dw) / 2), Math.round((LADO - dh) / 2), dw, dh);

  const blob = await new Promise<Blob | null>((ok) => destino.toBlob(ok, 'image/webp', CALIDAD_WEBP));
  if (!blob || blob.type !== 'image/webp') {
    // Safari viejo no sabe exportar WebP desde un canvas
    throw new Error('Este navegador no puede convertir a WebP. Usá Chrome, Edge o Firefox para subir fotos.');
  }
  return { blob, ocupabaAntes: Math.max(cw / w, ch / h) };
}
