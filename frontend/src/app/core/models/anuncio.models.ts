/**
 * Tablón de anuncios de la CACE (fase 3).
 *
 * El estado `VENCIDO` **no** se guarda en la base: el servidor lo calcula al
 * leer comparando la fecha de fin con el reloj. Por eso aparece aquí como un
 * estado más y por eso la interfaz nunca lo escribe.
 */

export type PrioridadAnuncio = 'ALTA' | 'MEDIA' | 'BAJA';

export type EstadoAnuncio =
  | 'BORRADOR'
  | 'PUBLICADO'
  | 'PAUSADO'
  | 'VENCIDO'
  | 'ARCHIVADO';

/** Un anuncio tal como lo lee la comunidad (sin datos de gestión). */
export interface Anuncio {
  id: number;
  titulo: string;
  resumen: string;
  contenido: string;
  /** Ruta interna de la imagen (`/anuncios-imagenes/<archivo>`). */
  imagenUrl: string;
  imagenAlt: string;
  /** Vacío si el anuncio no lleva a ninguna parte. */
  enlaceUrl: string;
  prioridad: PrioridadAnuncio;
  estado: EstadoAnuncio;
  iniciaEn: string;
  terminaEn: string;
}

/** Un anuncio en el panel de la CACE: lo público más la letra pequeña. */
export interface AnuncioAdmin extends Anuncio {
  creadoEn: string;
  actualizadoEn: string;
  publicadoEn: string | null;
  pausadoEn: string | null;
  archivadoEn: string | null;
  creadoPor: string;
  actualizadoPor: string | null;
  publicadoPor: string | null;
  pausadoPor: string | null;
  archivadoPor: string | null;
}

/** Lo que devuelve el listado del panel, con el conteo por estado. */
export interface ListadoAnuncios {
  anuncios: AnuncioAdmin[];
  resumen: Record<EstadoAnuncio, number>;
}

/** Datos que se envían al crear o al editar un anuncio. */
export interface AnuncioDto {
  titulo: string;
  resumen: string;
  contenido: string;
  imagenUrl: string;
  imagenAlt: string;
  enlaceUrl: string;
  prioridad: PrioridadAnuncio;
  /** Instante ISO (lo que produce `instanteDesdeLocal`). */
  iniciaEn: string;
  terminaEn: string;
}

/** Las prioridades, de más a menos importante. */
export const PRIORIDADES_ANUNCIO: {
  valor: PrioridadAnuncio;
  etiqueta: string;
}[] = [
  { valor: 'ALTA', etiqueta: 'Alta' },
  { valor: 'MEDIA', etiqueta: 'Media' },
  { valor: 'BAJA', etiqueta: 'Baja' },
];

/** Etiqueta corta del estado, como se pinta en las fichas y en la tabla. */
export const ETIQUETA_ESTADO_ANUNCIO: Record<EstadoAnuncio, string> = {
  BORRADOR: 'Borrador',
  PUBLICADO: 'Publicado',
  PAUSADO: 'Pausado',
  VENCIDO: 'Vencido',
  ARCHIVADO: 'Archivado',
};

/** Etiqueta de la prioridad (para los filtros y las fichas). */
export const ETIQUETA_PRIORIDAD: Record<PrioridadAnuncio, string> = {
  ALTA: 'Prioridad alta',
  MEDIA: 'Prioridad media',
  BAJA: 'Prioridad baja',
};

/** Solo los estados del historial: lo que ya no se gestiona. */
export function esDeHistorial(estado: EstadoAnuncio): boolean {
  return estado === 'VENCIDO' || estado === 'ARCHIVADO';
}
