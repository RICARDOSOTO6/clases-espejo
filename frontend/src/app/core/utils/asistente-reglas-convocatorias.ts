/**
 * Reglas del asistente para los formularios de «Buscar par»: publicación de
 * una clase y postulación a una publicación existente.
 *
 * Igual que el motor de solicitudes y planificación, solo produce avisos y
 * parches que el docente decide aplicar. No envía ni publica nada.
 */
import type { SugerenciaAsistente } from './asistente-reglas';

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
      detalle: 'Necesitas una institución o la Comunidad para postularte a esta clase.',
    });
  } else if (contexto.afiliacionSeleccionadaId == null) {
    if (totalAfiliaciones === 1) {
      sugerencias.push({
        codigo: 'POST-ORIGEN-02',
        tono: 'sugerencia',
        titulo: 'Usa tu única afiliación',
        detalle: 'La postulación se hará con esa institución o con la Comunidad.',
        parche: { docenteInstitucionId: contexto.afiliacionesIds[0] },
        accion: 'Usar esta afiliación',
      });
    } else {
      sugerencias.push({
        codigo: 'POST-ORIGEN-03',
        tono: 'aviso',
        titulo: 'Elige desde qué afiliación te postulas',
        detalle: 'Tienes varias afiliaciones activas y la clase necesita saber cuál aportas.',
      });
    }
  } else if (!contexto.afiliacionesIds.includes(contexto.afiliacionSeleccionadaId)) {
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

  const bloqueo = sugerencias.some((s) => s.tono === 'error' || s.tono === 'aviso');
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
      detalle: 'Necesitas una afiliación para publicar una clase en Buscar par.',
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
        detalle: 'Tienes varias afiliaciones activas; la publicación debe indicar cuál aporta la clase.',
      });
    }
  } else if (!contexto.afiliaciones.some((a) => a.id === contexto.afiliacionSeleccionadaId)) {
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
      detalle: 'Indica la materia o asignatura de la clase que quieres compartir.',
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
      detalle: 'Describe qué quieres que logren los estudiantes con esta clase.',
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
      detalle: 'Indica la fecha de inicio y la de fin para que los docentes puedan planear.',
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
      detalle: 'Agrega una sesión con su fecha para que la clase tenga un horario.',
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
    } else if (fechaValida(inicio) && fechaValida(fin) && (fechaSesion < inicio || fechaSesion > fin)) {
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
        detalle: 'Si ya tienes el enlace de la videollamada, puedes agregarlo; si no, déjalo para después.',
      });
    }
  });

  const bloqueo = sugerencias.some((s) => s.tono === 'error' || s.tono === 'aviso');
  if (!bloqueo) {
    sugerencias.push({
      codigo: 'PUB-LISTO-01',
      tono: 'ok',
      titulo: 'Publicación lista para guardar',
      detalle: 'Revisa la vigencia y si quieres publicarla o guardarla como borrador.',
    });
  }

  return sugerencias;
}
