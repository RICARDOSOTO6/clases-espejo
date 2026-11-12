import {
  compararAnuncios,
  esVigente,
  estadoEfectivo,
  pesoDePrioridad,
  vaEnLaBanda,
} from './estados-anuncio';

/**
 * Reglas del tablón de anuncios (fase 3).
 *
 * Lo que se fija aquí es lo que el panel y la banda dan por hecho y no se ve en
 * ninguna pantalla: que `VENCIDO` se deduce del reloj y no se guarda, que un
 * pausado no se muestra aunque esté en fechas, que la banda solo usa `ALTA` y
 * que, a igual prioridad, se enseña antes el que vence antes.
 */
describe('Reglas del tablón de anuncios', () => {
  const ahora = new Date('2026-11-11T12:00:00.000Z');

  const anuncio = (
    cambios: Partial<{
      id: number;
      estado: string;
      prioridad: string;
      iniciaEn: string;
      terminaEn: string;
    }> = {},
  ) => ({
    id: cambios.id ?? 1,
    estado: cambios.estado ?? 'PUBLICADO',
    prioridad: cambios.prioridad ?? 'ALTA',
    iniciaEn: new Date(cambios.iniciaEn ?? '2026-11-10T00:00:00.000Z'),
    terminaEn: new Date(cambios.terminaEn ?? '2026-11-20T00:00:00.000Z'),
  });

  it('un publicado dentro de fechas se ve', () => {
    expect(esVigente(anuncio(), ahora)).toBe(true);
    expect(estadoEfectivo(anuncio(), ahora)).toBe('PUBLICADO');
  });

  it('un borrador no se ve aunque esté dentro de las fechas', () => {
    const borrador = anuncio({ estado: 'BORRADOR' });
    expect(esVigente(borrador, ahora)).toBe(false);
    expect(estadoEfectivo(borrador, ahora)).toBe('BORRADOR');
  });

  it('un pausado no se muestra dentro de su vigencia, y sigue «pausado»', () => {
    const pausado = anuncio({ estado: 'PAUSADO' });
    expect(esVigente(pausado, ahora)).toBe(false);
    // El reloj no lo vence: pausar es una decisión de la CACE, no del tiempo.
    expect(estadoEfectivo(pausado, ahora)).toBe('PAUSADO');
  });

  it('al pasar la fecha de fin, publicado pasa a VENCIDO sin tocar la fila', () => {
    const terminado = anuncio({ terminaEn: '2026-11-11T11:59:00.000Z' });
    expect(esVigente(terminado, ahora)).toBe(false);
    expect(estadoEfectivo(terminado, ahora)).toBe('VENCIDO');
  });

  it('todavía no empieza: no se muestra, pero su estado guardado es PUBLICADO', () => {
    const futuro = anuncio({ iniciaEn: '2026-11-12T00:00:00.000Z' });
    expect(esVigente(futuro, ahora)).toBe(false);
    expect(estadoEfectivo(futuro, ahora)).toBe('PUBLICADO');
  });

  it('el fin es inclusivo: a la hora exacta de fin todavía se ve', () => {
    const justo = anuncio({ terminaEn: ahora.toISOString() });
    expect(esVigente(justo, ahora)).toBe(true);
  });

  it('un archivado nunca se vence: se queda archivado', () => {
    const archivado = anuncio({
      estado: 'ARCHIVADO',
      terminaEn: '2026-01-01T00:00:00.000Z',
    });
    expect(estadoEfectivo(archivado, ahora)).toBe('ARCHIVADO');
  });

  it('la banda solo admite prioridad ALTA', () => {
    expect(vaEnLaBanda(anuncio({ prioridad: 'ALTA' }), ahora)).toBe(true);
    expect(vaEnLaBanda(anuncio({ prioridad: 'MEDIA' }), ahora)).toBe(false);
    expect(vaEnLaBanda(anuncio({ prioridad: 'BAJA' }), ahora)).toBe(false);
    expect(vaEnLaBanda(anuncio({ estado: 'PAUSADO' }), ahora)).toBe(false);
    expect(vaEnLaBanda(anuncio({ estado: 'BORRADOR' }), ahora)).toBe(false);
  });

  it('ordena por prioridad y, a igual prioridad, por lo que vence antes', () => {
    const lista = [
      anuncio({
        id: 1,
        prioridad: 'BAJA',
        terminaEn: '2026-11-15T00:00:00.000Z',
      }),
      anuncio({
        id: 2,
        prioridad: 'ALTA',
        terminaEn: '2026-11-25T00:00:00.000Z',
      }),
      anuncio({
        id: 3,
        prioridad: 'MEDIA',
        terminaEn: '2026-11-18T00:00:00.000Z',
      }),
      anuncio({
        id: 4,
        prioridad: 'ALTA',
        terminaEn: '2026-11-14T00:00:00.000Z',
      }),
    ];
    expect([...lista].sort(compararAnuncios).map((a) => a.id)).toEqual([
      4, 2, 3, 1,
    ]);
  });

  it('una prioridad desconocida no se cuela delante de ALTA', () => {
    expect(pesoDePrioridad('ALTA')).toBeLessThan(pesoDePrioridad('BAJA'));
    expect(pesoDePrioridad('URGENTISIMA')).toBeGreaterThan(
      pesoDePrioridad('BAJA'),
    );
  });
});
