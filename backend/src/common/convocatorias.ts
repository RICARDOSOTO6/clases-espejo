/**
 * Reglas de **«Buscar par»** (fase 2): estados, vigencia, filtros y el texto
 * público de una publicación.
 *
 * Vive aparte de los servicios por el mismo motivo que las reglas de la fase 1:
 * aquí están las decisiones que se prueban una vez (estados que puede tomar una
 * publicación, cuándo vence, qué texto no se publica) y los dos servicios
 * —publicaciones y postulaciones— las usan sin repetirlas.
 */

// --- Estados de la publicación ---

/** Solo la ve quien la creó. */
export const ESTADO_CONVOCATORIA_BORRADOR = 'BORRADOR';
/** En el tablero, sin postulaciones pendientes. */
export const ESTADO_CONVOCATORIA_PUBLICADA = 'PUBLICADA';
/** En el tablero y con al menos una postulación esperando decisión. */
export const ESTADO_CONVOCATORIA_CON_POSTULACIONES = 'CON_POSTULACIONES';
/** Se aceptó una postulación y la clase con dos docentes ya existe. */
export const ESTADO_CONVOCATORIA_EMPAREJADA = 'EMPAREJADA';
/** El publicador la cerró sin aceptar a nadie. */
export const ESTADO_CONVOCATORIA_CERRADA = 'CERRADA';
/** Pasó su fecha de vigencia (se calcula al leer). */
export const ESTADO_CONVOCATORIA_VENCIDA = 'VENCIDA';
/** El publicador la canceló. */
export const ESTADO_CONVOCATORIA_CANCELADA = 'CANCELADA';

export const ESTADOS_CONVOCATORIA = [
  ESTADO_CONVOCATORIA_BORRADOR,
  ESTADO_CONVOCATORIA_PUBLICADA,
  ESTADO_CONVOCATORIA_CON_POSTULACIONES,
  ESTADO_CONVOCATORIA_EMPAREJADA,
  ESTADO_CONVOCATORIA_CERRADA,
  ESTADO_CONVOCATORIA_VENCIDA,
  ESTADO_CONVOCATORIA_CANCELADA,
] as const;

/** Estados que aparecen en el tablero (si además no venció ni está oculta). */
export const ESTADOS_EN_TABLERO: string[] = [
  ESTADO_CONVOCATORIA_PUBLICADA,
  ESTADO_CONVOCATORIA_CON_POSTULACIONES,
];

/** Estados que cuentan como «publicaciones activas» para el tope por docente. */
export const ESTADOS_ACTIVOS: string[] = ESTADOS_EN_TABLERO;

/** Estados en los que la publicación ya no recibe postulaciones. */
export const ESTADOS_CERRADOS: string[] = [
  ESTADO_CONVOCATORIA_EMPAREJADA,
  ESTADO_CONVOCATORIA_CERRADA,
  ESTADO_CONVOCATORIA_VENCIDA,
  ESTADO_CONVOCATORIA_CANCELADA,
];

// --- Estados de la postulación ---

export const ESTADO_POSTULACION_ENVIADA = 'ENVIADA';
export const ESTADO_POSTULACION_ACEPTADA = 'ACEPTADA';
export const ESTADO_POSTULACION_RECHAZADA = 'RECHAZADA';
export const ESTADO_POSTULACION_RETIRADA = 'RETIRADA';
export const ESTADO_POSTULACION_VENCIDA = 'VENCIDA';

export const ESTADOS_POSTULACION = [
  ESTADO_POSTULACION_ENVIADA,
  ESTADO_POSTULACION_ACEPTADA,
  ESTADO_POSTULACION_RECHAZADA,
  ESTADO_POSTULACION_RETIRADA,
  ESTADO_POSTULACION_VENCIDA,
] as const;

// --- Límites de la fase ---

/** Tope de publicaciones activas por docente. */
export const MAXIMO_PUBLICACIONES_ACTIVAS = 3;

/** Vigencia por defecto de una publicación, en días. */
export const VIGENCIA_DIAS_POR_DEFECTO = 30;

/** Vigencia que se puede pedir al publicar (el formulario ofrece 30). */
export const VIGENCIA_DIAS_MINIMA = 1;
export const VIGENCIA_DIAS_MAXIMA = 90;

/** Tope de sesiones de una publicación (el mismo que en la fase 1). */
export const MAXIMO_SESIONES = 12;

/** Largo del mensaje de una postulación. */
export const MENSAJE_POSTULACION_MAXIMO = 1000;
export const MENSAJE_POSTULACION_MINIMO = 40;

/** Modalidades que se ofrecen en el formulario. */
export const MODALIDADES = ['Virtual', 'Presencial', 'Mixta'] as const;

// --- Fechas ---

/** Días que faltan para que venza (negativo si ya venció). */
export function diasParaVencer(
  expiraEn: Date | null,
  ahora: Date = new Date(),
): number | null {
  if (!expiraEn) return null;
  return Math.ceil(
    (expiraEn.getTime() - ahora.getTime()) / (24 * 60 * 60 * 1000),
  );
}

/**
 * Vencimiento perezoso, igual que la invitación privada de la fase 1: se
 * calcula al leer y no se escribe en cada visita.
 */
export function estaVencida(
  convocatoria: { estado: string; expiraEn: Date | null },
  ahora: Date = new Date(),
): boolean {
  return (
    (convocatoria.estado === ESTADO_CONVOCATORIA_PUBLICADA ||
      convocatoria.estado === ESTADO_CONVOCATORIA_CON_POSTULACIONES) &&
    convocatoria.expiraEn != null &&
    convocatoria.expiraEn.getTime() <= ahora.getTime()
  );
}

/** Fecha de caducidad que se guarda al publicar. */
export function fechaDeVencimiento(
  dias: number,
  ahora: Date = new Date(),
): Date {
  return new Date(ahora.getTime() + dias * 24 * 60 * 60 * 1000);
}

/** El estado que se enseña: el de la base, salvo que ya haya vencido. */
export function estadoVisible(
  convocatoria: { estado: string; expiraEn: Date | null },
  ahora: Date = new Date(),
): string {
  // Una publicación oculta por la CACE conserva su estado: la ocultación es un
  // flag, no un estado, y así no se pierde el historial.
  return estaVencida(convocatoria, ahora)
    ? ESTADO_CONVOCATORIA_VENCIDA
    : convocatoria.estado;
}

/** ¿Se puede publicar un borrador (o republicar uno vencido o cancelado)? */
export function puedePublicarse(convocatoria: {
  estado: string;
  expiraEn: Date | null;
}): boolean {
  return [
    ESTADO_CONVOCATORIA_BORRADOR,
    ESTADO_CONVOCATORIA_CERRADA,
    ESTADO_CONVOCATORIA_VENCIDA,
    ESTADO_CONVOCATORIA_CANCELADA,
  ].includes(estadoVisible(convocatoria));
}

// --- Texto público ---

/**
 * Nada de datos de contacto en lo que ve todo el mundo: el emparejamiento se
 * habla dentro de la plataforma. Se rechazan correos, teléfonos largos y
 * enlaces, que son las tres formas de saltarse esa regla.
 */
const PATRONES_CONTACTO: { patron: RegExp; motivo: string }[] = [
  {
    patron: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
    motivo: 'un correo electrónico',
  },
  {
    patron: /https?:\/\/|www\./i,
    motivo: 'un enlace',
  },
  {
    patron: /(?:\+?\d[\s().-]?){9,}/,
    motivo: 'un número de teléfono',
  },
];

/**
 * Devuelve el problema encontrado en un texto público, o `null` si está bien.
 * Se aplica al objetivo, a los requisitos y al mensaje de la postulación.
 */
export function problemaDeTextoPublico(texto: string): string | null {
  const valor = texto ?? '';
  for (const { patron, motivo } of PATRONES_CONTACTO) {
    if (patron.test(valor)) {
      return `El texto público no puede incluir ${motivo}: el contacto se habla dentro de la plataforma, por el mensaje de la postulación.`;
    }
  }
  return null;
}

// --- Filtros del tablero ---

/** Lo que puede pedir el tablero en la URL. */
export interface FiltrosTablero {
  texto?: string;
  pais?: string;
  idioma?: string;
  nivelEducativo?: string;
  modalidad?: string;
  /** `YYYY-MM-DD`: publicaciones cuya fecha de inicio es igual o posterior. */
  desde?: string;
  /** `YYYY-MM-DD`: publicaciones cuya fecha de inicio es igual o anterior. */
  hasta?: string;
  /** Nombre del docente o de la institución. */
  quien?: string;
  /** Solo las que todavía no tienen clase (todas las del tablero lo cumplen). */
  conCupo?: boolean;
  orden?: OrdenTablero;
}

export type OrdenTablero = 'recientes' | 'porVencer' | 'inicio';

export const ORDENES_TABLERO: OrdenTablero[] = [
  'recientes',
  'porVencer',
  'inicio',
];

/** Normaliza y acota los filtros que llegan por la URL (nunca lanza). */
export function normalizarFiltros(
  entrada: Record<string, unknown>,
): FiltrosTablero {
  /**
   * Solo se aceptan textos y números: un `?texto[algo]=x` llega como objeto y
   * `String(objeto)` sería `[object Object]`, basura silenciosa.
   */
  const valorDe = (clave: string): string => {
    const crudo = entrada[clave];
    if (typeof crudo === 'string') return crudo;
    if (typeof crudo === 'number' && Number.isFinite(crudo)) {
      return String(crudo);
    }
    return '';
  };
  const texto = (clave: string, maximo = 120): string | undefined => {
    const valor = valorDe(clave).trim();
    return valor ? valor.slice(0, maximo) : undefined;
  };
  const fecha = (clave: string): string | undefined => {
    const valor = texto(clave, 10);
    return valor && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : undefined;
  };
  const orden = valorDe('orden').trim() as OrdenTablero;

  return {
    texto: texto('texto'),
    pais: texto('pais', 80),
    idioma: texto('idioma', 40),
    nivelEducativo: texto('nivelEducativo', 80),
    modalidad: texto('modalidad', 40),
    desde: fecha('desde'),
    hasta: fecha('hasta'),
    quien: texto('quien', 120),
    conCupo: valorDe('conCupo').trim() === 'true' ? true : undefined,
    orden: ORDENES_TABLERO.includes(orden) ? orden : 'recientes',
  };
}

/**
 * El `orderBy` de Prisma que corresponde al orden pedido. Se aísla aquí para
 * que la API y las pruebas hablen del mismo criterio.
 */
export function ordenDePrisma(orden: OrdenTablero | undefined): {
  publicadaEn?: 'asc' | 'desc';
  expiraEn?: 'asc' | 'desc';
  fechaInicio?: 'asc' | 'desc';
} {
  switch (orden) {
    case 'porVencer':
      return { expiraEn: 'asc' };
    case 'inicio':
      return { fechaInicio: 'asc' };
    default:
      return { publicadaEn: 'desc' };
  }
}

/** Vigencia pedida, acotada al rango permitido (y 30 días si no se pide). */
export function vigenciaAcotada(dias: number | undefined): number {
  const valor = Number(dias);
  if (!Number.isFinite(valor)) return VIGENCIA_DIAS_POR_DEFECTO;
  return Math.min(
    VIGENCIA_DIAS_MAXIMA,
    Math.max(VIGENCIA_DIAS_MINIMA, Math.trunc(valor)),
  );
}
