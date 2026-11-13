import {
  DESTINO_DOCENTE,
  DESTINO_INSTITUCION,
  ESTADO_SOLICITUD_ACEPTADA,
  ESTADO_SOLICITUD_ASIGNADA,
  ESTADO_SOLICITUD_BORRADOR,
  ESTADO_SOLICITUD_CLASE_CREADA,
  ESTADO_SOLICITUD_EN_REVISION,
  ESTADO_SOLICITUD_ENVIADA,
  ESTADO_SOLICITUD_RECHAZADA,
  ESTADO_SOLICITUD_RETIRADA,
  ESTADO_SOLICITUD_VENCIDA,
  MAXIMO_SOLICITUDES_PENDIENTES,
  VIGENCIA_DIAS,
  accionPendiente,
  estaVencida,
  estadoVisible,
  fechaDeVencimiento,
  puedeResolverse,
  puedeRetirarse,
  textoDeEstado,
  transicionValida,
} from './solicitudes-colaboracion';

describe('Reglas de las solicitudes de colaboración (fase 5)', () => {
  const abierta = (estado: string, expiraEn: Date | null = null) => ({
    estado,
    expiraEn,
  });

  it('una solicitud enviada vence a los 30 días', () => {
    const ahora = new Date('2026-11-13T12:00:00Z');
    const vence = fechaDeVencimiento(ahora);
    const dias = Math.round(
      (vence.getTime() - ahora.getTime()) / (24 * 60 * 60 * 1000),
    );
    expect(dias).toBe(VIGENCIA_DIAS);
    expect(estaVencida(abierta(ESTADO_SOLICITUD_ENVIADA, vence), ahora)).toBe(
      false,
    );
    const despues = new Date(vence.getTime() + 1000);
    expect(estaVencida(abierta(ESTADO_SOLICITUD_ENVIADA, vence), despues)).toBe(
      true,
    );
  });

  it('una solicitud ya resuelta no «se vence» por la fecha', () => {
    const ayer = new Date(Date.now() - 86_400_000);
    expect(estaVencida(abierta(ESTADO_SOLICITUD_RECHAZADA, ayer))).toBe(false);
    expect(estaVencida(abierta(ESTADO_SOLICITUD_CLASE_CREADA, ayer))).toBe(
      false,
    );
  });

  it('el estado visible dice VENCIDA aunque la base diga otra cosa', () => {
    const ayer = new Date(Date.now() - 86_400_000);
    expect(estadoVisible(abierta(ESTADO_SOLICITUD_EN_REVISION, ayer))).toBe(
      ESTADO_SOLICITUD_VENCIDA,
    );
    expect(estadoVisible(abierta(ESTADO_SOLICITUD_ENVIADA, null))).toBe(
      ESTADO_SOLICITUD_ENVIADA,
    );
  });

  it('solo se retira una solicitud que sigue abierta', () => {
    expect(puedeRetirarse(ESTADO_SOLICITUD_ENVIADA)).toBe(true);
    expect(puedeRetirarse(ESTADO_SOLICITUD_EN_REVISION)).toBe(true);
    expect(puedeRetirarse(ESTADO_SOLICITUD_ASIGNADA)).toBe(true);
    for (const cerrada of [
      ESTADO_SOLICITUD_ACEPTADA,
      ESTADO_SOLICITUD_CLASE_CREADA,
      ESTADO_SOLICITUD_RECHAZADA,
      ESTADO_SOLICITUD_RETIRADA,
      ESTADO_SOLICITUD_VENCIDA,
    ]) {
      expect(puedeRetirarse(cerrada)).toBe(false);
      expect(puedeResolverse(cerrada)).toBe(false);
    }
  });

  it('el flujo a una institución pasa por revisión y por asignación', () => {
    expect(
      transicionValida(ESTADO_SOLICITUD_ENVIADA, ESTADO_SOLICITUD_EN_REVISION),
    ).toBe(true);
    expect(
      transicionValida(ESTADO_SOLICITUD_EN_REVISION, ESTADO_SOLICITUD_ASIGNADA),
    ).toBe(true);
    expect(
      transicionValida(ESTADO_SOLICITUD_ASIGNADA, ESTADO_SOLICITUD_ACEPTADA),
    ).toBe(true);
    expect(
      transicionValida(
        ESTADO_SOLICITUD_ACEPTADA,
        ESTADO_SOLICITUD_CLASE_CREADA,
      ),
    ).toBe(true);
  });

  it('no se puede saltar de enviada a clase creada', () => {
    expect(
      transicionValida(ESTADO_SOLICITUD_ENVIADA, ESTADO_SOLICITUD_CLASE_CREADA),
    ).toBe(false);
    expect(
      transicionValida(ESTADO_SOLICITUD_CLASE_CREADA, ESTADO_SOLICITUD_ENVIADA),
    ).toBe(false);
    expect(
      transicionValida(ESTADO_SOLICITUD_RECHAZADA, ESTADO_SOLICITUD_ENVIADA),
    ).toBe(false);
  });

  it('una solicitud a un docente se acepta sin pasar por revisión', () => {
    expect(
      transicionValida(ESTADO_SOLICITUD_ENVIADA, ESTADO_SOLICITUD_ACEPTADA),
    ).toBe(true);
  });

  it('los textos dicen qué falta y quién tiene que actuar', () => {
    expect(textoDeEstado(ESTADO_SOLICITUD_ASIGNADA)).toContain('confirme');
    expect(textoDeEstado(ESTADO_SOLICITUD_BORRADOR)).toBe('Borrador');
    expect(
      accionPendiente({
        estado: ESTADO_SOLICITUD_ENVIADA,
        destinoTipo: DESTINO_INSTITUCION,
        expiraEn: null,
      }),
    ).toContain('institución');
    expect(
      accionPendiente({
        estado: ESTADO_SOLICITUD_ENVIADA,
        destinoTipo: DESTINO_DOCENTE,
        expiraEn: null,
      }),
    ).toContain('docente');
    expect(
      accionPendiente({
        estado: ESTADO_SOLICITUD_ENVIADA,
        destinoTipo: DESTINO_DOCENTE,
        expiraEn: new Date(Date.now() - 1000),
      }),
    ).toContain('a tiempo');
  });

  it('el tope de pendientes es de tres', () => {
    expect(MAXIMO_SOLICITUDES_PENDIENTES).toBe(3);
  });
});
