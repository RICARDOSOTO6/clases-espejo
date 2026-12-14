import {
  evaluarReglasPlanificacion,
  evaluarReglasSolicitud,
  resumenDeSugerencias,
  siguienteDiaHabil,
  type ContextoAsistentePlanificacion,
  type ContextoAsistenteSolicitud,
} from './asistente-reglas';

function solicitud(
  cambios: Partial<ContextoAsistenteSolicitud> = {},
): ContextoAsistenteSolicitud {
  return {
    asignaciones: [{ id: 1, institucion: 'Instituto A', materia: 'Matemáticas' }],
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
    const reglas = evaluarReglasSolicitud(solicitud({ origenSeleccionadoId: 1 }));
    expect(reglas.some((r) => r.codigo === 'SOL-LISTO-01')).toBe(true);
  });

  it('propone textos base para una planificación vacía sin elegir la plataforma', () => {
    const reglas = evaluarReglasPlanificacion(planificacion());
    const objetivo = reglas.find((r) => r.codigo === 'PLAN-OBJETIVO-01');
    const plataforma = reglas.find((r) => r.codigo === 'PLAN-PLATAFORMA-01');
    expect(objetivo?.parche?.['objetivosAcordados']).toContain('Clase de fracciones');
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
      solicitud({ destinoEsComunidad: true, docenteDestinoSeleccionado: false }),
    );
    expect(resumenDeSugerencias(reglas)).toContain('error');
    expect(resumenDeSugerencias(reglas)).toContain('propuesta');
  });
});
