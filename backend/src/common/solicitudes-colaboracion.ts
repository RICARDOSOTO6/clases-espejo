/**
 * Solicitudes directas de colaboración (fase 5).
 *
 * Una solicitud directa es una petición concreta para dar una clase con alguien:
 * a una **institución** (que asigna a un docente y ese docente confirma) o a un
 * **docente** (que responde él mismo; su institución solo se entera).
 *
 * Este archivo es la única definición de los estados, de los plazos y de quién
 * puede hacer qué. Los servicios preguntan aquí y las pantallas reciben los
 * textos ya armados.
 */

/** Estados de una solicitud, en el orden del flujo. */
export const ESTADO_SOLICITUD_BORRADOR = 'BORRADOR';
export const ESTADO_SOLICITUD_ENVIADA = 'ENVIADA';
export const ESTADO_SOLICITUD_EN_REVISION = 'EN_REVISION';
export const ESTADO_SOLICITUD_ASIGNADA = 'ASIGNADA';
export const ESTADO_SOLICITUD_ACEPTADA = 'ACEPTADA';
export const ESTADO_SOLICITUD_CLASE_CREADA = 'CLASE_CREADA';
export const ESTADO_SOLICITUD_RECHAZADA = 'RECHAZADA';
export const ESTADO_SOLICITUD_RETIRADA = 'RETIRADA';
export const ESTADO_SOLICITUD_VENCIDA = 'VENCIDA';

export const ESTADOS_SOLICITUD = [
  ESTADO_SOLICITUD_BORRADOR,
  ESTADO_SOLICITUD_ENVIADA,
  ESTADO_SOLICITUD_EN_REVISION,
  ESTADO_SOLICITUD_ASIGNADA,
  ESTADO_SOLICITUD_ACEPTADA,
  ESTADO_SOLICITUD_CLASE_CREADA,
  ESTADO_SOLICITUD_RECHAZADA,
  ESTADO_SOLICITUD_RETIRADA,
  ESTADO_SOLICITUD_VENCIDA,
] as const;

export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number];

/** Estados en los que la solicitud sigue viva (nadie la resolvió todavía). */
export const ESTADOS_ABIERTOS: string[] = [
  ESTADO_SOLICITUD_ENVIADA,
  ESTADO_SOLICITUD_EN_REVISION,
  ESTADO_SOLICITUD_ASIGNADA,
];

/** Estados en los que ya no se puede hacer nada. */
export const ESTADOS_CERRADOS: string[] = [
  ESTADO_SOLICITUD_CLASE_CREADA,
  ESTADO_SOLICITUD_RECHAZADA,
  ESTADO_SOLICITUD_RETIRADA,
  ESTADO_SOLICITUD_VENCIDA,
];

/** A quién va dirigida. */
export const DESTINO_INSTITUCION = 'INSTITUCION';
export const DESTINO_DOCENTE = 'DOCENTE';

/** Cuántas solicitudes enviadas y sin resolver puede tener un docente. */
export const MAXIMO_SOLICITUDES_PENDIENTES = 3;

/** Días que vive una solicitud sin respuesta. */
export const VIGENCIA_DIAS = 30;

/** Horas durante las que no se puede repetir una solicitud a la misma persona. */
export const HORAS_SIN_DUPLICADOS = 24;

/** Longitudes de los textos libres. */
export const MENSAJE_MINIMO = 20;
export const MENSAJE_MAXIMO = 1000;
export const MOTIVO_MAXIMO = 500;

/** Fecha de vencimiento de una solicitud enviada `ahora`. */
export function fechaDeVencimiento(ahora: Date = new Date()): Date {
  return new Date(ahora.getTime() + VIGENCIA_DIAS * 24 * 60 * 60 * 1000);
}

/** ¿La solicitud ya pasó su fecha, aunque en la base siga abierta? */
export function estaVencida(
  fila: { estado: string; expiraEn: Date | null },
  ahora: Date = new Date(),
): boolean {
  if (fila.estado === ESTADO_SOLICITUD_VENCIDA) return true;
  if (!ESTADOS_ABIERTOS.includes(fila.estado)) return false;
  return fila.expiraEn != null && fila.expiraEn.getTime() <= ahora.getTime();
}

/** El estado que se muestra: el de la base, salvo que se haya vencido. */
export function estadoVisible(
  fila: { estado: string; expiraEn: Date | null },
  ahora: Date = new Date(),
): string {
  return estaVencida(fila, ahora) ? ESTADO_SOLICITUD_VENCIDA : fila.estado;
}

/** ¿Se puede retirar? Solo el solicitante, y solo si nadie la resolvió. */
export function puedeRetirarse(estado: string): boolean {
  return ESTADOS_ABIERTOS.includes(estado);
}

/**
 * ¿Se puede resolver (aceptar, rechazar, asignar, confirmar)?
 *
 * Una solicitud vencida no se resuelve: se queda en el historial.
 */
export function puedeResolverse(estado: string): boolean {
  return ESTADOS_ABIERTOS.includes(estado);
}

/** ¿Esta transición está permitida? */
export function transicionValida(desde: string, hacia: string): boolean {
  const permitidas: Record<string, string[]> = {
    [ESTADO_SOLICITUD_BORRADOR]: [ESTADO_SOLICITUD_ENVIADA],
    [ESTADO_SOLICITUD_ENVIADA]: [
      ESTADO_SOLICITUD_EN_REVISION,
      ESTADO_SOLICITUD_ACEPTADA,
      ESTADO_SOLICITUD_RECHAZADA,
      ESTADO_SOLICITUD_RETIRADA,
      ESTADO_SOLICITUD_VENCIDA,
    ],
    [ESTADO_SOLICITUD_EN_REVISION]: [
      ESTADO_SOLICITUD_ASIGNADA,
      ESTADO_SOLICITUD_RECHAZADA,
      ESTADO_SOLICITUD_VENCIDA,
    ],
    [ESTADO_SOLICITUD_ASIGNADA]: [
      ESTADO_SOLICITUD_ACEPTADA,
      ESTADO_SOLICITUD_RECHAZADA,
      ESTADO_SOLICITUD_EN_REVISION,
      ESTADO_SOLICITUD_VENCIDA,
    ],
    [ESTADO_SOLICITUD_ACEPTADA]: [ESTADO_SOLICITUD_CLASE_CREADA],
  };
  return (permitidas[desde] ?? []).includes(hacia);
}

/** Texto del estado, para las pantallas. */
export function textoDeEstado(estado: string): string {
  const textos: Record<string, string> = {
    [ESTADO_SOLICITUD_BORRADOR]: 'Borrador',
    [ESTADO_SOLICITUD_ENVIADA]: 'Enviada, sin abrir',
    [ESTADO_SOLICITUD_EN_REVISION]: 'La institución la está revisando',
    [ESTADO_SOLICITUD_ASIGNADA]: 'Asignada, falta que el docente confirme',
    [ESTADO_SOLICITUD_ACEPTADA]: 'Aceptada, falta crear la clase',
    [ESTADO_SOLICITUD_CLASE_CREADA]: 'Clase creada',
    [ESTADO_SOLICITUD_RECHAZADA]: 'Rechazada',
    [ESTADO_SOLICITUD_RETIRADA]: 'Retirada',
    [ESTADO_SOLICITUD_VENCIDA]: 'Vencida',
  };
  return textos[estado] ?? estado;
}

/** Qué le toca hacer a cada lado, en una línea. */
export function accionPendiente(fila: {
  estado: string;
  destinoTipo: string;
  expiraEn: Date | null;
}): string {
  const estado = estadoVisible(fila);
  if (estado === ESTADO_SOLICITUD_VENCIDA)
    return 'Nadie la respondió a tiempo.';
  if (estado === ESTADO_SOLICITUD_CLASE_CREADA) return 'La clase ya existe.';
  if (estado === ESTADO_SOLICITUD_RECHAZADA) return 'No siguió adelante.';
  if (estado === ESTADO_SOLICITUD_RETIRADA) return 'La retiró quien la envió.';
  if (estado === ESTADO_SOLICITUD_ENVIADA) {
    return fila.destinoTipo === DESTINO_INSTITUCION
      ? 'La institución todavía no la ha abierto.'
      : 'El docente todavía no la ha respondido.';
  }
  if (estado === ESTADO_SOLICITUD_EN_REVISION) {
    return 'La institución la está revisando.';
  }
  if (estado === ESTADO_SOLICITUD_ASIGNADA) {
    return 'Falta que el docente asignado confirme.';
  }
  return 'Falta crear la clase.';
}
