/**
 * Entrevista guiada del asistente para «Nueva solicitud».
 *
 * El backend decide cuál es la siguiente pregunta según lo que ya está en el
 * formulario y devuelve opciones sugeridas con el parche que aplicarían. La
 * persona puede elegir una opción, escribir otra respuesta o salir del
 * asistente; nunca se envía la solicitud desde aquí.
 */
import {
  evaluarReglasSolicitud,
  fechaMinimaHabil,
  type ContextoAsistenteSolicitud,
  type ParcheAsistente,
  type SugerenciaAsistente,
} from './reglas.logic';

export interface OpcionEntrevista {
  valor: string | number;
  etiqueta: string;
  parche: ParcheAsistente;
}

export interface ResumenEntrevistaItem {
  etiqueta: string;
  valor: string;
}

export interface RespuestaEntrevista {
  completado: boolean;
  paso: number;
  total: number;
  campo?: string;
  pregunta?: string;
  ayuda?: string;
  aviso?: string;
  tipo?: 'opciones' | 'fecha' | 'objetivo';
  opciones?: OpcionEntrevista[];
  permiteTexto?: boolean;
  resumen?: ResumenEntrevistaItem[];
  avisos?: SugerenciaAsistente[];
  /** Si no hay docentes cargados, conviene volver al formulario para elegirlos. */
  requiereVolverAlFormulario?: boolean;
}

export interface ContextoEntrevistaSolicitud {
  asignaciones: {
    id: number;
    etiqueta: string;
    institucion: string;
    materia: string;
  }[];
  instituciones: { id: number; etiqueta: string; tipo: string }[];
  docentesRed: { usuarioId: number; etiqueta: string }[];
  valores: {
    asignacionOrigenId: number | null;
    institucionDestinoId: number | null;
    docenteDestinoUsuarioId: number | null;
    fechaPropuesta: string;
    titulo: string;
    objetivo: string;
  };
  fechaHoy: string;
  fechaMinima: string;
  diasMinimos: number;
}

function fechaLocal(texto: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
  const fecha = new Date(`${texto}T12:00:00`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function fechaValida(texto: string, hoy: string, minima: string): boolean {
  if (!fechaLocal(texto)) return false;
  return texto >= hoy && texto >= fechaMinimaHabil(minima);
}

function esFinDeSemana(texto: string): boolean {
  const fecha = fechaLocal(texto);
  if (!fecha) return false;
  return fecha.getDay() === 0 || fecha.getDay() === 6;
}

function parchesDeSugerencias(
  sugerencias: SugerenciaAsistente[],
): ParcheAsistente {
  return sugerencias.reduce<ParcheAsistente>((parche, sugerencia) => {
    if (sugerencia.parche) Object.assign(parche, sugerencia.parche);
    return parche;
  }, {});
}

export function responderEntrevistaSolicitud(
  contexto: ContextoEntrevistaSolicitud,
): RespuestaEntrevista {
  const valores = contexto.valores;
  const origen = contexto.asignaciones.find(
    (a) => a.id === valores.asignacionOrigenId,
  );
  const destino = contexto.instituciones.find(
    (i) => i.id === valores.institucionDestinoId,
  );
  const destinoEsComunidad = destino?.tipo === 'COMUNIDAD';
  const fechaOk = fechaValida(
    valores.fechaPropuesta,
    contexto.fechaHoy,
    contexto.fechaMinima,
  );
  const objetivoOk = !!valores.titulo.trim() && !!valores.objetivo.trim();
  const multiples = contexto.asignaciones.length > 1;

  const total =
    (multiples ? 1 : 0) + 1 + (destinoEsComunidad ? 1 : 0) + 1 + 1 + 1;

  const pendientes: string[] = [];
  if (multiples && !origen) pendientes.push('origen');
  if (!destino) pendientes.push('destino');
  if (destinoEsComunidad && valores.docenteDestinoUsuarioId == null)
    pendientes.push('docente');
  if (!fechaOk) pendientes.push('fecha');
  if (!objetivoOk) pendientes.push('objetivo');

  if (pendientes.length === 0) {
    const sugerencias = evaluarReglasSolicitud(armaContextoReglas(contexto));
    return {
      completado: true,
      paso: total,
      total,
      resumen: [
        {
          etiqueta: 'Institución de origen',
          valor: origen?.etiqueta ?? 'Sin afiliación',
        },
        {
          etiqueta: 'Destino',
          valor: destino?.etiqueta ?? 'Sin destino',
        },
        {
          etiqueta: 'Fecha propuesta',
          valor: valores.fechaPropuesta,
        },
        {
          etiqueta: 'Título',
          valor: valores.titulo,
        },
        {
          etiqueta: 'Objetivo',
          valor: valores.objetivo,
        },
      ],
      avisos: sugerencias.filter((sugerencia) => sugerencia.tono !== 'ok'),
    };
  }

  const campo = pendientes[0];
  const paso = Math.max(1, total - pendientes.length);
  const base = { completado: false, paso, total, campo };

  if (campo === 'origen') {
    return {
      ...base,
      pregunta: '¿Desde qué afiliación envías la solicitud?',
      ayuda:
        'La clase se registrará con la institución o la Comunidad que elijas aquí.',
      tipo: 'opciones',
      opciones: contexto.asignaciones.map((asignacion) => ({
        valor: asignacion.id,
        etiqueta: asignacion.etiqueta,
        parche: { asignacionOrigenId: asignacion.id },
      })),
    };
  }

  if (campo === 'destino') {
    return {
      ...base,
      pregunta: '¿A quién quieres pedir la clase?',
      ayuda:
        'Puedes dirigirla a una institución o a la Comunidad, donde elegirás a una persona.',
      tipo: 'opciones',
      opciones: contexto.instituciones.map((institucion) => ({
        valor: institucion.id,
        etiqueta: institucion.etiqueta,
        parche: {
          institucionDestinoId: institucion.id,
          docenteDestinoUsuarioId: null,
        },
      })),
    };
  }

  if (campo === 'docente') {
    return {
      ...base,
      pregunta: '¿Con qué docente de la Comunidad quieres compartir la clase?',
      ayuda:
        'La Comunidad no asigna docentes automáticamente: elige a la persona.',
      tipo: 'opciones',
      opciones: contexto.docentesRed.map((docente) => ({
        valor: docente.usuarioId,
        etiqueta: docente.etiqueta,
        parche: { docenteDestinoUsuarioId: docente.usuarioId },
      })),
      requiereVolverAlFormulario: contexto.docentesRed.length === 0,
    };
  }

  if (campo === 'fecha') {
    const minHabil = fechaMinimaHabil(contexto.fechaMinima);
    const sugerencias = evaluarReglasSolicitud(armaContextoReglas(contexto));
    const aviso = sugerencias.find(
      (sugerencia) =>
        sugerencia.codigo.startsWith('SOL-FECHA-') &&
        sugerencia.tono !== 'sugerencia',
    );
    return {
      ...base,
      pregunta: '¿Cuándo te gustaría dar la clase?',
      ayuda: `Puedes usar la fecha sugerida o escribir otra. Debe ser desde el ${minHabil}.`,
      tipo: 'fecha',
      permiteTexto: true,
      aviso: valores.fechaPropuesta ? aviso?.detalle : undefined,
      opciones: [
        {
          valor: minHabil,
          etiqueta: `Usar ${minHabil}`,
          parche: { fechaPropuesta: minHabil },
        },
      ],
    };
  }

  // Objetivo y título: una sola pregunta, con una propuesta editable.
  const sugerencias = evaluarReglasSolicitud(armaContextoReglas(contexto));
  const parche = parchesDeSugerencias(
    sugerencias.filter(
      (sugerencia) =>
        sugerencia.codigo === 'SOL-TITULO-01' ||
        sugerencia.codigo === 'SOL-OBJETIVO-01',
    ),
  );
  const titulo =
    typeof parche['titulo'] === 'string' ? parche['titulo'] : valores.titulo;
  const objetivo =
    typeof parche['objetivo'] === 'string'
      ? parche['objetivo']
      : valores.objetivo;
  const opciones: OpcionEntrevista[] = [];
  if (titulo || objetivo) {
    opciones.push({
      valor: 'sugerencia',
      etiqueta: titulo
        ? `Usar «${titulo}» y el objetivo sugerido`
        : 'Usar el objetivo sugerido',
      parche: {
        ...(titulo ? { titulo } : {}),
        ...(objetivo ? { objetivo } : {}),
      },
    });
  }

  return {
    ...base,
    pregunta: '¿Qué quieres lograr con la clase?',
    ayuda: 'Puedes usar la propuesta o escribir tu propio título y objetivo.',
    tipo: 'objetivo',
    permiteTexto: true,
    opciones,
  };
}

function armaContextoReglas(
  contexto: ContextoEntrevistaSolicitud,
): ContextoAsistenteSolicitud {
  const valores = contexto.valores;
  const destino = contexto.instituciones.find(
    (i) => i.id === valores.institucionDestinoId,
  );
  return {
    asignaciones: contexto.asignaciones.map((a) => ({
      id: a.id,
      institucion: a.institucion,
      materia: a.materia,
    })),
    origenSeleccionadoId: valores.asignacionOrigenId,
    institucionDestinoId: valores.institucionDestinoId,
    destinoNombre: destino?.etiqueta ?? '',
    destinoEsComunidad: destino?.tipo === 'COMUNIDAD',
    docenteDestinoSeleccionado: valores.docenteDestinoUsuarioId != null,
    materiaDestinoSeleccionada: true,
    titulo: valores.titulo,
    objetivo: valores.objetivo,
    fechaPropuesta: valores.fechaPropuesta,
    fechaHoy: contexto.fechaHoy,
    fechaMinima: contexto.fechaMinima,
    diasMinimos: contexto.diasMinimos,
  };
}

/** Para la interfaz: aviso de fin de semana si la fecha elegida cae sábado o domingo. */
export function esFechaDeFinDeSemana(texto: string): boolean {
  return esFinDeSemana(texto);
}
