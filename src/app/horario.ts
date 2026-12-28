// Horario del local, compartido por la ubicación y el footer.
// Lunes a viernes de 9 a 13 y de 17 a 21; sábados de 10 a 13 y de 17 a 21 (hora de Argentina).
// No contempla feriados. Si cambia, actualizar también los textos de app.html, footer.html y ubicacion.html.

const ZONA_HORARIA = 'America/Argentina/Buenos_Aires';
/** Turnos [abre, cierra] en minutos desde las 0:00 */
type Turno = readonly [abre: number, cierra: number];
const LUNES_A_VIERNES: readonly Turno[] = [[9 * 60, 13 * 60], [17 * 60, 21 * 60]];
const SABADO: readonly Turno[] = [[10 * 60, 13 * 60], [17 * 60, 21 * 60]];
const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Turnos del día (0 = domingo, que no abre) */
function turnos(dia: number): readonly Turno[] {
  if (dia === 6) return SABADO;
  return dia >= 1 && dia <= 5 ? LUNES_A_VIERNES : [];
}

/** 540 → "9:00" */
function hora(min: number): string {
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
}

export interface EstadoLocal {
  abierto: boolean;
  texto: string;
}

export function calcularEstado(ahora = new Date()): EstadoLocal {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA_HORARIA,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(ahora);
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';

  const dia = DIAS.indexOf(valor('weekday')); // 0 = domingo
  const minutos = Number(valor('hour')) * 60 + Number(valor('minute'));

  for (const [abre, cierra] of turnos(dia)) {
    if (minutos < abre) return { abierto: false, texto: `Cerrado · abre hoy a las ${hora(abre)}` };
    if (minutos < cierra) return { abierto: true, texto: `Abierto ahora · cierra a las ${hora(cierra)}` };
  }
  // Ya cerró por hoy (o es domingo): se busca el próximo día que abre. Después del sábado es el lunes
  const manana = turnos((dia + 1) % 7);
  return {
    abierto: false,
    texto: manana.length ? `Cerrado · abre mañana a las ${hora(manana[0][0])}` : `Cerrado · abre el lunes a las ${hora(turnos(1)[0][0])}`,
  };
}

// Datos de contacto compartidos
export const WHATSAPP_URL = 'https://wa.me/5492262322272';
/** Botones genéricos: avisan que la consulta viene desde la web */
export const WHATSAPP_WEB_URL =
  WHATSAPP_URL + '?text=' + encodeURIComponent('Hola SierrasPhone! Vengo desde la página web y quiero hacer una consulta.');
export const MAPS_URL = 'https://maps.app.goo.gl/L9KCo5FgrWXsVFeM8';
export const INSTAGRAM_URL = 'https://www.instagram.com/sierrasphone/';
