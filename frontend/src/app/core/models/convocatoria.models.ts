/**
 * Modelos de «Buscar par» (fase 2).
 *
 * Lo que llega al navegador **nunca** lleva datos de contacto: ni correo, ni
 * teléfono, ni documento. El emparejamiento se habla con el mensaje de la
 * postulación.
 */

/** Estados de una publicación, tal como los enseña la API. */
export type EstadoPublicacion =
  | 'BORRADOR'
  | 'PUBLICADA'
  | 'CON_POSTULACIONES'
  | 'EMPAREJADA'
  | 'CERRADA'
  | 'VENCIDA'
  | 'CANCELADA';

/** Estados de una postulación. */
export type EstadoPostulacion = 'ENVIADA' | 'ACEPTADA' | 'RECHAZADA' | 'RETIRADA' | 'VENCIDA';

export interface SesionPublicacion {
  titulo: string;
  fechaHora: string;
  duracionMinutos: number;
  enlaceVirtual: string;
}

export interface Postulacion {
  id: number;
  estado: EstadoPostulacion;
  mensaje: string;
  motivo: string;
  creadoEn: string;
  resueltaEn: string | null;
  docente: {
    nombre: string;
    pais: string;
    institucion: string | null;
    gradoAcademico: string;
    especialidad: string;
  };
}

/** Una publicación del tablero o de «mis publicaciones». */
export interface Publicacion {
  id: number;
  estado: EstadoPublicacion;
  /** Cupo de docentes de la clase (fase 4). */
  docentesMaximo: number;
  /** Docentes que ya tiene: el creador y los aceptados. */
  docentesActuales: number;
  /** Lugares que quedan (0 = clase completa). */
  lugaresDisponibles: number;
  /** «Falta 1 docente», «Clase completa»… */
  textoCupo: string;
  titulo: string;
  materia: string;
  nivelEducativo: string;
  objetivo: string;
  pais: string;
  idioma: string;
  modalidad: string;
  fechaInicio: string;
  fechaFin: string;
  sesiones: SesionPublicacion[];
  alumnosAproximados: number;
  requisitos: string;
  publicadaEn: string | null;
  expiraEn: string | null;
  diasParaVencer: number | null;
  cerradaEn: string | null;
  motivoCierre: string;
  docente: {
    nombre: string;
    pais: string;
    /** Institución real; nula cuando el docente no tiene institución. */
    institucion: string | null;
    gradoAcademico: string;
    especialidad: string;
    presentacion: string;
  };
  postulacionesPendientes: number;
  soyElCreador: boolean;
  miPostulacion: {
    id: number;
    estado: EstadoPostulacion;
    mensaje: string;
    creadoEn: string;
  } | null;
  oculta?: boolean;
  motivoOculta?: string;
  solicitudId: number | null;
  proyectoId: number | null;
  creadoEn: string;
  actualizadoEn: string;
  postulaciones?: Postulacion[];
}

/** Lo que se envía al crear o editar una publicación. */
export interface PublicacionDto {
  docenteInstitucionId?: number;
  titulo: string;
  materia: string;
  nivelEducativo: string;
  objetivo: string;
  pais: string;
  idioma?: string;
  modalidad?: string;
  fechaInicio: string;
  fechaFin: string;
  alumnosAproximados?: number;
  requisitos?: string;
  vigenciaDias?: number;
  /** Cupo de la clase (fase 4): docentes en total, contando al creador (2 a 4). */
  docentesMaximo?: number;
  zonaHoraria?: string;
  sesiones: {
    titulo: string;
    fechaHora: string;
    duracionMinutos?: number;
    enlaceVirtual?: string;
  }[];
}

/** Filtros del tablero (se mandan como query string). */
export interface FiltrosTablero {
  texto?: string;
  pais?: string;
  idioma?: string;
  nivelEducativo?: string;
  modalidad?: string;
  desde?: string;
  hasta?: string;
  quien?: string;
  orden?: 'recientes' | 'porVencer' | 'inicio';
}

/** Una publicación en el listado de moderación de la CACE. */
export interface PublicacionModerada {
  id: number;
  estado: EstadoPublicacion;
  titulo: string;
  materia: string;
  pais: string;
  publicadaEn: string | null;
  expiraEn: string | null;
  cerradaEn: string | null;
  motivoCierre: string;
  oculta: boolean;
  motivoOculta: string;
  ocultaEn: string | null;
  proyectoId: number | null;
  creadoEn: string;
  docente: {
    id: number;
    nombre: string;
    correo: string;
    activo: boolean;
    institucion: string | null;
  };
  postulaciones: {
    id: number;
    estado: EstadoPostulacion;
    mensaje: string;
    motivo: string;
    creadoEn: string;
    resueltaEn: string | null;
    docente: { id: number; nombre: string; correo: string };
  }[];
  totalPostulaciones: number;
}

/** Modalidades de la lista cerrada. */
export const MODALIDADES_PUBLICACION = ['Virtual', 'Presencial', 'Mixta'] as const;

/** Niveles educativos, los mismos de la fase 1. */
export const NIVELES_PUBLICACION = [
  'Primaria',
  'Secundaria',
  'Bachillerato',
  'Técnico superior',
  'Licenciatura',
  'Posgrado',
  'Educación continua',
] as const;
