/**
 * Tipos y utilidades de presentación del asistente de reglas.
 *
 * La evaluación vive en el backend (`POST /asistente-reglas/evaluar`); aquí
 * solo se describen las sugerencias y se cuenta su resumen para la cabecera.
 */

export type TonoAsistente = 'error' | 'aviso' | 'sugerencia' | 'ok';

export type ParcheAsistente = Record<string, string | number | null>;

export interface SugerenciaAsistente {
  /** Identificador estable de la regla, visible para poder auditarla. */
  codigo: string;
  tono: TonoAsistente;
  titulo: string;
  detalle: string;
  /** Si existe, la interfaz muestra un botón para aplicar estos valores. */
  parche?: ParcheAsistente;
  accion?: string;
}

export interface AsignacionAsistente {
  id: number;
  institucion: string;
  materia: string;
}

export interface ContextoAsistenteSolicitud {
  asignaciones: AsignacionAsistente[];
  origenSeleccionadoId: number | null;
  institucionDestinoId: number | null;
  destinoNombre: string;
  destinoEsComunidad: boolean;
  docenteDestinoSeleccionado: boolean;
  materiaDestinoSeleccionada: boolean;
  titulo: string;
  objetivo: string;
  fechaPropuesta: string;
  fechaHoy: string;
  fechaMinima: string;
  diasMinimos: number;
}

export interface ContextoAsistentePlanificacion {
  tituloClase: string;
  objetivosAcordados: string;
  temasAcordados: string;
  metodologia: string;
  plataforma: string;
}

export interface ContextoAsistentePostulacion {
  tituloPublicacion: string;
  mensaje: string;
  afiliacionesIds: number[];
  afiliacionSeleccionadaId: number | null;
  mensajeMinimo: number;
  mensajeMaximo: number;
}

export interface ContextoAsistentePublicacion {
  afiliaciones: { id: number; nombre: string }[];
  afiliacionSeleccionadaId: number | null;
  titulo: string;
  materia: string;
  nivelEducativo: string;
  objetivo: string;
  fechaInicio: string;
  fechaFin: string;
  fechaHoy: string;
  sesiones: { titulo: string; fecha: string; enlaceVirtual: string }[];
}

/** Resumen corto para la cabecera del asistente. */
export function resumenDeSugerencias(sugerencias: readonly SugerenciaAsistente[]): string {
  const errores = sugerencias.filter((s) => s.tono === 'error').length;
  const avisos = sugerencias.filter((s) => s.tono === 'aviso').length;
  const propuestas = sugerencias.filter((s) => s.parche && s.tono !== 'ok').length;
  if (errores === 0 && avisos === 0 && propuestas === 0) {
    return 'No encontré pendientes en este formulario.';
  }
  return [
    errores ? `${errores} error${errores === 1 ? '' : 'es'}` : '',
    avisos ? `${avisos} aviso${avisos === 1 ? '' : 's'}` : '',
    propuestas ? `${propuestas} propuesta${propuestas === 1 ? '' : 's'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
