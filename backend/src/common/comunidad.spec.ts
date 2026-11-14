import {
  claseDePertenencia,
  esComunidad,
  esInstitucionReal,
  esInstitucionTemporal,
  nombreDePertenencia,
  puedeSerDestinoInstitucional,
  NOMBRE_COMUNIDAD,
  PAIS_COMUNIDAD,
  TIPO_COMUNIDAD,
} from './comunidad';

const REAL = { tipo: 'INSTITUCION', esTemporal: false, nombre: 'Calkiní' };
const RED = { tipo: 'COMUNIDAD', esTemporal: false, nombre: NOMBRE_COMUNIDAD };
const TEMPORAL = {
  tipo: 'INSTITUCION',
  esTemporal: true,
  nombre: 'Docente independiente · Ana',
};

describe('Comunidad como red (fase 6)', () => {
  it('distingue las tres clases de pertenencia', () => {
    expect(claseDePertenencia(REAL)).toBe('INSTITUCION');
    expect(claseDePertenencia(RED)).toBe('COMUNIDAD');
    expect(claseDePertenencia(TEMPORAL)).toBe('TEMPORAL');
  });

  it('sin institución cuenta como temporal, no como institución', () => {
    expect(claseDePertenencia(null)).toBe('TEMPORAL');
    expect(esInstitucionReal(null)).toBe(false);
    expect(esComunidad(undefined)).toBe(false);
  });

  it('una fila sin `tipo` es una institución real (compatibilidad)', () => {
    expect(claseDePertenencia({ esTemporal: false })).toBe('INSTITUCION');
    expect(esInstitucionReal({ esTemporal: false })).toBe(true);
  });

  it('la red no es institución real ni temporal', () => {
    expect(esInstitucionReal(RED)).toBe(false);
    expect(esInstitucionTemporal(RED)).toBe(false);
    expect(esComunidad(RED)).toBe(true);
  });

  it('la pertenencia se nombra sin país ni bandera', () => {
    expect(nombreDePertenencia(RED)).toBe(NOMBRE_COMUNIDAD);
    expect(nombreDePertenencia(TEMPORAL)).toBe('Sin institución');
    expect(nombreDePertenencia(REAL)).toBe('Calkiní');
  });

  it('solo una institución real, activa y aprobada puede ser destino', () => {
    expect(
      puedeSerDestinoInstitucional({
        ...REAL,
        activa: true,
        estadoCace: 'APROBADA',
      }),
    ).toBe(true);
    expect(
      puedeSerDestinoInstitucional({
        ...REAL,
        activa: false,
        estadoCace: 'APROBADA',
      }),
    ).toBe(false);
    expect(
      puedeSerDestinoInstitucional({
        ...REAL,
        activa: true,
        estadoCace: 'PENDIENTE',
      }),
    ).toBe(false);
    expect(
      puedeSerDestinoInstitucional({
        ...REAL,
        activa: true,
        archivadaEn: '2026-01-01',
      }),
    ).toBe(false);
  });

  it('la Comunidad nunca es destino institucional', () => {
    expect(
      puedeSerDestinoInstitucional({
        ...RED,
        activa: true,
        estadoCace: 'APROBADA',
      }),
    ).toBe(false);
  });

  it('el país de la red es interno y su código va vacío', () => {
    expect(PAIS_COMUNIDAD).toBe('Internacional');
    expect(TIPO_COMUNIDAD).toBe('COMUNIDAD');
    expect(NOMBRE_COMUNIDAD).toContain('Comunidad');
  });
});
