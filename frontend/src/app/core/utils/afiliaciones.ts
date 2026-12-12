import { Perfil } from '../models/auth.models';

/** Una afiliación activa del docente, tal como la devuelve `/usuarios/me`. */
export type AfiliacionActual = NonNullable<Perfil['docente']>['instituciones'][number];

/** Solo las afiliaciones activas: las históricas no se ofrecen como contexto. */
export function afiliacionesActivas(perfil: Perfil | null): AfiliacionActual[] {
  return (perfil?.docente?.instituciones ?? []).filter((fila) => fila.activo);
}

/**
 * Etiqueta corta para elegir contexto. La Comunidad no se mezcla con una
 * institución real: el nombre de la institución ya la identifica.
 */
export function etiquetaAfiliacion(afiliacion: AfiliacionActual): string {
  if (afiliacion.institucion.tipo === 'COMUNIDAD') {
    return 'Comunidad de Apoyo para Clases Espejo';
  }
  return afiliacion.institucion.nombre || 'Institución';
}

/**
 * Valor por defecto del selector:
 * - una sola afiliación: se elige sola;
 * - varias: no se adivina, el docente debe elegir;
 * - ninguna: no hay contexto válido.
 */
export function afiliacionPorDefecto(afiliaciones: readonly AfiliacionActual[]): number | null {
  return afiliaciones.length === 1 ? afiliaciones[0].id : null;
}
