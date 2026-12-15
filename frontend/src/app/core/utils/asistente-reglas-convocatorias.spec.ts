import {
  evaluarReglasPostulacion,
  evaluarReglasPublicacion,
  type ContextoAsistentePostulacion,
  type ContextoAsistentePublicacion,
} from './asistente-reglas-convocatorias';

function postulacion(
  cambios: Partial<ContextoAsistentePostulacion> = {},
): ContextoAsistentePostulacion {
  return {
    tituloPublicacion: 'Clase de fracciones',
    mensaje: 'Hola. Me interesa participar en tu clase de fracciones y aportar mi experiencia.',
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
    const reglas = evaluarReglasPostulacion(postulacion({ afiliacionSeleccionadaId: null }));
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
      postulacion({ mensaje: 'Hola, escríbeme a docente@ejemplo.com para coordinar la clase.' }),
    );
    expect(contacto.some((r) => r.codigo === 'POST-CONTACTO-01')).toBe(true);
  });

  it('no confunde una fecha con un teléfono', () => {
    const reglas = evaluarReglasPostulacion(
      postulacion({
        mensaje: 'Hola. Me interesa participar en la clase del 2026-12-21 y aportar mi experiencia.',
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
