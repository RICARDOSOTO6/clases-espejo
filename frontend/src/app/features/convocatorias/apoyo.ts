/**
 * Apoyo de las pantallas de «Buscar par» (fase 2).
 *
 * Los estados y sus etiquetas viven en un solo sitio para que el tablero, el
 * detalle, «mis publicaciones» y la moderación digan exactamente lo mismo.
 */

/** Ruta de inicio del menú según el tipo de docente (o rol de la CACE). */
export function inicioDe(rol: string): string {
  if (rol === 'DOCENTE_SOLITARIO') return '/panel/docente-solitario';
  return '/panel';
}

/** Texto del estado de una publicación. */
export function etiquetaPublicacion(estado: string): string {
  const etiquetas: Record<string, string> = {
    BORRADOR: 'Borrador',
    PUBLICADA: 'En el tablero',
    CON_POSTULACIONES: 'Con postulaciones',
    EMPAREJADA: 'Con clase creada',
    CERRADA: 'Cerrada',
    VENCIDA: 'Vencida',
    CANCELADA: 'Cancelada',
  };
  return etiquetas[estado] ?? estado;
}

/** Clases del chip de estado (las mismas que usa el resto de la aplicación). */
export function claseDeEstadoPublicacion(estado: string): string {
  switch (estado) {
    case 'PUBLICADA':
    case 'EMPAREJADA':
      return 'estado aprobada';
    case 'CON_POSTULACIONES':
      return 'estado pendiente';
    case 'VENCIDA':
    case 'CANCELADA':
    case 'CERRADA':
      return 'estado cancelada';
    default:
      return 'estado';
  }
}

/** Texto del estado de una postulación. */
export function etiquetaPostulacion(estado: string): string {
  const etiquetas: Record<string, string> = {
    ENVIADA: 'Esperando respuesta',
    ACEPTADA: 'Aceptada',
    RECHAZADA: 'Rechazada',
    RETIRADA: 'Retirada',
    VENCIDA: 'Sin efecto',
  };
  return etiquetas[estado] ?? estado;
}

/** Clases del chip de una postulación. */
export function claseDePostulacion(estado: string): string {
  switch (estado) {
    case 'ACEPTADA':
      return 'estado aprobada';
    case 'ENVIADA':
      return 'estado pendiente';
    case 'RECHAZADA':
    case 'RETIRADA':
    case 'VENCIDA':
      return 'estado cancelada';
    default:
      return 'estado';
  }
}
