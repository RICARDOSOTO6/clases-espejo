/**
 * Reglas del **cupo de docentes** de una clase espejo (fase 4).
 *
 * Hasta la fase 3 una clase tenía exactamente dos docentes. Ahora el creador
 * elige el cupo —2, 3 o 4— y la clase se va llenando por la URL privada o por las
 * postulaciones de «Buscar par».
 *
 * Este archivo es **la única definición** de esas reglas: los servicios preguntan
 * aquí y el frontend recibe ya calculado el cupo, los aceptados y los lugares que
 * quedan. Nada de esto se guarda como estado: se deriva de los docentes de la
 * clase, para no tener el mismo dato en dos sitios.
 */

/** Mínimo de docentes de una clase espejo (el de siempre). */
export const DOCENTES_MINIMO = 2;

/** Máximo de docentes en esta entrega. */
export const DOCENTES_MAXIMO = 4;

/** Cuántos docentes puede aportar como máximo una misma institución real. */
export const MAXIMO_DOCENTES_POR_INSTITUCION = 2;

/** Roles de participante que cuentan como docentes plenos. */
export const ROLES_QUE_CUENTAN = ['ORIGEN', 'DESTINO', 'COLABORADORA'];

/** ¿El número que llegó sirve como cupo? (entero entre 2 y 4). */
export function esCupoValido(valor: unknown): boolean {
  const numero = Number(valor);
  return (
    Number.isInteger(numero) &&
    numero >= DOCENTES_MINIMO &&
    numero <= DOCENTES_MAXIMO
  );
}

/** El cupo que se guarda: el pedido si es válido; si no, el mínimo. */
export function cupoAcotado(
  valor: unknown,
  porDefecto = DOCENTES_MINIMO,
): number {
  if (esCupoValido(valor)) return Number(valor);
  return porDefecto;
}

/**
 * Invitados que admite un enlace privado.
 *
 * La invitación guarda **cuántos docentes más** puede sumar (`cupoMaximo`), no el
 * total: así las invitaciones históricas, que valen para un docente, siguen
 * funcionando con su valor por defecto de 1.
 */
export function invitadosDelCupo(docentesMaximo: number): number {
  return Math.max(1, cupoAcotado(docentesMaximo) - 1);
}

/** El total de docentes a partir de los invitados de un enlace. */
export function totalDeInvitados(invitados: number): number {
  return cupoAcotado(invitados + 1);
}

/** Cuántos docentes faltan para completar el cupo (0 = completa). */
export function faltantes(cupo: number, docentes: number): number {
  return Math.max(0, cupoAcotado(cupo) - Math.max(0, docentes));
}

/** ¿La clase ya tiene todos los docentes de su cupo? */
export function estaCompleta(cupo: number, docentes: number): boolean {
  return docentes >= cupoAcotado(cupo);
}

/** Texto corto del cupo: «Falta 1 docente», «Clase completa»… */
export function textoDeCupo(cupo: number, docentes: number): string {
  const quedan = faltantes(cupo, docentes);
  if (quedan === 0) return 'Clase completa';
  if (quedan === 1) return 'Falta 1 docente';
  return `Faltan ${quedan} docentes`;
}

/** «2 de 4 docentes», para las pantallas. */
export function textoDeOcupacion(cupo: number, docentes: number): string {
  return `${docentes} de ${cupoAcotado(cupo)} docentes`;
}

/**
 * ¿Se puede sumar a este docente?
 *
 * Se comprueba todo lo que la guía pide antes de aceptar a nadie:
 *
 * - que la clase no esté completa;
 * - que el docente no esté ya dentro;
 * - que su institución no haya llegado a su tope.
 *
 * Devuelve el motivo del «no» en texto, listo para el mensaje de error, y nulo
 * cuando sí se puede.
 */
export function problemaParaSumarDocente(entrada: {
  cupo: number;
  docentes: number;
  yaEstaDentro: boolean;
  /** Docentes ya aceptados que aporta la institución de quien quiere entrar. */
  docentesDeSuInstitucion: number;
  /** Una institución técnica temporal es de un solo docente: no cuenta. */
  esIndependiente?: boolean;
}): string | null {
  const cupo = cupoAcotado(entrada.cupo);
  if (entrada.yaEstaDentro) {
    return 'Ese docente ya forma parte de esta clase.';
  }
  if (entrada.docentes >= cupo) {
    return 'La clase ya tiene todos los docentes de su cupo.';
  }
  if (
    !entrada.esIndependiente &&
    entrada.docentesDeSuInstitucion >= MAXIMO_DOCENTES_POR_INSTITUCION
  ) {
    return `Una institución puede aportar como máximo ${MAXIMO_DOCENTES_POR_INSTITUCION} docentes a la misma clase.`;
  }
  return null;
}

/**
 * Cómo se reparte un cupo entre instituciones: cuántos docentes puede aportar
 * cada una. Sirve para explicar la regla en las pantallas sin repetir números.
 */
export function maximoPorInstitucion(cupo: number): number {
  return Math.min(MAXIMO_DOCENTES_POR_INSTITUCION, cupoAcotado(cupo));
}
