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

/**
 * Evalúa una solicitud de clase espejo. Las reglas están ordenadas por
 * prioridad: primero lo que impide enviar, después lo que conviene revisar y
 * al final las propuestas de redacción.
 */
export function evaluarReglasSolicitud(
  contexto: ContextoAsistenteSolicitud,
): SugerenciaAsistente[] {
  const sugerencias: SugerenciaAsistente[] = [];
  const origen = contexto.asignaciones.find((a) => a.id === contexto.origenSeleccionadoId);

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
  } else if (contexto.destinoEsComunidad && !contexto.docenteDestinoSeleccionado) {
    sugerencias.push({
      codigo: 'SOL-DESTINO-02',
      tono: 'error',
      titulo: 'La Comunidad no asigna a nadie',
      detalle:
        'La red no elige docente por ti: selecciona a la persona con la que quieres compartir la clase.',
    });
  } else if (!contexto.materiaDestinoSeleccionada && contexto.institucionDestinoId != null) {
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
      detalle: 'Es una propuesta editable; cámbiala si la clase tiene otro enfoque.',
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

  const tieneBloqueo = sugerencias.some((s) => s.tono === 'error' || s.tono === 'aviso');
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
      detalle: 'Los cuatro acuerdos están escritos. Revisa el estado antes de guardar.',
    });
  }

  return sugerencias;
}
