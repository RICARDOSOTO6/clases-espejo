import { Perfil } from '../models/auth.models';
import { afiliacionesActivas, afiliacionPorDefecto, etiquetaAfiliacion } from './afiliaciones';

function perfilCon(
  filas: {
    id: number;
    activo: boolean;
    tipo?: string;
    nombre: string;
  }[],
): Perfil {
  return {
    docente: {
      id: 1,
      gradoAcademico: '',
      especialidad: '',
      instituciones: filas.map((fila) => ({
        id: fila.id,
        numeroEmpleado: '',
        activo: fila.activo,
        institucion: {
          id: fila.id,
          nombre: fila.nombre,
          pais: 'México',
          codigoPais: 'MX',
          tipo: fila.tipo ?? 'INSTITUCION',
        },
      })),
    },
  } as unknown as Perfil;
}

describe('afiliaciones', () => {
  it('ignora las afiliaciones históricas', () => {
    const perfil = perfilCon([
      { id: 1, activo: true, nombre: 'Instituto A' },
      { id: 2, activo: false, nombre: 'Instituto B' },
    ]);
    expect(afiliacionesActivas(perfil).map((fila) => fila.id)).toEqual([1]);
  });

  it('elige automáticamente solo cuando hay una afiliación', () => {
    expect(afiliacionPorDefecto([])).toBeNull();
    expect(afiliacionPorDefecto([{ id: 7 } as never])).toBe(7);
    expect(afiliacionPorDefecto([{ id: 7 } as never, { id: 8 } as never])).toBeNull();
  });

  it('distingue la Comunidad de una institución', () => {
    const comunidad = {
      institucion: { nombre: 'Comunidad de Apoyo a Clases Espejo', tipo: 'COMUNIDAD' },
    } as never;
    const institucion = {
      institucion: { nombre: 'Instituto A', tipo: 'INSTITUCION' },
    } as never;
    expect(etiquetaAfiliacion(comunidad)).toBe('Comunidad de Apoyo para Clases Espejo');
    expect(etiquetaAfiliacion(institucion)).toBe('Instituto A');
  });
});
