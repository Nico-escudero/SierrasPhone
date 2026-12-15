// Horario del local, compartido por la ubicación y el footer.
// Lunes a sábado de 10:00 a 20:30 (hora de Argentina). No contempla feriados.

const ZONA_HORARIA = 'America/Argentina/Buenos_Aires';
const ABRE_MIN = 10 * 60;
const CIERRA_MIN = 20 * 60 + 30;
const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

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
  const diaHabil = dia >= 1 && dia <= 6;

  if (diaHabil && minutos >= ABRE_MIN && minutos < CIERRA_MIN) {
    return { abierto: true, texto: 'Abierto ahora · cierra a las 20:30' };
  }
  if (diaHabil && minutos < ABRE_MIN) {
    return { abierto: false, texto: 'Cerrado · abre hoy a las 10:00' };
  }
  // Sábado después del cierre: el próximo día hábil es el lunes
  return { abierto: false, texto: dia === 6 ? 'Cerrado · abre el lunes a las 10:00' : 'Cerrado · abre mañana a las 10:00' };
}

// Datos de contacto compartidos
export const WHATSAPP_URL = 'https://wa.me/5492262322272';
/** Botones genéricos: avisan que la consulta viene desde la web */
export const WHATSAPP_WEB_URL =
  WHATSAPP_URL + '?text=' + encodeURIComponent('Hola SierrasPhone! Vengo desde la página web y quiero hacer una consulta.');
export const MAPS_URL = 'https://maps.app.goo.gl/L9KCo5FgrWXsVFeM8';
export const INSTAGRAM_URL = 'https://www.instagram.com/sierrasphone/';
