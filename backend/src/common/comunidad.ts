/**
 * **La Comunidad de Apoyo a Clases Espejo** (fase 6).
 *
 * Es la red de docentes independientes. No es una institución real y no se
 * comporta como tal:
 *
 * - no tiene agente ni secretaría, así que nadie la administra;
 * - no tiene bandera (`codigoPais` vacío y el país es un valor interno);
 * - no se ofrece como destino institucional de una solicitud;
 * - no cuenta como institución en reportes ni en certificados;
 * - no cuenta para el máximo de dos docentes por institución.
 *
 * Se identifica por su **nombre único** y por `tipo = "COMUNIDAD"`, no por un id
 * fijo: las instituciones reales ya ocupan sus ids y fijar uno nuevo a mano
 * chocaría con cualquier base que crezca.
 *
 * Las instituciones **temporales** (`esTemporal`) son el registro histórico de
 * las altas anteriores a la fase 6. No se borran y tampoco son instituciones
 * reales: siguen contando como «sin institución».
 */

export const NOMBRE_COMUNIDAD = 'Comunidad de Apoyo a Clases Espejo';

/** El `tipo` de una institución real (el valor por defecto de la columna). */
export const TIPO_INSTITUCION = 'INSTITUCION';

/** El `tipo` de la red. */
export const TIPO_COMUNIDAD = 'COMUNIDAD';

/**
 * País interno de la Comunidad. No se muestra en ninguna pantalla: la red no
 * tiene bandera ni país visible, pero el campo es obligatorio en el modelo.
 */
export const PAIS_COMUNIDAD = 'Internacional';

/** Lo mínimo que hace falta para saber de qué clase de institución se trata. */
export interface InstitucionComoPertenencia {
  tipo?: string | null;
  esTemporal?: boolean | null;
  nombre?: string | null;
}

/** Tres formas de pertenencia, que es todo lo que el producto distingue. */
export type ClaseDePertenencia = 'COMUNIDAD' | 'TEMPORAL' | 'INSTITUCION';

/**
 * De qué clase es una institución. `TEMPORAL` existe solo por el historial: las
 * altas nuevas ya no crean instituciones temporales.
 */
export function claseDePertenencia(
  institucion: InstitucionComoPertenencia | null | undefined,
): ClaseDePertenencia {
  if (!institucion) return 'TEMPORAL';
  if ((institucion.tipo ?? TIPO_INSTITUCION) === TIPO_COMUNIDAD)
    return 'COMUNIDAD';
  if (institucion.esTemporal) return 'TEMPORAL';
  return 'INSTITUCION';
}

/** ¿Es la red de docentes independientes? */
export function esComunidad(
  institucion: InstitucionComoPertenencia | null | undefined,
): boolean {
  return claseDePertenencia(institucion) === 'COMUNIDAD';
}

/**
 * ¿Es una institución real, la única que se ofrece como destino institucional y
 * la única que administra solicitudes?
 */
export function esInstitucionReal(
  institucion: InstitucionComoPertenencia | null | undefined,
): boolean {
  return claseDePertenencia(institucion) === 'INSTITUCION';
}

/** ¿Es una institución temporal del historial (o la ausencia de institución)? */
export function esInstitucionTemporal(
  institucion: InstitucionComoPertenencia | null | undefined,
): boolean {
  return claseDePertenencia(institucion) === 'TEMPORAL';
}

/**
 * ¿La pertenencia deja al docente **sin institución**? Es el caso de la red y el
 * de las instituciones temporales del historial.
 *
 * Este es el predicado que sustituye a `esTemporal` en toda la aplicación: antes
 * de la fase 6 un docente independiente colgaba de una institución temporal; a
 * partir de la fase 6 cuelga de la Comunidad, y las dos formas significan lo
 * mismo para las reglas del producto.
 */
export function esPertenenciaIndependiente(
  institucion: InstitucionComoPertenencia | null | undefined,
): boolean {
  return !esInstitucionReal(institucion);
}

/**
 * Columnas de Prisma que hay que pedir para saber de qué clase es una
 * institución. Se usa en los `select` para no olvidar `tipo` y volver a comparar
 * solo por `esTemporal`.
 */
export const PERTENENCIA_SELECT = {
  tipo: true,
  esTemporal: true,
  nombre: true,
} as const;

/**
 * Cómo se llama la pertenencia en pantalla. La red no enseña país ni bandera: se
 * muestra su nombre, que ya dice lo que es.
 */
export function nombreDePertenencia(
  institucion: InstitucionComoPertenencia | null | undefined,
): string {
  const clase = claseDePertenencia(institucion);
  if (clase === 'COMUNIDAD') {
    return institucion?.nombre?.trim() || NOMBRE_COMUNIDAD;
  }
  if (clase === 'TEMPORAL') return 'Sin institución';
  return institucion?.nombre?.trim() ?? '';
}

/**
 * ¿Esta institución puede ser **destino** de una solicitud? Solo las reales. La
 * red no es un destino: se pide a un docente concreto.
 */
export function puedeSerDestinoInstitucional(
  institucion:
    | (InstitucionComoPertenencia & {
        activa?: boolean | null;
        archivadaEn?: Date | string | null;
        estadoCace?: string | null;
      })
    | null
    | undefined,
): boolean {
  if (!institucion) return false;
  if (!esInstitucionReal(institucion)) return false;
  if (institucion.activa === false) return false;
  if (institucion.archivadaEn) return false;
  return (institucion.estadoCace ?? 'APROBADA') === 'APROBADA';
}
