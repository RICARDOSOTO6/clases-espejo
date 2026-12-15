/**
 * Catálogo de reglas del asistente.
 *
 * Cada entrada existe una sola vez en `REGLA_ASISTENTE`; el servicio la crea al
 * vuelo si falta. La lógica que produce los avisos está en `reglas.logic.ts`.
 */

export type AmbitoAsistente =
  'SOLICITUD' | 'PLANIFICACION' | 'PUBLICACION' | 'POSTULACION';

export const AMBITOS_ASISTENTE: readonly AmbitoAsistente[] = [
  'SOLICITUD',
  'PLANIFICACION',
  'PUBLICACION',
  'POSTULACION',
];

export interface ReglaCatalogo {
  codigo: string;
  ambito: AmbitoAsistente;
  titulo: string;
  detalle: string;
  tono: 'error' | 'aviso' | 'sugerencia' | 'ok';
  orden: number;
}

function regla(
  codigo: string,
  ambito: AmbitoAsistente,
  tono: ReglaCatalogo['tono'],
  titulo: string,
  detalle: string,
): Omit<ReglaCatalogo, 'orden'> {
  return { codigo, ambito, tono, titulo, detalle };
}

const BASE: Omit<ReglaCatalogo, 'orden'>[] = [
  // --- Nueva solicitud ---
  regla(
    'SOL-ORIGEN-00',
    'SOLICITUD',
    'error',
    'Sin asignación activa',
    'El docente necesita una asignación para enviar la solicitud.',
  ),
  regla(
    'SOL-ORIGEN-01',
    'SOLICITUD',
    'sugerencia',
    'Usar la única asignación',
    'Propone la única afiliación activa.',
  ),
  regla(
    'SOL-ORIGEN-02',
    'SOLICITUD',
    'aviso',
    'Elegir afiliación de origen',
    'Con varias afiliaciones no se adivina cuál usar.',
  ),
  regla(
    'SOL-ORIGEN-03',
    'SOLICITUD',
    'error',
    'Afiliación de origen no disponible',
    'La afiliación seleccionada ya no está activa.',
  ),
  regla(
    'SOL-DESTINO-01',
    'SOLICITUD',
    'aviso',
    'Elegir destino',
    'Falta institución o docente de destino.',
  ),
  regla(
    'SOL-DESTINO-02',
    'SOLICITUD',
    'error',
    'La Comunidad no asigna docente',
    'En la red hay que elegir a la persona concreta.',
  ),
  regla(
    'SOL-MATERIA-01',
    'SOLICITUD',
    'sugerencia',
    'Indicar materia destino',
    'Elegir la materia del destino si se conoce.',
  ),
  regla(
    'SOL-FECHA-01',
    'SOLICITUD',
    'aviso',
    'Falta fecha propuesta',
    'Propone la primera fecha hábil.',
  ),
  regla(
    'SOL-FECHA-02',
    'SOLICITUD',
    'error',
    'Fecha inválida',
    'La fecha no tiene formato de calendario.',
  ),
  regla(
    'SOL-FECHA-03',
    'SOLICITUD',
    'error',
    'Fecha pasada',
    'La fecha propuesta ya pasó.',
  ),
  regla(
    'SOL-FECHA-04',
    'SOLICITUD',
    'error',
    'Antelación mínima',
    'La fecha no cumple los días mínimos de antelación.',
  ),
  regla(
    'SOL-FECHA-05',
    'SOLICITUD',
    'aviso',
    'Fecha en fin de semana',
    'Propone el siguiente día hábil.',
  ),
  regla(
    'SOL-TITULO-01',
    'SOLICITUD',
    'sugerencia',
    'Título sugerido',
    'Propone un título base editable.',
  ),
  regla(
    'SOL-OBJETIVO-01',
    'SOLICITUD',
    'sugerencia',
    'Objetivo sugerido',
    'Propone un objetivo base editable.',
  ),
  regla(
    'SOL-LISTO-01',
    'SOLICITUD',
    'ok',
    'Solicitud lista',
    'La solicitud no tiene pendientes.',
  ),

  // --- Planificación ---
  regla(
    'PLAN-OBJETIVO-01',
    'PLANIFICACION',
    'aviso',
    'Faltan objetivos acordados',
    'Propone un objetivo base editable.',
  ),
  regla(
    'PLAN-TEMAS-01',
    'PLANIFICACION',
    'aviso',
    'Faltan temas acordados',
    'Propone temas base editables.',
  ),
  regla(
    'PLAN-METODOLOGIA-01',
    'PLANIFICACION',
    'aviso',
    'Falta metodología',
    'Propone una metodología base editable.',
  ),
  regla(
    'PLAN-PLATAFORMA-01',
    'PLANIFICACION',
    'aviso',
    'Falta plataforma',
    'El docente debe indicar la plataforma; no se adivina.',
  ),
  regla(
    'PLAN-LISTO-01',
    'PLANIFICACION',
    'ok',
    'Planificación completa',
    'Los cuatro acuerdos están escritos.',
  ),

  // --- Postulación ---
  regla(
    'POST-ORIGEN-01',
    'POSTULACION',
    'error',
    'Sin afiliación activa',
    'Se necesita una afiliación para postularse.',
  ),
  regla(
    'POST-ORIGEN-02',
    'POSTULACION',
    'sugerencia',
    'Usar la única afiliación',
    'Propone la única afiliación activa.',
  ),
  regla(
    'POST-ORIGEN-03',
    'POSTULACION',
    'aviso',
    'Elegir afiliación de postulación',
    'Con varias afiliaciones no se adivina cuál usar.',
  ),
  regla(
    'POST-ORIGEN-04',
    'POSTULACION',
    'error',
    'Afiliación no disponible',
    'La afiliación elegida ya no está activa.',
  ),
  regla(
    'POST-MENSAJE-01',
    'POSTULACION',
    'aviso',
    'Falta el mensaje',
    'Propone un mensaje base editable.',
  ),
  regla(
    'POST-MENSAJE-02',
    'POSTULACION',
    'error',
    'Mensaje demasiado largo',
    'Supera el máximo permitido.',
  ),
  regla(
    'POST-MENSAJE-03',
    'POSTULACION',
    'aviso',
    'Mensaje demasiado corto',
    'No alcanza el mínimo de caracteres.',
  ),
  regla(
    'POST-CONTACTO-01',
    'POSTULACION',
    'error',
    'Datos de contacto en el mensaje',
    'No se permiten correos ni teléfonos.',
  ),
  regla(
    'POST-LISTO-01',
    'POSTULACION',
    'ok',
    'Postulación lista',
    'La postulación no tiene pendientes.',
  ),

  // --- Publicación de Buscar par ---
  regla(
    'PUB-ORIGEN-01',
    'PUBLICACION',
    'error',
    'Sin afiliación activa',
    'Se necesita una afiliación para publicar.',
  ),
  regla(
    'PUB-ORIGEN-02',
    'PUBLICACION',
    'sugerencia',
    'Usar la única afiliación',
    'Propone la única afiliación activa.',
  ),
  regla(
    'PUB-ORIGEN-03',
    'PUBLICACION',
    'aviso',
    'Elegir afiliación de publicación',
    'Con varias afiliaciones no se adivina cuál usar.',
  ),
  regla(
    'PUB-ORIGEN-04',
    'PUBLICACION',
    'error',
    'Afiliación no disponible',
    'La afiliación elegida ya no está activa.',
  ),
  regla(
    'PUB-TITULO-01',
    'PUBLICACION',
    'aviso',
    'Falta el título',
    'Propone un título base si ya hay materia.',
  ),
  regla(
    'PUB-MATERIA-01',
    'PUBLICACION',
    'aviso',
    'Falta la materia',
    'Indica la asignatura de la clase.',
  ),
  regla(
    'PUB-NIVEL-01',
    'PUBLICACION',
    'aviso',
    'Falta el nivel educativo',
    'Elige el nivel de los estudiantes.',
  ),
  regla(
    'PUB-OBJETIVO-01',
    'PUBLICACION',
    'aviso',
    'Falta el objetivo',
    'Propone un objetivo base editable.',
  ),
  regla(
    'PUB-OBJETIVO-02',
    'PUBLICACION',
    'aviso',
    'Objetivo muy breve',
    'No alcanza el mínimo de caracteres.',
  ),
  regla(
    'PUB-OBJETIVO-03',
    'PUBLICACION',
    'error',
    'Objetivo demasiado largo',
    'Supera el máximo permitido.',
  ),
  regla(
    'PUB-FECHA-01',
    'PUBLICACION',
    'aviso',
    'Faltan las fechas',
    'Indica inicio y fin de la clase.',
  ),
  regla(
    'PUB-FECHA-02',
    'PUBLICACION',
    'error',
    'Fecha inválida',
    'Alguna fecha no tiene formato de calendario.',
  ),
  regla(
    'PUB-FECHA-03',
    'PUBLICACION',
    'error',
    'Inicio en el pasado',
    'La fecha de inicio ya pasó.',
  ),
  regla(
    'PUB-FECHA-04',
    'PUBLICACION',
    'error',
    'Fin anterior al inicio',
    'Corrige el orden de las fechas.',
  ),
  regla(
    'PUB-SESION-01',
    'PUBLICACION',
    'error',
    'Sin sesiones',
    'Falta programar al menos una sesión.',
  ),
  regla(
    'PUB-SESION-02',
    'PUBLICACION',
    'aviso',
    'Sesión sin fecha',
    'Cada sesión necesita fecha y hora.',
  ),
  regla(
    'PUB-SESION-03',
    'PUBLICACION',
    'error',
    'Fecha de sesión inválida',
    'Revisa la fecha y hora de la sesión.',
  ),
  regla(
    'PUB-SESION-04',
    'PUBLICACION',
    'error',
    'Sesión fuera de rango',
    'La sesión debe estar entre el inicio y el fin.',
  ),
  regla(
    'PUB-ENLACE-01',
    'PUBLICACION',
    'aviso',
    'Falta enlace de sesión',
    'El enlace de la videollamada es opcional pero ayuda.',
  ),
  regla(
    'PUB-LISTO-01',
    'PUBLICACION',
    'ok',
    'Publicación lista',
    'La publicación no tiene pendientes.',
  ),
];

export const CATALOGO_REGLAS: ReglaCatalogo[] = BASE.map((item, indice) => ({
  ...item,
  orden: (indice + 1) * 10,
}));
