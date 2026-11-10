/**
 * Ruta del docente sin institución (Fase 1 del docente solitario).
 *
 * Todo lo que comparten el registro, el borrador de clase, la invitación y la
 * creación formal de la clase está aquí: los estados, la vigencia del enlace,
 * el identificador interno y la validación de las sesiones del borrador. Así
 * las reglas se prueban una vez y no se repiten en cada servicio.
 *
 * La institución real sigue siendo obligatoria en el modelo (`DocenteInstitucion`,
 * `ListaAlumnos`, `SolicitudClaseEspejo`): al docente sin institución se le crea
 * una **institución técnica temporal** que nunca se muestra como si fuera una
 * institución de verdad.
 */

// --- Identificador interno (no es un documento de identidad) ---

/**
 * Prefijo del identificador que el servidor genera para el docente solitario.
 * El campo `dni` es obligatorio y único en el modelo, y en esta primera versión
 * no se le pide documento a la persona: se guarda este identificador y se marca
 * el tipo para que **nunca** se confunda con un documento verificado.
 */
export const PREFIJO_IDENTIFICADOR_SOLITARIO = 'SOLO-';

/** `tipoDocumento` de una cuenta con identificador interno. */
export const TIPO_DOCUMENTO_INTERNO = 'IDENTIFICADOR_INTERNO';

/** Texto que acompaña a estos identificadores donde aparezcan. */
export const AVISO_IDENTIFICADOR_INTERNO =
  'Identificador interno del sistema, no un documento de identidad. La CACE puede solicitar identificación antes de emitir un certificado.';

/** Genera el identificador interno: `SOLO-` + 20 hex aleatorios. */
export function identificadorInterno(aleatorio: () => Buffer): string {
  return `${PREFIJO_IDENTIFICADOR_SOLITARIO}${aleatorio().toString('hex')}`;
}

// --- Institución técnica temporal ---

/** Etiqueta con la que se nombra a quien no tiene institución. */
export const ETIQUETA_DOCENTE_INDEPENDIENTE = 'Docente independiente';

/**
 * Nombre de la institución técnica. Lleva el nombre de la persona como pista
 * para la CACE (es lo único que la distingue en su panel), pero nunca se
 * muestra en catálogos ni en certificados: allí se usa la etiqueta de docente
 * independiente y el sello de la CACE.
 */
export function nombreInstitucionTemporal(nombrePersona: string): string {
  const nombre = (nombrePersona ?? '').trim().replace(/\s+/g, ' ');
  return `${ETIQUETA_DOCENTE_INDEPENDIENTE} · ${nombre}`.slice(0, 120);
}

// --- Estados de la invitación de clase ---

/** El docente todavía está armando la clase. No hay URL. */
export const ESTADO_INVITACION_BORRADOR = 'BORRADOR';
/** Publicada: hay URL privada y sigue vigente. */
export const ESTADO_INVITACION_ACTIVA = 'ACTIVA';
/** Otro docente la aceptó: la clase espejo existe. */
export const ESTADO_INVITACION_USADA = 'USADA';
/** El creador invalidó la URL antes de que se usara. */
export const ESTADO_INVITACION_REVOCADA = 'REVOCADA';
/** Pasó la vigencia sin que nadie la aceptara. */
export const ESTADO_INVITACION_VENCIDA = 'VENCIDA';
/** El creador canceló el borrador publicado: la URL ya no sirve. */
export const ESTADO_INVITACION_CANCELADA = 'CANCELADA';

export const ESTADOS_INVITACION_CLASE = [
  ESTADO_INVITACION_BORRADOR,
  ESTADO_INVITACION_ACTIVA,
  ESTADO_INVITACION_USADA,
  ESTADO_INVITACION_REVOCADA,
  ESTADO_INVITACION_VENCIDA,
  ESTADO_INVITACION_CANCELADA,
] as const;

export type EstadoInvitacionClase = (typeof ESTADOS_INVITACION_CLASE)[number];

// --- Reglas del borrador ---

/** Vigencia de la URL privada desde que se publica. */
export const VIGENCIA_INVITACION_MS = 7 * 24 * 60 * 60 * 1000;

/** Tope de sesiones por clase en esta fase. */
export const MAXIMO_SESIONES = 12;

/** Límites de los textos del borrador, en caracteres. */
export const TITULO_MINIMO = 5;
export const TITULO_MAXIMO = 120;
export const OBJETIVO_MINIMO = 20;
export const OBJETIVO_MAXIMO = 2000;
export const PRESENTACION_MAXIMA = 500;

/** Duración por defecto de una sesión, en minutos. */
export const DURACION_SESION_POR_DEFECTO = 60;

/** Una sesión tal como se guarda en el borrador (`sesionesJson`). */
export interface SesionBorrador {
  titulo: string;
  /** Instante ISO en UTC del comienzo. */
  fechaHora: string;
  duracionMinutos: number;
  enlaceVirtual: string;
}

/**
 * Comprueba las sesiones de un borrador y devuelve el problema encontrado, o
 * `null` si están bien.
 *
 * Se valida en el servicio (no solo en el DTO) porque las sesiones llegan en un
 * arreglo anidado y las reglas dependen del conjunto: al menos una, en orden
 * cronológico y todas futuras. Publicar vuelve a llamarla, porque un borrador
 * guardado hace días puede tener ya sesiones en el pasado.
 */
export function problemaDeSesiones(
  sesiones: SesionBorrador[],
  ahora: Date = new Date(),
): string | null {
  if (!Array.isArray(sesiones) || sesiones.length === 0) {
    return 'La clase necesita al menos una sesión.';
  }
  if (sesiones.length > MAXIMO_SESIONES) {
    return `En esta fase una clase puede tener como máximo ${MAXIMO_SESIONES} sesiones.`;
  }

  let anterior = 0;
  for (let indice = 0; indice < sesiones.length; indice += 1) {
    const sesion = sesiones[indice];
    const numero = indice + 1;
    if (!sesion?.titulo?.trim()) {
      return `La sesión ${numero} necesita un título.`;
    }
    const momento = new Date(sesion.fechaHora);
    if (isNaN(momento.getTime())) {
      return `La sesión ${numero} no tiene una fecha y hora válidas.`;
    }
    if (momento.getTime() <= ahora.getTime()) {
      return `La sesión ${numero} tiene que ser en el futuro.`;
    }
    if (momento.getTime() < anterior) {
      return `Las sesiones deben ir en orden cronológico: la sesión ${numero} es anterior a la ${numero - 1}.`;
    }
    anterior = momento.getTime();
    const duracion = sesion.duracionMinutos ?? DURACION_SESION_POR_DEFECTO;
    if (!Number.isInteger(duracion) || duracion < 15 || duracion > 480) {
      return `La duración de la sesión ${numero} debe estar entre 15 y 480 minutos.`;
    }
  }
  return null;
}

/**
 * Normaliza lo que llega del cliente a la forma que se guarda: instante ISO en
 * UTC, duración con su valor por defecto y sin espacios de más. Lanza si una
 * fecha no se entiende (el DTO ya la rechaza antes, esto es la red de abajo).
 */
export function normalizarSesiones(entrada: unknown): SesionBorrador[] {
  if (!Array.isArray(entrada)) return [];
  return entrada.map((cruda: any) => {
    const fecha = new Date(cruda?.fechaHora);
    const duracion = Number(cruda?.duracionMinutos);
    return {
      titulo: String(cruda?.titulo ?? '').trim(),
      fechaHora: isNaN(fecha.getTime())
        ? String(cruda?.fechaHora ?? '')
        : fecha.toISOString(),
      duracionMinutos: Number.isFinite(duracion)
        ? Math.trunc(duracion)
        : DURACION_SESION_POR_DEFECTO,
      enlaceVirtual: String(cruda?.enlaceVirtual ?? '').trim(),
    };
  });
}

/** Lee `sesionesJson` de la base sin confiar en su forma. */
export function sesionesGuardadas(valor: unknown): SesionBorrador[] {
  return normalizarSesiones(valor);
}

/**
 * Vencimiento perezoso: una invitación `ACTIVA` cuya fecha ya pasó se trata
 * como `VENCIDA` sin escribir en la base. Guardar el cambio en una lectura
 * ensuciaría la auditoría cada vez que alguien abre el enlace.
 */
export function estaVencida(
  invitacion: { estado: string; expiraEn: Date | null },
  ahora: Date = new Date(),
): boolean {
  return (
    invitacion.estado === ESTADO_INVITACION_ACTIVA &&
    invitacion.expiraEn != null &&
    invitacion.expiraEn.getTime() <= ahora.getTime()
  );
}

/** Clave estable de una materia a partir de su nombre («Matemáticas» → `MATEMATICAS`). */
export function claveDeMateria(nombre: string): string {
  const limpio = (nombre ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (limpio || 'MATERIA').slice(0, 40);
}

/** Periodo escolar con el que se firma la asignación del docente solitario. */
export function periodoEscolarActual(ahora: Date = new Date()): string {
  return String(ahora.getFullYear());
}
