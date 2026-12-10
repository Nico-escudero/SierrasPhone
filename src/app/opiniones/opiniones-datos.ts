// Reseñas de Google que se muestran en la home (sección "Opiniones").
// Copiadas tal cual de la ficha de Google (autor, estrellas, fecha y texto), sin editar.
// Selección: reseñas sin foto, completas (sin "… Más") y que cuentan una experiencia concreta.

export interface Opinion {
  /** Nombre como aparece en Google */
  autor: string;
  /** 1 a 5. Opcional: si no se conoce, la tarjeta no muestra estrellas */
  estrellas?: number;
  /** Como la muestra Google: "Hace 2 meses" */
  fecha: string;
  texto: string;
}

/** Ficha del negocio en Google ("Ver las reseñas en Google") */
export const RESENAS_GOOGLE_URL = 'https://share.google/Vc9PqThlicq6ubAzH';

/**
 * "Dejá tu opinión": tiene que abrir directo el formulario de reseña de Google.
 * Ese link lo da el Perfil de Empresa de Google (botón "Pedir reseñas"); tiene la forma
 * https://g.page/r/XXXXXXXX/review  o  https://search.google.com/local/writereview?placeid=XXXX
 * Mientras no esté, abre la ficha.
 */
export const ESCRIBIR_RESENA_URL = 'https://g.page/r/CbZwWgsMgYpPEBM/review';

/** Calificación general. total = cantidad de reseñas en Google (null = no se muestra) */
export const CALIFICACION = {
  promedio: 5.0,
  total: null as number | null,
};

export const OPINIONES: Opinion[] = [
  {
    autor: 'sergio aranzabal',
    estrellas: 5,
    fecha: 'Hace 2 meses',
    texto:
      'Excelente atención, predisposición y rapidez para solucionar nada menos que un problema en el celular y el mejor precio del mercado. Muy recomendable!!!',
  },
  {
    autor: 'Emiliano Poletti',
    estrellas: 5,
    fecha: 'Hace 3 meses',
    texto:
      'Excelente atención y muy confiables. Súper recomendables. Si están buscando comprar o cambiar el celular, o simplemente comprar accesorios, no duden en acercarse al local. ¡Muy buena experiencia!',
  },
  {
    autor: 'Milagros Patron',
    estrellas: 5,
    fecha: 'Hace 2 meses',
    texto: 'Excelente atención del personal. Gracias a como me asesoraron pude cambiar mi iPhone 14 al 17 Pro. Recomendable!',
  },
  {
    autor: 'Martina Chidichimo',
    estrellas: 5,
    fecha: 'Hace 6 meses',
    texto:
      'Unos genios! Compré mi celular y me asesoraron en todo lo necesario, hoy tuve un inconveniente y me lo resolvieron rápidamente. Son muy pacientes y buena onda! Excelente atención!',
  },
  {
    autor: 'Florencia Benítez',
    estrellas: 5,
    fecha: 'Hace 2 meses',
    texto:
      'La respuesta y el asesoramiento rápidos. Muy amables y pacientes para explicar cada paso. El producto impecable. Unos genios!',
  },
  {
    autor: 'sofia aguilar',
    estrellas: 5,
    fecha: 'Hace un año',
    texto:
      'excelente experiencia de compra, me asesoraron sin problemas a la hora de cambiar mi teléfono con el plan canje',
  },
  {
    autor: 'Diogo',
    estrellas: 5,
    fecha: 'Hace un año',
    texto:
      'Excelente atención y servicio! Compré mi celular acá y quedé más que conforme, me asesoraron con paciencia, me explicaron todas las opciones y el equipo llegó en perfectas condiciones. Los precios son muy buenos y la atención es excelente, muy recomendable',
  },
  {
    autor: 'agustin soldador',
    estrellas: 5,
    fecha: 'Hace 4 meses',
    texto: 'Espectacular el servicio, me cambiaron el modulo en menos de 5 minutos y a muy buen precio!',
  },
  {
    autor: 'Sofia Becker',
    estrellas: 5,
    fecha: 'Hace 8 meses',
    texto:
      'Muy buena atención, encargue un celular que no tenían en stock y lo trajeron a un muy buen precio. Muy atentos los chicos, super recomendable',
  },
  {
    autor: 'Adriano Benincasa',
    estrellas: 5,
    fecha: 'Hace 2 meses',
    texto:
      'Me asesoraron sobre lo que mas me convenía según lo que necesitaba, me tuvieron mucha paciencia a la hora de decidirme. Super amables Franco, Ornela y Agos, sin duda Recomendable!',
  },
  {
    autor: 'Saraí Quiroga',
    estrellas: 5,
    fecha: 'Hace 8 meses',
    texto:
      'Buen asesoramiento, y lo más importante amabilidad!! Anduve por varios lugares y me quedo con este mil veces!!',
  },
  {
    autor: 'Paula Ciancaglini',
    estrellas: 5,
    fecha: 'Hace 7 meses',
    texto:
      'La mejor atención que recibí en mi vida, muy paciente el chico me explicó todo y me configuró el celu. Muy recomendable',
  },
  {
    autor: 'Abril Zicarelli',
    estrellas: 5,
    fecha: 'Hace 6 meses',
    texto:
      'compre una compu y un celular, todo espectacular, no tuve ningun problema, los chicos divinos, muy buena atencion, muy atentos y buena onda!',
  },
  {
    autor: 'Clara Milano',
    estrellas: 5,
    fecha: 'Hace 7 meses',
    texto:
      'Buen precio y atención, me ayudaron con todas las consultas y a migrar la información del celu viejo al nuevo',
  },
  {
    autor: 'Joaquin Belocchi',
    estrellas: 5,
    fecha: 'Hace un año',
    texto:
      'Un lugar muy lindo y ordenado, con mucha variedad de productos. La atención es excelente: rápida y personalizada.',
  },
];
