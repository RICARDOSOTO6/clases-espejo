import {
  responderEntrevistaSolicitud,
  type ContextoEntrevistaSolicitud,
} from './entrevista.logic';

function contexto(
  cambios: Partial<ContextoEntrevistaSolicitud> = {},
): ContextoEntrevistaSolicitud {
  return {
    asignaciones: [
      {
        id: 1,
        etiqueta: 'Instituto A · Matemáticas',
        institucion: 'Instituto A',
        materia: 'Matemáticas',
      },
    ],
    instituciones: [
      { id: 2, etiqueta: 'Instituto B (México)', tipo: 'INSTITUCION' },
      {
        id: 9,
        etiqueta: 'Comunidad de Apoyo — elegir docente',
        tipo: 'COMUNIDAD',
      },
    ],
    docentesRed: [{ usuarioId: 7, etiqueta: 'Beto Docente' }],
    valores: {
      asignacionOrigenId: 1,
      institucionDestinoId: null,
      docenteDestinoUsuarioId: null,
      fechaPropuesta: '',
      titulo: '',
      objetivo: '',
    },
    fechaHoy: '2026-12-14',
    fechaMinima: '2026-12-22',
    diasMinimos: 8,
    ...cambios,
  };
}

describe('entrevista del asistente de solicitud', () => {
  it('pregunta el destino primero cuando ya hay una sola afiliación', () => {
    const r = responderEntrevistaSolicitud(contexto());
    expect(r.completado).toBe(false);
    expect(r.campo).toBe('destino');
    expect(r.paso).toBe(1);
    expect(r.total).toBe(4);
    expect(r.opciones?.length).toBe(2);
  });

  it('pregunta primero la afiliación cuando hay varias', () => {
    const r = responderEntrevistaSolicitud(
      contexto({
        asignaciones: [
          {
            id: 1,
            etiqueta: 'A · Matemáticas',
            institucion: 'A',
            materia: 'Matemáticas',
          },
          {
            id: 2,
            etiqueta: 'B · Física',
            institucion: 'B',
            materia: 'Física',
          },
        ],
        valores: { ...contexto().valores, asignacionOrigenId: null },
      }),
    );
    expect(r.campo).toBe('origen');
    expect(r.opciones?.map((o) => o.valor)).toEqual([1, 2]);
  });

  it('pide elegir docente si el destino es la Comunidad', () => {
    const r = responderEntrevistaSolicitud(
      contexto({
        valores: { ...contexto().valores, institucionDestinoId: 9 },
      }),
    );
    expect(r.campo).toBe('docente');
    expect(r.opciones?.[0]?.parche).toEqual({ docenteDestinoUsuarioId: 7 });
  });

  it('propone la fecha mínima hábil y la acepta como parche', () => {
    const r = responderEntrevistaSolicitud(
      contexto({
        valores: { ...contexto().valores, institucionDestinoId: 2 },
      }),
    );
    expect(r.campo).toBe('fecha');
    expect(r.opciones?.[0]?.parche).toEqual({ fechaPropuesta: '2026-12-22' });
  });

  it('propone título y objetivo en una sola pregunta', () => {
    const r = responderEntrevistaSolicitud(
      contexto({
        valores: {
          ...contexto().valores,
          institucionDestinoId: 2,
          fechaPropuesta: '2026-12-22',
        },
      }),
    );
    expect(r.campo).toBe('objetivo');
    expect(r.opciones?.[0]?.parche?.['titulo']).toContain('Matemáticas');
    expect(r.opciones?.[0]?.parche?.['objetivo']).toContain('Instituto A');
  });

  it('termina con un resumen cuando todo está completo', () => {
    const r = responderEntrevistaSolicitud(
      contexto({
        valores: {
          asignacionOrigenId: 1,
          institucionDestinoId: 2,
          docenteDestinoUsuarioId: null,
          fechaPropuesta: '2026-12-22',
          titulo: 'Clase de fracciones',
          objetivo: 'Compartir fracciones con ambos grupos.',
        },
      }),
    );
    expect(r.completado).toBe(true);
    expect(r.resumen?.length).toBeGreaterThan(0);
  });
});
