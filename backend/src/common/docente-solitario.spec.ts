import {
  ESTADO_INVITACION_ACTIVA,
  ESTADO_INVITACION_USADA,
  MAXIMO_SESIONES,
  VIGENCIA_INVITACION_MS,
  claveDeMateria,
  estaVencida,
  nombreInstitucionTemporal,
  normalizarSesiones,
  periodoEscolarActual,
  problemaDeSesiones,
  sesionesGuardadas,
} from './docente-solitario';

const AHORA = new Date('2026-11-10T12:00:00.000Z');
const enDias = (dias: number, hora = 12) => {
  const fecha = new Date(AHORA);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  fecha.setUTCHours(hora, 0, 0, 0);
  return fecha.toISOString();
};
const sesion = (dias: number, titulo = 'Sesión', duracion = 60) => ({
  titulo,
  fechaHora: enDias(dias),
  duracionMinutos: duracion,
  enlaceVirtual: '',
});

describe('reglas del docente sin institución (Fase 1)', () => {
  describe('sesiones del borrador', () => {
    it('pide al menos una sesión', () => {
      expect(problemaDeSesiones([], AHORA)).toContain('al menos una sesión');
    });

    it('acepta dos sesiones futuras en orden', () => {
      expect(problemaDeSesiones([sesion(10), sesion(12)], AHORA)).toBeNull();
    });

    it('rechaza una sesión en el pasado', () => {
      expect(problemaDeSesiones([sesion(-1)], AHORA)).toContain('futuro');
    });

    it('rechaza sesiones desordenadas', () => {
      expect(problemaDeSesiones([sesion(12), sesion(10)], AHORA)).toContain(
        'orden cronológico',
      );
    });

    it('permite dos sesiones al mismo tiempo (el orden no se rompe)', () => {
      expect(problemaDeSesiones([sesion(10), sesion(10)], AHORA)).toBeNull();
    });

    it('rechaza más sesiones de las permitidas', () => {
      const muchas = Array.from({ length: MAXIMO_SESIONES + 1 }, (_, i) =>
        sesion(10 + i),
      );
      expect(problemaDeSesiones(muchas, AHORA)).toContain(
        String(MAXIMO_SESIONES),
      );
    });

    it('exige un título en cada sesión', () => {
      expect(problemaDeSesiones([sesion(10, '  ')], AHORA)).toContain('título');
    });

    it('acota la duración entre 15 y 480 minutos', () => {
      expect(problemaDeSesiones([sesion(10, 'Sesión', 5)], AHORA)).toContain(
        'duración',
      );
      expect(problemaDeSesiones([sesion(10, 'Sesión', 600)], AHORA)).toContain(
        'duración',
      );
    });
  });

  describe('normalizarSesiones', () => {
    it('convierte la fecha a instante ISO en UTC', () => {
      const [normalizada] = normalizarSesiones([
        { titulo: ' Uno ', fechaHora: '2026-11-20T18:00:00-06:00' },
      ]);
      expect(normalizada.fechaHora).toBe('2026-11-21T00:00:00.000Z');
      expect(normalizada.titulo).toBe('Uno');
      expect(normalizada.duracionMinutos).toBe(60);
    });

    it('no rompe con una entrada que no es una lista', () => {
      expect(normalizarSesiones('nada')).toEqual([]);
      expect(sesionesGuardadas(null)).toEqual([]);
    });
  });

  describe('vencimiento del enlace', () => {
    it('una invitación activa con fecha pasada está vencida', () => {
      expect(
        estaVencida(
          {
            estado: ESTADO_INVITACION_ACTIVA,
            expiraEn: new Date(AHORA.getTime() - 1000),
          },
          AHORA,
        ),
      ).toBe(true);
    });

    it('la vigencia es de 7 días', () => {
      expect(VIGENCIA_INVITACION_MS).toBe(7 * 24 * 60 * 60 * 1000);
      expect(
        estaVencida(
          {
            estado: ESTADO_INVITACION_ACTIVA,
            expiraEn: new Date(AHORA.getTime() + 1000),
          },
          AHORA,
        ),
      ).toBe(false);
    });

    it('una invitación usada no se trata como vencida', () => {
      expect(
        estaVencida(
          {
            estado: ESTADO_INVITACION_USADA,
            expiraEn: new Date(AHORA.getTime() - 1000),
          },
          AHORA,
        ),
      ).toBe(false);
    });
  });

  describe('nombres y claves', () => {
    it('la institución técnica lleva el nombre de la persona', () => {
      expect(nombreInstitucionTemporal('Ana  Gómez ')).toBe(
        'Docente independiente · Ana Gómez',
      );
    });

    it('la clave de materia quita acentos y signos', () => {
      expect(claveDeMateria('Matemáticas y Física')).toBe(
        'MATEMATICAS-Y-FISICA',
      );
      expect(claveDeMateria('  ')).toBe('MATERIA');
    });

    it('el periodo escolar es el año', () => {
      expect(periodoEscolarActual(AHORA)).toBe('2026');
    });
  });
});
