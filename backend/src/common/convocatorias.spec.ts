import {
  ESTADO_CONVOCATORIA_BORRADOR,
  ESTADO_CONVOCATORIA_CANCELADA,
  ESTADO_CONVOCATORIA_CERRADA,
  ESTADO_CONVOCATORIA_CON_POSTULACIONES,
  ESTADO_CONVOCATORIA_EMPAREJADA,
  ESTADO_CONVOCATORIA_PUBLICADA,
  ESTADO_CONVOCATORIA_VENCIDA,
  MAXIMO_PUBLICACIONES_ACTIVAS,
  VIGENCIA_DIAS_MAXIMA,
  VIGENCIA_DIAS_MINIMA,
  VIGENCIA_DIAS_POR_DEFECTO,
  diasParaVencer,
  estadoVisible,
  estaVencida,
  fechaDeVencimiento,
  normalizarFiltros,
  ordenDePrisma,
  problemaDeTextoPublico,
  puedePublicarse,
  vigenciaAcotada,
} from './convocatorias';

const AHORA = new Date('2026-11-11T12:00:00.000Z');
const enDias = (dias: number) =>
  new Date(AHORA.getTime() + dias * 24 * 60 * 60 * 1000);

describe('reglas de «Buscar par» (fase 2)', () => {
  describe('estados y vigencia', () => {
    it('una publicación publicada y vigente no está vencida', () => {
      const fila = {
        estado: ESTADO_CONVOCATORIA_PUBLICADA,
        expiraEn: enDias(10),
      };
      expect(estaVencida(fila, AHORA)).toBe(false);
      expect(estadoVisible(fila, AHORA)).toBe(ESTADO_CONVOCATORIA_PUBLICADA);
    });

    it('pasada la fecha se muestra VENCIDA aunque en la base siga PUBLICADA', () => {
      const fila = {
        estado: ESTADO_CONVOCATORIA_PUBLICADA,
        expiraEn: enDias(-1),
      };
      expect(estaVencida(fila, AHORA)).toBe(true);
      expect(estadoVisible(fila, AHORA)).toBe(ESTADO_CONVOCATORIA_VENCIDA);
    });

    it('una emparejada no se trata como vencida', () => {
      const fila = {
        estado: ESTADO_CONVOCATORIA_EMPAREJADA,
        expiraEn: enDias(-5),
      };
      expect(estaVencida(fila, AHORA)).toBe(false);
      expect(estadoVisible(fila, AHORA)).toBe(ESTADO_CONVOCATORIA_EMPAREJADA);
    });

    it('la fecha de vencimiento cae 30 días después por defecto', () => {
      expect(
        fechaDeVencimiento(VIGENCIA_DIAS_POR_DEFECTO, AHORA).toISOString(),
      ).toBe('2026-12-11T12:00:00.000Z');
    });

    it('cuenta los días que faltan y los negativos si ya pasó', () => {
      expect(diasParaVencer(enDias(3), AHORA)).toBe(3);
      expect(diasParaVencer(enDias(-2), AHORA)).toBe(-2);
      expect(diasParaVencer(null, AHORA)).toBeNull();
    });

    it('la vigencia pedida se acota al rango permitido', () => {
      expect(vigenciaAcotada(undefined)).toBe(VIGENCIA_DIAS_POR_DEFECTO);
      expect(vigenciaAcotada(0)).toBe(VIGENCIA_DIAS_MINIMA);
      expect(vigenciaAcotada(500)).toBe(VIGENCIA_DIAS_MAXIMA);
      expect(vigenciaAcotada(15)).toBe(15);
    });
  });

  describe('qué se puede publicar', () => {
    const con = (estado: string) => ({ estado, expiraEn: null });

    it('un borrador sí', () => {
      expect(puedePublicarse(con(ESTADO_CONVOCATORIA_BORRADOR))).toBe(true);
    });

    it('una vencida, cerrada o cancelada se puede volver a publicar', () => {
      for (const estado of [
        ESTADO_CONVOCATORIA_VENCIDA,
        ESTADO_CONVOCATORIA_CERRADA,
        ESTADO_CONVOCATORIA_CANCELADA,
      ]) {
        expect(puedePublicarse(con(estado))).toBe(true);
      }
    });

    it('una publicada o emparejada no se vuelve a publicar', () => {
      for (const estado of [
        ESTADO_CONVOCATORIA_PUBLICADA,
        ESTADO_CONVOCATORIA_CON_POSTULACIONES,
        ESTADO_CONVOCATORIA_EMPAREJADA,
      ]) {
        expect(puedePublicarse(con(estado))).toBe(false);
      }
    });

    it('el tope de publicaciones activas es 3', () => {
      expect(MAXIMO_PUBLICACIONES_ACTIVAS).toBe(3);
    });
  });

  describe('texto público sin datos de contacto', () => {
    it('acepta texto normal', () => {
      expect(
        problemaDeTextoPublico(
          'Resolver ecuaciones de segundo grado en equipos mixtos.',
        ),
      ).toBeNull();
    });

    it('rechaza un correo', () => {
      expect(problemaDeTextoPublico('escríbeme a ana@example.com')).toContain(
        'correo',
      );
    });

    it('rechaza un enlace', () => {
      expect(problemaDeTextoPublico('info en https://example.com')).toContain(
        'enlace',
      );
      expect(problemaDeTextoPublico('mira www.example.com')).toContain(
        'enlace',
      );
    });

    it('rechaza un teléfono largo', () => {
      expect(problemaDeTextoPublico('llámame al +52 981 123 4567')).toContain(
        'teléfono',
      );
    });

    it('no confunde una fecha ni un número de alumnos con un teléfono', () => {
      expect(
        problemaDeTextoPublico('Clase el 15 de marzo para 30 alumnos'),
      ).toBeNull();
    });
  });

  describe('filtros del tablero', () => {
    it('normaliza lo que llega por la URL y descarta basura', () => {
      const filtros = normalizarFiltros({
        texto: '  álgebra ',
        pais: 'México',
        desde: '2026-12-01',
        hasta: '01/12/2026',
        orden: 'inventado',
      });
      expect(filtros.texto).toBe('álgebra');
      expect(filtros.pais).toBe('México');
      expect(filtros.desde).toBe('2026-12-01');
      expect(filtros.hasta).toBeUndefined();
      expect(filtros.orden).toBe('recientes');
    });

    it('el orden por defecto es el más reciente', () => {
      expect(ordenDePrisma(undefined)).toEqual({ publicadaEn: 'desc' });
      expect(ordenDePrisma('porVencer')).toEqual({ expiraEn: 'asc' });
      expect(ordenDePrisma('inicio')).toEqual({ fechaInicio: 'asc' });
    });
  });
});
