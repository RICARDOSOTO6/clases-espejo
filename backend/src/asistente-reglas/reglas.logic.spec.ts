import {
  evaluarReglasPlanificacion,
  evaluarReglasPostulacion,
  evaluarReglasPublicacion,
  evaluarReglasSolicitud,
  resumenDeSugerencias,
  siguienteDiaHabil,
  type ContextoAsistentePlanificacion,
  type ContextoAsistentePostulacion,
  type ContextoAsistentePublicacion,
  type ContextoAsistenteSolicitud,
} from './reglas.logic';
function solicitud(
  cambios: Partial<ContextoAsistenteSolicitud> = {},
): ContextoAsistenteSolicitud {
  return {
    asignaciones: [
      { id: 1, institucion: 'Instituto A', materia: 'Matemáticas' },
    ],
    origenSeleccionadoId: null,
    institucionDestinoId: 2,
    destinoNombre: 'Universidad B',
    destinoEsComunidad: false,
    docenteDestinoSeleccionado: false,
    materiaDestinoSeleccionada: true,
    titulo: 'Clase de fracciones',
    objetivo: 'Compartir fracciones con ambos grupos.',
    fechaPropuesta: '2026-12-22',
    fechaHoy: '2026-12-14',
    fechaMinima: '2026-12-22',
    diasMinimos: 8,
    ...cambios,
  };
}

function planificacion(
  cambios: Partial<ContextoAsistentePlanificacion> = {},
): ContextoAsistentePlanificacion {
  return {
    tituloClase: 'Clase de fracciones',
    objetivosAcordados: '',
    temasAcordados: '',
    metodologia: '',
    plataforma: '',
    ...cambios,
  };
}

describe('asistente de reglas', () => {
  it('ofrece la única asignación cuando el docente solo tiene una', () => {
    const reglas = evaluarReglasSolicitud(solicitud());
    const origen = reglas.find((r) => r.codigo === 'SOL-ORIGEN-01');
    expect(origen?.parche).toEqual({ asignacionOrigenId: 1 });
  });

  it('no elige la afiliación cuando hay varias', () => {
    const reglas = evaluarReglasSolicitud(
      solicitud({
        asignaciones: [
          { id: 1, institucion: 'Instituto A', materia: 'Matemáticas' },
          { id: 2, institucion: 'Instituto B', materia: 'Física' },
        ],
      }),
    );
    const origen = reglas.find((r) => r.codigo === 'SOL-ORIGEN-02');
    expect(origen?.parche).toBeUndefined();
  });

  it('avisa cuando la Comunidad no tiene docente seleccionado', () => {
    const reglas = evaluarReglasSolicitud(
      solicitud({
        origenSeleccionadoId: 1,
        destinoEsComunidad: true,
        docenteDestinoSeleccionado: false,
      }),
    );
    expect(reglas.some((r) => r.codigo === 'SOL-DESTINO-02')).toBe(true);
  });

  it('propone la fecha mínima cuando no cumple la antelación', () => {
    const reglas = evaluarReglasSolicitud(
      solicitud({ origenSeleccionadoId: 1, fechaPropuesta: '2026-12-18' }),
    );
    const fecha = reglas.find((r) => r.codigo === 'SOL-FECHA-04');
    expect(fecha?.parche).toEqual({ fechaPropuesta: '2026-12-22' });
  });

  it('propone el siguiente día hábil cuando la fecha cae en fin de semana', () => {
    const reglas = evaluarReglasSolicitud(
      solicitud({ origenSeleccionadoId: 1, fechaPropuesta: '2026-12-26' }),
    );
    const fecha = reglas.find((r) => r.codigo === 'SOL-FECHA-05');
    expect(fecha?.parche).toEqual({ fechaPropuesta: '2026-12-28' });
    expect(siguienteDiaHabil('2026-12-20')).toBe('2026-12-21');
  });

  it('da por lista una solicitud completa', () => {
    const reglas = evaluarReglasSolicitud(
      solicitud({ origenSeleccionadoId: 1 }),
    );
    expect(reglas.some((r) => r.codigo === 'SOL-LISTO-01')).toBe(true);
  });

  it('propone textos base para una planificación vacía sin elegir la plataforma', () => {
    const reglas = evaluarReglasPlanificacion(planificacion());
    const objetivo = reglas.find((r) => r.codigo === 'PLAN-OBJETIVO-01');
    const plataforma = reglas.find((r) => r.codigo === 'PLAN-PLATAFORMA-01');
    expect(objetivo?.parche?.['objetivosAcordados']).toContain(
      'Clase de fracciones',
    );
    expect(plataforma?.parche).toBeUndefined();
  });

  it('considera completa una planificación con los cuatro acuerdos', () => {
    const reglas = evaluarReglasPlanificacion(
      planificacion({
        objetivosAcordados: 'Objetivo',
        temasAcordados: 'Temas',
        metodologia: 'Metodología',
        plataforma: 'Videollamada',
      }),
    );
    expect(reglas.map((r) => r.codigo)).toEqual(['PLAN-LISTO-01']);
  });

  it('resume errores, avisos y propuestas para la cabecera', () => {
    const reglas = evaluarReglasSolicitud(
      solicitud({
        destinoEsComunidad: true,
        docenteDestinoSeleccionado: false,
      }),
    );
    expect(resumenDeSugerencias(reglas)).toContain('error');
    expect(resumenDeSugerencias(reglas)).toContain('propuesta');
  });
});

function postulacion(
  cambios: Partial<ContextoAsistentePostulacion> = {},
): ContextoAsistentePostulacion {
  return {
    tituloPublicacion: 'Clase de fracciones',
    mensaje:
      'Hola. Me interesa participar en tu clase de fracciones y aportar mi experiencia.',
    afiliacionesIds: [1],
    afiliacionSeleccionadaId: 1,
    mensajeMinimo: 40,
    mensajeMaximo: 1000,
    ...cambios,
  };
}

function publicacion(
  cambios: Partial<ContextoAsistentePublicacion> = {},
): ContextoAsistentePublicacion {
  return {
    afiliaciones: [{ id: 1, nombre: 'Instituto A' }],
    afiliacionSeleccionadaId: 1,
    titulo: 'Fracciones en equipo',
    materia: 'Matemáticas',
    nivelEducativo: 'Secundaria',
    objetivo:
      'Compartir una secuencia de fracciones para que los estudiantes trabajen en equipo entre ambas instituciones.',
    fechaInicio: '2026-12-20',
    fechaFin: '2026-12-22',
    fechaHoy: '2026-12-14',
    sesiones: [
      {
        titulo: 'Sesión 1',
        fecha: '2026-12-21T10:00',
        enlaceVirtual: 'https://meet.example.com/clase',
      },
    ],
    ...cambios,
  };
}

describe('asistente de reglas de Buscar par', () => {
  it('propone la única afiliación al postularse', () => {
    const reglas = evaluarReglasPostulacion(
      postulacion({ afiliacionSeleccionadaId: null }),
    );
    const origen = reglas.find((r) => r.codigo === 'POST-ORIGEN-02');
    expect(origen?.parche).toEqual({ docenteInstitucionId: 1 });
  });

  it('no adivina la afiliación cuando hay varias al postularse', () => {
    const reglas = evaluarReglasPostulacion(
      postulacion({ afiliacionesIds: [1, 2], afiliacionSeleccionadaId: null }),
    );
    const origen = reglas.find((r) => r.codigo === 'POST-ORIGEN-03');
    expect(origen?.parche).toBeUndefined();
  });

  it('avisa de un mensaje corto y de datos de contacto', () => {
    const corto = evaluarReglasPostulacion(postulacion({ mensaje: 'Hola' }));
    expect(corto.some((r) => r.codigo === 'POST-MENSAJE-03')).toBe(true);

    const contacto = evaluarReglasPostulacion(
      postulacion({
        mensaje:
          'Hola, escríbeme a docente@ejemplo.com para coordinar la clase.',
      }),
    );
    expect(contacto.some((r) => r.codigo === 'POST-CONTACTO-01')).toBe(true);
  });

  it('no confunde una fecha con un teléfono', () => {
    const reglas = evaluarReglasPostulacion(
      postulacion({
        mensaje:
          'Hola. Me interesa participar en la clase del 2026-12-21 y aportar mi experiencia.',
      }),
    );
    expect(reglas.some((r) => r.codigo === 'POST-CONTACTO-01')).toBe(false);
  });

  it('da por lista una postulación completa', () => {
    const reglas = evaluarReglasPostulacion(postulacion());
    expect(reglas.some((r) => r.codigo === 'POST-LISTO-01')).toBe(true);
  });

  it('propone título y objetivo base en una publicación vacía', () => {
    const reglas = evaluarReglasPublicacion(
      publicacion({
        afiliacionSeleccionadaId: null,
        titulo: '',
        materia: 'Física',
        objetivo: '',
        fechaInicio: '',
        fechaFin: '',
        sesiones: [],
      }),
    );
    const titulo = reglas.find((r) => r.codigo === 'PUB-TITULO-01');
    const objetivo = reglas.find((r) => r.codigo === 'PUB-OBJETIVO-01');
    expect(titulo?.parche).toEqual({ titulo: 'Clase espejo de Física' });
    expect(objetivo?.parche?.['objetivo']).toContain('Física');
  });

  it('detecta un rango de fechas invertido y una sesión fuera de rango', () => {
    const reglas = evaluarReglasPublicacion(
      publicacion({
        fechaFin: '2026-12-19',
        sesiones: [
          {
            titulo: 'Sesión 1',
            fecha: '2026-12-21T10:00',
            enlaceVirtual: 'https://meet.example.com/clase',
          },
        ],
      }),
    );
    expect(reglas.some((r) => r.codigo === 'PUB-FECHA-04')).toBe(true);
  });

  it('avisa cuando una sesión queda fuera de las fechas de la clase', () => {
    const reglas = evaluarReglasPublicacion(
      publicacion({
        sesiones: [
          {
            titulo: 'Sesión 1',
            fecha: '2026-12-25T10:00',
            enlaceVirtual: 'https://meet.example.com/clase',
          },
        ],
      }),
    );
    expect(reglas.some((r) => r.codigo === 'PUB-SESION-04-1')).toBe(true);
  });

  it('da por lista una publicación completa', () => {
    const reglas = evaluarReglasPublicacion(publicacion());
    expect(reglas.map((r) => r.codigo)).toEqual(['PUB-LISTO-01']);
  });
});
