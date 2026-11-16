/**
 * Modelos de la ruta del docente sin institución (Fase 1 del docente solitario).
 *
 * El docente **no ve** la institución técnica que hay detrás de su cuenta: aquí
 * no aparece ningún `institucionId`. Lo que sí viaja es el estado de su clase
 * privada y, cuando existe, el identificador de la clase espejo ya formada
 * (`proyectoId`), que es la que se abre en `/proyectos/:id`.
 */

/** Estados del borrador y de su invitación privada. */
export type EstadoClaseSolitaria =
  | 'BORRADOR'
  | 'ACTIVA'
  | 'USADA'
  | 'REVOCADA'
  | 'VENCIDA'
  | 'CANCELADA';

/** Una sesión del borrador. `fechaHora` es un instante ISO en UTC. */
export interface SesionSolitaria {
  titulo: string;
  fechaHora: string;
  duracionMinutos: number;
  enlaceVirtual: string;
}

/** Una clase de la ruta solitaria, tal como la devuelve la API. */
export interface ClaseSolitaria {
  id: number;
  /** Quién es el usuario en esa clase: la creó o la aceptó. */
  rol: 'CREADOR' | 'INVITADO';
  titulo: string;
  materia: string;
  objetivo: string;
  pais: string;
  nivelEducativo: string;
  fechaInicio: string;
  fechaFin: string;
  estado: EstadoClaseSolitaria;
  expiraEn: string | null;
  sesiones: SesionSolitaria[];
  proyectoId: number | null;
  estadoProyecto: string | null;
  creadoEn: string;
  actualizadoEn: string;
  /** Solo al publicar: la URL privada aparece **una vez**. */
  url?: string;
  aviso?: string;
  // --- Cupo de docentes (fase 4) ---
  /** Docentes en total que tendrá la clase, contando al creador (2 a 4). */
  docentesMaximo: number;
  /** Cuántos han aceptado el enlace hasta ahora. */
  aceptados: number;
  /** Docentes que faltan para completar el cupo (0 = completa). */
  faltan: number;
  hayCupo: boolean;
  textoCupo: string;
}

/** Perfil del docente sin institución. */
export interface PerfilSolitario {
  id: number;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  correo: string;
  correoVerificado: boolean;
  /** Identificador interno (`SOLO-…`), **no** un documento de identidad. */
  identificadorInterno: string;
  tipoDocumento: string;
  avisoIdentificador: string;
  activo: boolean;
  pais: string;
  codigoPais: string;
  materiaPrincipal: string;
  gradoAcademico: string;
  especialidad: string;
  presentacion: string;
  perteneceALaComunidad: boolean;
}

/** Alta del docente sin institución. */
export interface RegistroDocenteSolitarioDto {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  correo: string;
  pais: string;
  codigoPais: string;
  materiaPrincipal: string;
  gradoAcademico: string;
  especialidad: string;
  presentacion?: string;
  password: string;
  aceptaAviso: boolean;
}

/** Datos de la clase en borrador (crear y editar). */
export interface ClaseSolitariaDto {
  titulo: string;
  materia: string;
  objetivo: string;
  pais: string;
  nivelEducativo: string;
  fechaInicio: string;
  fechaFin: string;
  enlaceVirtual?: string;
  requisitos?: string;
  alumnosAproximados?: number;
  zonaHoraria?: string;
  /** Cupo de la clase (fase 4): docentes en total, contando al creador (2 a 4). */
  docentesMaximo?: number;
  sesiones: {
    titulo: string;
    fechaHora: string;
    duracionMinutos?: number;
    enlaceVirtual?: string;
  }[];
}

/** Cambios del perfil: todos opcionales. */
export interface PerfilSolitarioDto {
  nombres?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  pais?: string;
  codigoPais?: string;
  materiaPrincipal?: string;
  gradoAcademico?: string;
  especialidad?: string;
  presentacion?: string;
}

/** Resumen de una clase que se abre por una invitación privada. */
export interface ResumenInvitacion {
  titulo: string;
  materia: string;
  objetivo: string;
  pais: string;
  nivelEducativo: string;
  fechaInicio: string;
  fechaFin: string;
  enlaceVirtual: string;
  requisitos: string;
  alumnosAproximados: number;
  sesiones: SesionSolitaria[];
  expiraEn: string | null;
  docenteCreador: {
    nombre: string;
    gradoAcademico: string;
    especialidad: string;
    presentacion: string;
    institucion: string;
  };
  soyElCreador: boolean;
  yaParticipo: boolean;
  // --- Cupo (fase 4) ---
  docentesMaximo: number;
  aceptados: number;
  faltan: number;
  hayCupo: boolean;
  textoCupo: string;
}

/** Niveles educativos que ofrece el formulario del borrador. */
export const NIVELES_EDUCATIVOS = [
  'Primaria',
  'Secundaria',
  'Bachillerato',
  'Técnico superior',
  'Licenciatura',
  'Posgrado',
  'Educación continua',
] as const;
