/**
 * Reglas del tablón de anuncios (fase 3): estados, prioridades y vigencia.
 *
 * Está aparte de los servicios porque la usan los dos (la lectura pública y la
 * administración de la CACE) y porque es lo único de este módulo que se puede
 * probar sin base de datos: el estado **VENCIDO** no se guarda en ninguna
 * columna, se deduce comparando la fecha de fin con el reloj cada vez que se
 * lee. Por eso aquí vive `estadoEfectivo`, y no un proceso que repase filas.
 */

/** Estados que se guardan en `ANUNCIO_CACE.estado`. */
export const ESTADOS_ANUNCIO = [
  'BORRADOR',
  'PUBLICADO',
  'PAUSADO',
  'ARCHIVADO',
] as const;
export type EstadoAnuncio = (typeof ESTADOS_ANUNCIO)[number];

/** Estado que **no** se guarda: se calcula al leer. */
export const ESTADO_VENCIDO = 'VENCIDO';

/** Lo que puede devolver la API como estado de un anuncio. */
export type EstadoVisible = EstadoAnuncio | typeof ESTADO_VENCIDO;

/** Prioridades, de más a menos importante. */
export const PRIORIDADES_ANUNCIO = ['ALTA', 'MEDIA', 'BAJA'] as const;
export type PrioridadAnuncio = (typeof PRIORIDADES_ANUNCIO)[number];

/** Con esta prioridad (y solo con esta) el anuncio sale en la banda del inicio. */
export const PRIORIDAD_DE_LA_BANDA: PrioridadAnuncio = 'ALTA';

/** Etiqueta del estado, para mensajes y para la interfaz. */
export const ETIQUETA_ESTADO_ANUNCIO: Record<EstadoVisible, string> = {
  BORRADOR: 'Borrador',
  PUBLICADO: 'Publicado',
  PAUSADO: 'Pausado',
  VENCIDO: 'Vencido',
  ARCHIVADO: 'Archivado',
};

/** Un anuncio, en lo que respecta a si está vigente o no. */
interface ConVigencia {
  estado: string;
  iniciaEn: Date;
  terminaEn: Date;
}

/** Posición de cada prioridad al ordenar (menor = más importante). */
export function pesoDePrioridad(prioridad: string): number {
  const indice = (PRIORIDADES_ANUNCIO as readonly string[]).indexOf(prioridad);
  // Un valor desconocido (base editada a mano) se trata como lo menos urgente:
  // no se cuela en la banda por un error de datos.
  return indice === -1 ? PRIORIDADES_ANUNCIO.length : indice;
}

/**
 * ¿Está dentro de su ventana de vigencia? El inicio cuenta desde su hora exacta
 * y el fin es inclusivo: a la hora de fin todavía se ve.
 */
export function estaEnVentana(
  anuncio: ConVigencia,
  ahora = new Date(),
): boolean {
  return anuncio.iniciaEn <= ahora && anuncio.terminaEn >= ahora;
}

/**
 * ¿Se muestra en el tablero público? Solo los publicados y dentro de la
 * ventana: un pausado no se muestra aunque esté en fechas, y un borrador no se
 * muestra nunca.
 */
export function esVigente(anuncio: ConVigencia, ahora = new Date()): boolean {
  return anuncio.estado === 'PUBLICADO' && estaEnVentana(anuncio, ahora);
}

/**
 * Estado que se ve ahora mismo. `VENCIDO` gana a `PUBLICADO` cuando la fecha de
 * fin ya pasó; `PAUSADO` y `ARCHIVADO` se respetan tal cual, porque son
 * decisiones de la CACE y no del reloj.
 */
export function estadoEfectivo(
  anuncio: ConVigencia,
  ahora = new Date(),
): EstadoVisible {
  if (anuncio.estado === 'PUBLICADO' && anuncio.terminaEn < ahora) {
    return ESTADO_VENCIDO;
  }
  return (ESTADOS_ANUNCIO as readonly string[]).includes(anuncio.estado)
    ? (anuncio.estado as EstadoAnuncio)
    : 'BORRADOR';
}

/**
 * Orden del tablero: primero la prioridad más alta y, a igual prioridad, el que
 * vence antes (lo urgente se va antes). El `id` cierra el desempate para que el
 * orden sea estable entre dos peticiones iguales.
 */
export function compararAnuncios(
  a: { prioridad: string; terminaEn: Date; id: number },
  b: { prioridad: string; terminaEn: Date; id: number },
): number {
  const porPrioridad =
    pesoDePrioridad(a.prioridad) - pesoDePrioridad(b.prioridad);
  if (porPrioridad !== 0) return porPrioridad;
  const porFin = a.terminaEn.getTime() - b.terminaEn.getTime();
  if (porFin !== 0) return porFin;
  return a.id - b.id;
}

/** ¿Este anuncio, ya publicado, debería ocupar la banda del inicio? */
export function vaEnLaBanda(anuncio: ConVigencia, ahora = new Date()): boolean {
  return (
    esVigente(anuncio, ahora) &&
    anuncio.estado === 'PUBLICADO' &&
    (anuncio as { prioridad?: string }).prioridad === PRIORIDAD_DE_LA_BANDA
  );
}
