/**
 * Motor puro del asistente de reglas.
 *
 * Se ejecuta únicamente en el backend y no toca la base: recibe el contexto del
 * formulario, aplica reglas explícitas y devuelve sugerencias y parches.
 */
/**
 * Motor del asistente de reglas.
 *
 * No es un modelo de lenguaje: cada aviso y cada propuesta sale de una regla
 * explícita sobre los datos que ya están en el formulario. Las reglas devuelven
 * parches que el componente puede aplicar, pero nunca completan ni envían nada
 * por su cuenta.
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

/** Texto de una fecha de calendario sin usar la zona horaria del navegador. */
function fechaLocal(texto: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
  const fecha = new Date(`${texto}T12:00:00`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function textoFecha(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

function sumarDias(texto: string, dias: number): string {
  const fecha = fechaLocal(texto);
  if (!fecha) return texto;
  fecha.setDate(fecha.getDate() + dias);
  return textoFecha(fecha);
}

function esFinDeSemana(texto: string): boolean {
  const fecha = fechaLocal(texto);
  if (!fecha) return false;
  const dia = fecha.getDay();
  return dia === 0 || dia === 6;
}

/**
 * Primer día hábil a partir de una fecha. Si la fecha ya es hábil, se devuelve
 * tal cual; se usa para proponer una fecha cuando la actual cae en fin de semana.
 */
export function siguienteDiaHabil(texto: string): string {
  let cursor = texto;
  for (let intentos = 0; intentos < 8; intentos += 1) {
    if (!esFinDeSemana(cursor)) return cursor;
    cursor = sumarDias(cursor, 1);
  }
  return cursor;
}

/** Fecha mínima hábil: la antelación mínima, movida si cae en fin de semana. */
export function fechaMinimaHabil(minima: string): string {
  return siguienteDiaHabil(minima);
}

/** Resumen corto para la cabecera del asistente. */
export function resumenDeSugerencias(
  sugerencias: readonly SugerenciaAsistente[],
): string {
  const errores = sugerencias.filter((s) => s.tono === 'error').length;
  const avisos = sugerencias.filter((s) => s.tono === 'aviso').length;
  const propuestas = sugerencias.filter(
    (s) => s.parche && s.tono !== 'ok',
  ).length;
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

/**
 * Evalúa una solicitud de clase espejo. Las reglas están ordenadas por
 * prioridad: primero lo que impide enviar, después lo que conviene revisar y
 * al final las propuestas de redacción.
 */
export function evaluarReglasSolicitud(
  contexto: ContextoAsistenteSolicitud,
): SugerenciaAsistente[] {
  const sugerencias: SugerenciaAsistente[] = [];
  const origen = contexto.asignaciones.find(
    (a) => a.id === contexto.origenSeleccionadoId,
  );

  if (contexto.asignaciones.length === 0) {
    sugerencias.push({
      codigo: 'SOL-ORIGEN-00',
      tono: 'error',
      titulo: 'No tienes una asignación activa',
      detalle:
        'Necesitas una materia asignada a una institución o a la Comunidad para enviar una solicitud.',
    });
  } else if (contexto.origenSeleccionadoId == null) {
    if (contexto.asignaciones.length === 1) {
      const unica = contexto.asignaciones[0];
      sugerencias.push({
        codigo: 'SOL-ORIGEN-01',
        tono: 'sugerencia',
        titulo: 'Usa tu única asignación',
        detalle: `${unica.institucion} · ${unica.materia}.`,
        parche: { asignacionOrigenId: unica.id },
        accion: 'Usar esta asignación',
      });
    } else {
      sugerencias.push({
        codigo: 'SOL-ORIGEN-02',
        tono: 'aviso',
        titulo: 'Elige desde qué afiliación envías',
        detalle:
          'Tienes varias afiliaciones activas. La que elijas aquí será la institución de origen de la clase.',
      });
    }
  } else if (!origen) {
    sugerencias.push({
      codigo: 'SOL-ORIGEN-03',
      tono: 'error',
      titulo: 'La asignación de origen ya no está disponible',
      detalle: 'Vuelve a elegir una de tus asignaciones activas.',
    });
  }

  if (contexto.institucionDestinoId == null) {
    sugerencias.push({
      codigo: 'SOL-DESTINO-01',
      tono: 'aviso',
      titulo: 'Elige el destino de la solicitud',
      detalle:
        'Puedes pedir la clase a una institución o a un docente concreto de la Comunidad.',
    });
  } else if (
    contexto.destinoEsComunidad &&
    !contexto.docenteDestinoSeleccionado
  ) {
    sugerencias.push({
      codigo: 'SOL-DESTINO-02',
      tono: 'error',
      titulo: 'La Comunidad no asigna a nadie',
      detalle:
        'La red no elige docente por ti: selecciona a la persona con la que quieres compartir la clase.',
    });
  } else if (
    !contexto.materiaDestinoSeleccionada &&
    contexto.institucionDestinoId != null
  ) {
    sugerencias.push({
      codigo: 'SOL-MATERIA-01',
      tono: 'sugerencia',
      titulo: 'Indica la materia del destino',
      detalle:
        'Si la institución destino ya ofrece esa materia, elegirla ayuda a relacionar la clase con su plan de estudios.',
    });
  }

  const fecha = (contexto.fechaPropuesta ?? '').trim();
  const minHab = fechaMinimaHabil(contexto.fechaMinima);
  if (!fecha) {
    sugerencias.push({
      codigo: 'SOL-FECHA-01',
      tono: 'aviso',
      titulo: 'Falta la fecha propuesta',
      detalle: `La primera fecha hábil que cumple la antelación mínima es ${minHab}.`,
      parche: { fechaPropuesta: minHab },
      accion: 'Usar fecha sugerida',
    });
  } else if (!fechaLocal(fecha)) {
    sugerencias.push({
      codigo: 'SOL-FECHA-02',
      tono: 'error',
      titulo: 'La fecha no tiene un formato válido',
      detalle: 'Usa una fecha de calendario válida para la clase.',
      parche: { fechaPropuesta: minHab },
      accion: 'Usar fecha sugerida',
    });
  } else if (fecha < contexto.fechaHoy) {
    sugerencias.push({
      codigo: 'SOL-FECHA-03',
      tono: 'error',
      titulo: 'La fecha propuesta ya pasó',
      detalle: `Elige una fecha desde ${minHab}.`,
      parche: { fechaPropuesta: minHab },
      accion: 'Usar fecha sugerida',
    });
  } else if (fecha < minHab) {
    sugerencias.push({
      codigo: 'SOL-FECHA-04',
      tono: 'error',
      titulo: 'No se cumple la antelación mínima',
      detalle: `Hacen falta al menos ${contexto.diasMinimos} días. La primera fecha hábil posible es ${minHab}.`,
      parche: { fechaPropuesta: minHab },
      accion: 'Usar fecha sugerida',
    });
  } else if (esFinDeSemana(fecha)) {
    const siguiente = siguienteDiaHabil(fecha);
    sugerencias.push({
      codigo: 'SOL-FECHA-05',
      tono: 'aviso',
      titulo: 'La fecha cae en fin de semana',
      detalle: `Si prefieres un día hábil, la siguiente opción es ${siguiente}.`,
      parche: { fechaPropuesta: siguiente },
      accion: 'Mover al siguiente día hábil',
    });
  }

  const materia = origen?.materia || 'clase espejo';
  const origenNombre = origen?.institucion || 'tu institución';
  const destinoNombre = contexto.destinoNombre || 'la institución destino';

  if (!contexto.titulo.trim()) {
    sugerencias.push({
      codigo: 'SOL-TITULO-01',
      tono: 'sugerencia',
      titulo: 'Puedes usar un título base',
      detalle:
        'Es una propuesta editable; cámbiala si la clase tiene otro enfoque.',
      parche: { titulo: `Clase espejo de ${materia}` },
      accion: 'Usar título sugerido',
    });
  }

  if (!contexto.objetivo.trim()) {
    sugerencias.push({
      codigo: 'SOL-OBJETIVO-01',
      tono: 'sugerencia',
      titulo: 'Puedes usar un objetivo base',
      detalle:
        'Ajusta el texto para que describa realmente lo que quieres lograr con la clase.',
      parche: {
        objetivo: `Compartir una clase de ${materia} entre estudiantes de ${origenNombre} y ${destinoNombre} para fortalecer el aprendizaje colaborativo.`,
      },
      accion: 'Usar objetivo sugerido',
    });
  }

  const tieneBloqueo = sugerencias.some(
    (s) => s.tono === 'error' || s.tono === 'aviso',
  );
  const completo =
    contexto.asignaciones.length > 0 &&
    !!origen &&
    contexto.institucionDestinoId != null &&
    (!contexto.destinoEsComunidad || contexto.docenteDestinoSeleccionado) &&
    !!contexto.titulo.trim() &&
    !!contexto.objetivo.trim() &&
    !!fecha &&
    !tieneBloqueo;

  if (completo && !esFinDeSemana(fecha)) {
    sugerencias.push({
      codigo: 'SOL-LISTO-01',
      tono: 'ok',
      titulo: 'Solicitud lista para enviar',
      detalle: 'Revisa los datos una última vez antes de guardarla.',
    });
  }

  return sugerencias;
}

/** Evalúa la planificación conjunta: campos vacíos y propuestas de redacción. */
export function evaluarReglasPlanificacion(
  contexto: ContextoAsistentePlanificacion,
): SugerenciaAsistente[] {
  const sugerencias: SugerenciaAsistente[] = [];
  const titulo = contexto.tituloClase.trim() || 'esta clase';

  if (!contexto.objetivosAcordados.trim()) {
    sugerencias.push({
      codigo: 'PLAN-OBJETIVO-01',
      tono: 'aviso',
      titulo: 'Faltan los objetivos acordados',
      detalle: 'Puedes partir de esta propuesta y ajustarla con tu par.',
      parche: {
        objetivosAcordados: `Diseñar y desarrollar la clase «${titulo}» de forma colaborativa, promoviendo la participación activa y el intercambio entre estudiantes.`,
      },
      accion: 'Usar objetivo sugerido',
    });
  }

  if (!contexto.temasAcordados.trim()) {
    sugerencias.push({
      codigo: 'PLAN-TEMAS-01',
      tono: 'aviso',
      titulo: 'Faltan los temas acordados',
      detalle: 'Indica los contenidos centrales que compartirán ambos grupos.',
      parche: {
        temasAcordados: `Contenidos y actividades centrales de «${titulo}», organizados en trabajo individual, colaborativo y puesta en común.`,
      },
      accion: 'Usar temas sugeridos',
    });
  }

  if (!contexto.metodologia.trim()) {
    sugerencias.push({
      codigo: 'PLAN-METODOLOGIA-01',
      tono: 'aviso',
      titulo: 'Falta la metodología',
      detalle: 'Describe cómo van a trabajar los estudiantes durante la clase.',
      parche: {
        metodologia:
          'Aprendizaje colaborativo con actividades guiadas, trabajo en equipos y una puesta en común final.',
      },
      accion: 'Usar metodología sugerida',
    });
  }

  if (!contexto.plataforma.trim()) {
    sugerencias.push({
      codigo: 'PLAN-PLATAFORMA-01',
      tono: 'aviso',
      titulo: 'Falta la plataforma',
      detalle:
        'Escribe la herramienta o plataforma acordada para la sesión; esta propuesta no puede elegirla por ti.',
    });
  }

  if (sugerencias.length === 0) {
    sugerencias.push({
      codigo: 'PLAN-LISTO-01',
      tono: 'ok',
      titulo: 'Planificación completa',
      detalle:
        'Los cuatro acuerdos están escritos. Revisa el estado antes de guardar.',
    });
  }

  return sugerencias;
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

function fechaValida(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  return !Number.isNaN(new Date(`${texto}T12:00:00`).getTime());
}

function mensajeBase(titulo: string): string {
  return `Hola. Me interesa participar en «${titulo || 'esta clase'}». Puedo aportar mi experiencia docente y trabajar de forma colaborativa con tu grupo.`;
}

function pareceTenerContacto(mensaje: string): boolean {
  const sinFechas = mensaje
    .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, '')
    .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, '');
  return (
    /[^\s@]+@[^\s@]+\.[^\s@]+/.test(sinFechas) ||
    /(?:\+?\d[\s().-]?){10,}/.test(sinFechas)
  );
}

/** Reglas de la postulación a una publicación de Buscar par. */
export function evaluarReglasPostulacion(
  contexto: ContextoAsistentePostulacion,
): SugerenciaAsistente[] {
  const sugerencias: SugerenciaAsistente[] = [];
  const totalAfiliaciones = contexto.afiliacionesIds.length;

  if (totalAfiliaciones === 0) {
    sugerencias.push({
      codigo: 'POST-ORIGEN-01',
      tono: 'error',
      titulo: 'No tienes una afiliación activa',
      detalle:
        'Necesitas una institución o la Comunidad para postularte a esta clase.',
    });
  } else if (contexto.afiliacionSeleccionadaId == null) {
    if (totalAfiliaciones === 1) {
      sugerencias.push({
        codigo: 'POST-ORIGEN-02',
        tono: 'sugerencia',
        titulo: 'Usa tu única afiliación',
        detalle:
          'La postulación se hará con esa institución o con la Comunidad.',
        parche: { docenteInstitucionId: contexto.afiliacionesIds[0] },
        accion: 'Usar esta afiliación',
      });
    } else {
      sugerencias.push({
        codigo: 'POST-ORIGEN-03',
        tono: 'aviso',
        titulo: 'Elige desde qué afiliación te postulas',
        detalle:
          'Tienes varias afiliaciones activas y la clase necesita saber cuál aportas.',
      });
    }
  } else if (
    !contexto.afiliacionesIds.includes(contexto.afiliacionSeleccionadaId)
  ) {
    sugerencias.push({
      codigo: 'POST-ORIGEN-04',
      tono: 'error',
      titulo: 'La afiliación elegida ya no está disponible',
      detalle: 'Vuelve a seleccionar una de tus afiliaciones activas.',
    });
  }

  const mensaje = (contexto.mensaje ?? '').trim();
  if (!mensaje) {
    sugerencias.push({
      codigo: 'POST-MENSAJE-01',
      tono: 'aviso',
      titulo: 'Falta tu mensaje',
      detalle:
        'Cuenta brevemente por qué te interesa la clase y qué puedes aportar. No incluyas datos de contacto.',
      parche: { mensaje: mensajeBase(contexto.tituloPublicacion) },
      accion: 'Usar mensaje base',
    });
  } else if (mensaje.length > contexto.mensajeMaximo) {
    sugerencias.push({
      codigo: 'POST-MENSAJE-02',
      tono: 'error',
      titulo: 'El mensaje es demasiado largo',
      detalle: `El máximo es ${contexto.mensajeMaximo} caracteres; tienes ${mensaje.length}.`,
    });
  } else if (mensaje.length < contexto.mensajeMinimo) {
    sugerencias.push({
      codigo: 'POST-MENSAJE-03',
      tono: 'aviso',
      titulo: 'El mensaje todavía es muy corto',
      detalle: `Escribe al menos ${contexto.mensajeMinimo} caracteres; tienes ${mensaje.length}.`,
    });
  }

  if (mensaje && pareceTenerContacto(mensaje)) {
    sugerencias.push({
      codigo: 'POST-CONTACTO-01',
      tono: 'error',
      titulo: 'Parece que incluiste datos de contacto',
      detalle:
        'No escribas correos ni teléfonos en la postulación: la conversación empieza por la plataforma.',
    });
  }

  const bloqueo = sugerencias.some(
    (s) => s.tono === 'error' || s.tono === 'aviso',
  );
  if (!bloqueo && mensaje) {
    sugerencias.push({
      codigo: 'POST-LISTO-01',
      tono: 'ok',
      titulo: 'Postulación lista para enviar',
      detalle: 'Revisa el mensaje y la afiliación una última vez.',
    });
  }

  return sugerencias;
}

/** Reglas para crear o editar una publicación de Buscar par. */
export function evaluarReglasPublicacion(
  contexto: ContextoAsistentePublicacion,
): SugerenciaAsistente[] {
  const sugerencias: SugerenciaAsistente[] = [];
  const totalAfiliaciones = contexto.afiliaciones.length;

  if (totalAfiliaciones === 0) {
    sugerencias.push({
      codigo: 'PUB-ORIGEN-01',
      tono: 'error',
      titulo: 'No tienes una afiliación activa',
      detalle:
        'Necesitas una afiliación para publicar una clase en Buscar par.',
    });
  } else if (contexto.afiliacionSeleccionadaId == null) {
    if (totalAfiliaciones === 1) {
      sugerencias.push({
        codigo: 'PUB-ORIGEN-02',
        tono: 'sugerencia',
        titulo: 'Usa tu única afiliación',
        detalle: `Publicarás desde ${contexto.afiliaciones[0].nombre}.`,
        parche: { docenteInstitucionId: contexto.afiliaciones[0].id },
        accion: 'Usar esta afiliación',
      });
    } else {
      sugerencias.push({
        codigo: 'PUB-ORIGEN-03',
        tono: 'aviso',
        titulo: 'Elige desde qué afiliación publicas',
        detalle:
          'Tienes varias afiliaciones activas; la publicación debe indicar cuál aporta la clase.',
      });
    }
  } else if (
    !contexto.afiliaciones.some(
      (a) => a.id === contexto.afiliacionSeleccionadaId,
    )
  ) {
    sugerencias.push({
      codigo: 'PUB-ORIGEN-04',
      tono: 'error',
      titulo: 'La afiliación elegida ya no está disponible',
      detalle: 'Vuelve a seleccionar una de tus afiliaciones activas.',
    });
  }

  const titulo = (contexto.titulo ?? '').trim();
  const materia = (contexto.materia ?? '').trim();
  if (!titulo) {
    sugerencias.push({
      codigo: 'PUB-TITULO-01',
      tono: 'aviso',
      titulo: 'Falta el título de la clase',
      detalle: materia
        ? 'Puedes usar un título base y cambiarlo después.'
        : 'Escribe un título breve que describa la clase.',
      ...(materia
        ? {
            parche: { titulo: `Clase espejo de ${materia}` },
            accion: 'Usar título sugerido',
          }
        : {}),
    });
  }

  if (!materia) {
    sugerencias.push({
      codigo: 'PUB-MATERIA-01',
      tono: 'aviso',
      titulo: 'Falta la materia',
      detalle:
        'Indica la materia o asignatura de la clase que quieres compartir.',
    });
  }

  if (!(contexto.nivelEducativo ?? '').trim()) {
    sugerencias.push({
      codigo: 'PUB-NIVEL-01',
      tono: 'aviso',
      titulo: 'Falta el nivel educativo',
      detalle: 'Elige el nivel de los estudiantes con los que trabajarás.',
    });
  }

  const objetivo = (contexto.objetivo ?? '').trim();
  if (!objetivo) {
    sugerencias.push({
      codigo: 'PUB-OBJETIVO-01',
      tono: 'aviso',
      titulo: 'Falta el objetivo de la clase',
      detalle:
        'Describe qué quieres que logren los estudiantes con esta clase.',
      parche: {
        objetivo: `Compartir una clase de ${materia || 'la materia'} para promover el aprendizaje colaborativo y el intercambio entre estudiantes.`,
      },
      accion: 'Usar objetivo sugerido',
    });
  } else if (objetivo.length < 40) {
    sugerencias.push({
      codigo: 'PUB-OBJETIVO-02',
      tono: 'aviso',
      titulo: 'El objetivo es muy breve',
      detalle: `Escribe al menos 40 caracteres para explicar lo que se busca; tienes ${objetivo.length}.`,
    });
  } else if (objetivo.length > 2000) {
    sugerencias.push({
      codigo: 'PUB-OBJETIVO-03',
      tono: 'error',
      titulo: 'El objetivo es demasiado largo',
      detalle: `El máximo es 2000 caracteres; tienes ${objetivo.length}.`,
    });
  }

  const inicio = (contexto.fechaInicio ?? '').trim();
  const fin = (contexto.fechaFin ?? '').trim();
  if (!inicio || !fin) {
    sugerencias.push({
      codigo: 'PUB-FECHA-01',
      tono: 'aviso',
      titulo: 'Faltan las fechas de la clase',
      detalle:
        'Indica la fecha de inicio y la de fin para que los docentes puedan planear.',
    });
  } else if (!fechaValida(inicio) || !fechaValida(fin)) {
    sugerencias.push({
      codigo: 'PUB-FECHA-02',
      tono: 'error',
      titulo: 'Alguna fecha no tiene un formato válido',
      detalle: 'Revisa las fechas de inicio y fin.',
    });
  } else if (fechaValida(inicio) && inicio < contexto.fechaHoy) {
    sugerencias.push({
      codigo: 'PUB-FECHA-03',
      tono: 'error',
      titulo: 'La fecha de inicio ya pasó',
      detalle: 'Elige una fecha de inicio desde hoy.',
    });
  } else if (fin < inicio) {
    sugerencias.push({
      codigo: 'PUB-FECHA-04',
      tono: 'error',
      titulo: 'La fecha de fin es anterior al inicio',
      detalle: 'La fecha de fin debe ser igual o posterior a la de inicio.',
      parche: { fechaFin: inicio },
      accion: 'Igualar fecha de fin al inicio',
    });
  }

  const sesiones = contexto.sesiones ?? [];
  if (sesiones.length === 0) {
    sugerencias.push({
      codigo: 'PUB-SESION-01',
      tono: 'error',
      titulo: 'Falta programar al menos una sesión',
      detalle:
        'Agrega una sesión con su fecha para que la clase tenga un horario.',
    });
  }

  sesiones.forEach((sesion, indice) => {
    const numero = indice + 1;
    const fechaSesion = (sesion.fecha ?? '').slice(0, 10);
    if (!fechaSesion) {
      sugerencias.push({
        codigo: `PUB-SESION-02-${numero}`,
        tono: 'aviso',
        titulo: `Falta la fecha de la sesión ${numero}`,
        detalle: 'Cada sesión necesita una fecha y hora.',
      });
    } else if (!fechaValida(fechaSesion)) {
      sugerencias.push({
        codigo: `PUB-SESION-03-${numero}`,
        tono: 'error',
        titulo: `La fecha de la sesión ${numero} no es válida`,
        detalle: 'Revisa la fecha y hora de esa sesión.',
      });
    } else if (
      fechaValida(inicio) &&
      fechaValida(fin) &&
      (fechaSesion < inicio || fechaSesion > fin)
    ) {
      sugerencias.push({
        codigo: `PUB-SESION-04-${numero}`,
        tono: 'error',
        titulo: `La sesión ${numero} queda fuera del rango de la clase`,
        detalle: `Debe estar entre ${inicio} y ${fin}.`,
      });
    }

    if (!(sesion.enlaceVirtual ?? '').trim()) {
      sugerencias.push({
        codigo: `PUB-ENLACE-01-${numero}`,
        tono: 'aviso',
        titulo: `Falta el enlace de la sesión ${numero}`,
        detalle:
          'Si ya tienes el enlace de la videollamada, puedes agregarlo; si no, déjalo para después.',
      });
    }
  });

  const bloqueo = sugerencias.some(
    (s) => s.tono === 'error' || s.tono === 'aviso',
  );
  if (!bloqueo) {
    sugerencias.push({
      codigo: 'PUB-LISTO-01',
      tono: 'ok',
      titulo: 'Publicación lista para guardar',
      detalle:
        'Revisa la vigencia y si quieres publicarla o guardarla como borrador.',
    });
  }

  return sugerencias;
}
