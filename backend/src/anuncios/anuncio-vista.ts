import { EstadoVisible, estadoEfectivo } from './estados-anuncio';

/**
 * El anuncio **tal como lo ve quien lo lee**, sin nada de gestión.
 *
 * Los dos servicios del módulo (la lectura de la comunidad y el panel de la
 * CACE) devuelven la misma forma para lo público, y esta función es la única
 * que la construye: así el tablero, la banda y el panel no pueden discrepar en
 * cómo llaman a un estado ni en qué campos se exponen.
 *
 * Lo que **no** sale de aquí: correos, identificadores de usuario ni nada de
 * quien lo creó. Quien consulta el tablón ve el anuncio, no la vida interna de
 * la CACE.
 */
export interface AnuncioPublico {
  id: number;
  titulo: string;
  resumen: string;
  contenido: string;
  /** Ruta interna de la imagen (`/anuncios-imagenes/<archivo>`). */
  imagenUrl: string;
  imagenAlt: string;
  /** Vacío cuando el anuncio no lleva a ninguna parte. */
  enlaceUrl: string;
  /** ALTA, MEDIA o BAJA. */
  prioridad: string;
  /** BORRADOR, PUBLICADO, PAUSADO, VENCIDO o ARCHIVADO. */
  estado: EstadoVisible;
  iniciaEn: Date;
  terminaEn: Date;
}

/** Los campos que hacen falta para armar la vista pública. */
export interface FilaAnuncio {
  id: number;
  titulo: string;
  resumen: string;
  contenido: string;
  imagenUrl: string;
  imagenAlt: string;
  enlaceUrl: string;
  prioridad: string;
  estado: string;
  iniciaEn: Date;
  terminaEn: Date;
}

/**
 * Convierte la fila de la base en la vista pública. `ahora` se puede fijar para
 * una lectura coherente: un listado calcula el estado de todas sus filas con la
 * misma hora, no con la que toque a cada una.
 */
export function aAnuncioPublico(
  fila: FilaAnuncio,
  ahora?: Date,
): AnuncioPublico {
  return {
    id: fila.id,
    titulo: fila.titulo,
    resumen: fila.resumen,
    contenido: fila.contenido,
    imagenUrl: fila.imagenUrl,
    imagenAlt: fila.imagenAlt,
    enlaceUrl: fila.enlaceUrl,
    prioridad: fila.prioridad,
    estado: estadoEfectivo(fila, ahora),
    iniciaEn: fila.iniciaEn,
    terminaEn: fila.terminaEn,
  };
}
