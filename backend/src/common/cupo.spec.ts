import {
  DOCENTES_MAXIMO,
  DOCENTES_MINIMO,
  MAXIMO_DOCENTES_POR_INSTITUCION,
  cupoAcotado,
  esCupoValido,
  estaCompleta,
  faltantes,
  invitadosDelCupo,
  maximoPorInstitucion,
  problemaParaSumarDocente,
  textoDeCupo,
  textoDeOcupacion,
  totalDeInvitados,
} from './cupo';

describe('Reglas del cupo de docentes (fase 4)', () => {
  it('acepta de 2 a 4 docentes y nada más', () => {
    for (const valido of [2, 3, 4]) {
      expect(esCupoValido(valido)).toBe(true);
    }
    for (const invalido of [
      0,
      1,
      5,
      10,
      -2,
      2.5,
      'tres',
      null,
      undefined,
      {},
    ]) {
      expect(esCupoValido(invalido)).toBe(false);
    }
    expect(DOCENTES_MINIMO).toBe(2);
    expect(DOCENTES_MAXIMO).toBe(4);
  });

  it('un cupo inválido cae al mínimo, no rompe la clase', () => {
    expect(cupoAcotado(3)).toBe(3);
    expect(cupoAcotado(4)).toBe(4);
    expect(cupoAcotado(undefined)).toBe(2);
    expect(cupoAcotado(9)).toBe(2);
    expect(cupoAcotado('dos')).toBe(2);
  });

  it('la invitación guarda invitados, no el total (compatibilidad con la fase 1)', () => {
    expect(invitadosDelCupo(2)).toBe(1);
    expect(invitadosDelCupo(3)).toBe(2);
    expect(invitadosDelCupo(4)).toBe(3);
    // Una invitación histórica tiene cupoMaximo = 1 y sigue valiendo por uno.
    expect(totalDeInvitados(1)).toBe(2);
    expect(totalDeInvitados(3)).toBe(4);
  });

  it('cuenta los lugares que quedan', () => {
    expect(faltantes(4, 1)).toBe(3);
    expect(faltantes(4, 2)).toBe(2);
    expect(faltantes(4, 4)).toBe(0);
    // Nunca negativos, aunque llegue un dato raro.
    expect(faltantes(3, 9)).toBe(0);
    expect(estaCompleta(3, 3)).toBe(true);
    expect(estaCompleta(3, 2)).toBe(false);
    expect(estaCompleta(2, 2)).toBe(true);
  });

  it('lo dice en palabras para las pantallas', () => {
    expect(textoDeCupo(4, 2)).toBe('Faltan 2 docentes');
    expect(textoDeCupo(3, 2)).toBe('Falta 1 docente');
    expect(textoDeCupo(2, 2)).toBe('Clase completa');
    expect(textoDeOcupacion(4, 2)).toBe('2 de 4 docentes');
    expect(textoDeOcupacion(2, 2)).toBe('2 de 2 docentes');
  });

  it('no deja sumar a quien ya está dentro', () => {
    expect(
      problemaParaSumarDocente({
        cupo: 4,
        docentes: 2,
        yaEstaDentro: true,
        docentesDeSuInstitucion: 1,
      }),
    ).toContain('ya forma parte');
  });

  it('no deja pasar del cupo', () => {
    expect(
      problemaParaSumarDocente({
        cupo: 3,
        docentes: 3,
        yaEstaDentro: false,
        docentesDeSuInstitucion: 1,
      }),
    ).toContain('todos los docentes');
    expect(
      problemaParaSumarDocente({
        cupo: 3,
        docentes: 2,
        yaEstaDentro: false,
        docentesDeSuInstitucion: 1,
      }),
    ).toBeNull();
  });

  it('una institución no aporta más de dos docentes', () => {
    expect(
      problemaParaSumarDocente({
        cupo: 4,
        docentes: 2,
        yaEstaDentro: false,
        docentesDeSuInstitucion: MAXIMO_DOCENTES_POR_INSTITUCION,
      }),
    ).toContain('como máximo 2 docentes');
    expect(
      problemaParaSumarDocente({
        cupo: 4,
        docentes: 2,
        yaEstaDentro: false,
        docentesDeSuInstitucion: 1,
      }),
    ).toBeNull();
  });

  it('la red no bloquea el cupo: varios miembros comparten institución', () => {
    // Fase 6: los integrantes de la Comunidad comparten una sola institución (la
    // red). Sin la excepción, el tercero chocaría con el tope de dos; con ella,
    // una clase de tres o de cuatro miembros es posible.
    for (const docentesDentro of [2, 3]) {
      expect(
        problemaParaSumarDocente({
          cupo: 4,
          docentes: docentesDentro,
          yaEstaDentro: false,
          docentesDeSuInstitucion: docentesDentro,
          esIndependiente: true,
        }),
      ).toBeNull();
    }
    // Una institución real con los mismos números sí queda bloqueada.
    expect(
      problemaParaSumarDocente({
        cupo: 4,
        docentes: 2,
        yaEstaDentro: false,
        docentesDeSuInstitucion: 2,
        esIndependiente: false,
      }),
    ).toContain('como máximo 2 docentes');
  });
  it('un docente independiente nunca choca con el tope de su institución', () => {
    // Su institución técnica es solo suya, así que el tope de dos no aplica.
    expect(
      problemaParaSumarDocente({
        cupo: 4,
        docentes: 2,
        yaEstaDentro: false,
        docentesDeSuInstitucion: 5,
        esIndependiente: true,
      }),
    ).toBeNull();
  });

  it('el máximo por institución se explica con el cupo delante', () => {
    expect(maximoPorInstitucion(2)).toBe(2);
    expect(maximoPorInstitucion(4)).toBe(2);
  });
});
