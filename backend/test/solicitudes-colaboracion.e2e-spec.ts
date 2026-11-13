/**
 * Fase 5: solicitudes directas de colaboración.
 *
 * Cubre lo que la guía pide comprobar: la solicitud a una institución (que la
 * asigna a un docente y ese docente confirma), la solicitud a un docente (que
 * responde él), que rechazar o retirar no crean clase, el tope de pendientes, el
 * bloqueo de duplicados, la solicitud vencida y que no se exponen datos de
 * contacto.
 *
 * No levanta el puerto 3001: usa la aplicación en proceso y la base `_test`.
 */
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import {
  autenticado,
  crearAppE2E,
  iniciarSesion,
  limpiarBase,
  sembrarBase,
  type AppE2E,
  type CorreoSimulado,
  type Semilla,
} from './base-e2e';
import type { PrismaService } from '../src/prisma/prisma.service';

jest.setTimeout(180000);

describe('Fase 5: solicitudes directas de colaboración', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let correo: CorreoSimulado;
  let semilla: Semilla;

  const altaSolo = {
    apellidoPaterno: 'Solicitud',
    apellidoMaterno: 'Prueba',
    pais: 'México',
    codigoPais: 'MX',
    materiaPrincipal: 'Matemáticas',
    gradoAcademico: 'Maestría',
    especialidad: 'Educación',
    password: 'PracticaSegura12',
    aceptaAviso: true,
  };

  const tokenConfirmacionDe = (destinatario: string): string => {
    const llamada = [...correo.llamadas]
      .reverse()
      .find(
        (l) =>
          l.metodo === 'sendConfirmacionCorreo' &&
          l.argumentos[0] === destinatario,
      );
    const valor = llamada?.argumentos[1];
    return typeof valor === 'string' ? valor : '';
  };

  const docenteSolitario = async (
    direccion: string,
    nombres: string,
  ): Promise<string> => {
    await request(app.getHttpServer())
      .post('/auth/registro-docente-solitario')
      .send({ ...altaSolo, nombres, correo: direccion })
      .expect(201);
    await request(app.getHttpServer())
      .get('/auth/confirmar-correo')
      .query({ token: tokenConfirmacionDe(direccion) })
      .expect(200);
    return iniciarSesion(app, direccion, altaSolo.password);
  };

  let ana: string;
  let beto: string;
  let carla: string;
  let docenteA: string;

  const propuesta = {
    titulo: 'Proporciones entre dos aulas',
    materia: 'Matemáticas',
    nivelEducativo: 'Bachillerato',
    objetivo:
      'Resolver un problema de proporciones con datos de dos ciudades distintas.',
    mensaje:
      'Hola, me gustaría dar esta clase con tu grupo. ¿Te interesa que la preparemos juntos?',
  };

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    correo = e2e.correo;

    await limpiarBase(prisma);
    semilla = await sembrarBase(prisma);

    ana = await docenteSolitario('ana.solicitud@prueba.mx', 'Ana');
    beto = await docenteSolitario('beto.solicitud@prueba.mx', 'Beto');
    carla = await docenteSolitario('carla.solicitud@prueba.mx', 'Carla');
    docenteA = await iniciarSesion(app, semilla.correos.docenteA);
  });

  afterAll(async () => {
    await app.close();
  });

  const enviar = (token: string, cuerpo: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/solicitudes-colaboracion')
      .set(autenticado(token))
      .send(cuerpo);

  it('el docente sin institución tiene bandeja como cualquier otro', async () => {
    const bandeja = await request(app.getHttpServer())
      .get('/solicitudes-colaboracion')
      .set(autenticado(ana))
      .expect(200);

    expect(bandeja.body.enviadas).toEqual([]);
    expect(bandeja.body.recibidas).toEqual([]);
    expect(bandeja.body.contadores.enviadasPendientes).toBe(0);
  });

  it('una solicitud a una institución la asigna la institución y la confirma el docente', async () => {
    const creada = await enviar(ana, {
      ...propuesta,
      destinoTipo: 'INSTITUCION',
      institucionDestinoId: semilla.institucionAId,
    }).expect(201);
    expect(creada.body.estado).toBe('ENVIADA');
    expect(creada.body.destino.nombre).toContain('Prueba');
    // Sin datos de contacto en la respuesta.
    expect(JSON.stringify(creada.body)).not.toContain('@prueba');

    // La institución la ve en su bandeja (el agente de esa institución).
    const institucional = await request(app.getHttpServer())
      .get(`/instituciones/${semilla.institucionAId}/solicitudes`)
      .set(autenticado(docenteA))
      .expect(200);
    expect(
      (institucional.body as { id: number }[]).some(
        (fila) => fila.id === creada.body.id,
      ),
    ).toBe(true);

    // El docente asignado es el docente A (mismo usuario que mira la bandeja).
    const asignada = await request(app.getHttpServer())
      .post(
        `/instituciones/${semilla.institucionAId}/solicitudes/${creada.body.id}/asignar`,
      )
      .set(autenticado(docenteA))
      .send({ docenteUsuarioId: semilla.usuarioDocenteA })
      .expect(201);
    expect(asignada.body.mensaje).toBeTruthy();

    // La clase no existe todavía: falta la confirmación del docente.
    const trasAsignar = await prisma.solicitudColaboracion.findUniqueOrThrow({
      where: { id: creada.body.id },
      select: { estado: true, proyectoId: true },
    });
    expect(trasAsignar.estado).toBe('ASIGNADA');
    expect(trasAsignar.proyectoId).toBeNull();

    const confirmada = await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${creada.body.id}/confirmar`)
      .set(autenticado(docenteA))
      .send({})
      .expect(201);
    expect(confirmada.body.proyectoId).toBeTruthy();

    const proyecto = await prisma.proyectoClaseEspejo.findUniqueOrThrow({
      where: { id: confirmada.body.proyectoId },
      select: { docentes: true, solicitud: { select: { estado: true } } },
    });
    expect(proyecto.docentes).toHaveLength(2);
    expect(proyecto.solicitud.estado).toBe('APROBADA');

    const solicitud = await prisma.solicitudColaboracion.findUniqueOrThrow({
      where: { id: creada.body.id },
      select: { estado: true, proyectoId: true },
    });
    expect(solicitud.estado).toBe('CLASE_CREADA');
    expect(solicitud.proyectoId).toBe(confirmada.body.proyectoId);
  });

  it('una solicitud a un docente la responde él y crea la clase', async () => {
    const docenteBeto = await prisma.docente.findFirstOrThrow({
      where: { usuario: { correo: 'beto.solicitud@prueba.mx' } },
      select: { usuarioId: true },
    });

    const creada = await enviar(ana, {
      ...propuesta,
      titulo: 'Otra clase entre dos docentes',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: docenteBeto.usuarioId,
    }).expect(201);
    expect(creada.body.estado).toBe('ENVIADA');

    // Le llega a Beto en su bandeja y puede aceptarla sin pedir permiso a nadie.
    const bandeja = await request(app.getHttpServer())
      .get('/solicitudes-colaboracion')
      .set(autenticado(beto))
      .expect(200);
    const recibida = (
      bandeja.body.recibidas as { id: number; puedoResponder: boolean }[]
    ).find((fila) => fila.id === creada.body.id);
    expect(recibida?.puedoResponder).toBe(true);

    const aceptada = await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${creada.body.id}/aceptar`)
      .set(autenticado(beto))
      .send({})
      .expect(201);
    expect(aceptada.body.proyectoId).toBeTruthy();
  });

  it('rechazar y retirar no crean ninguna clase', async () => {
    const docenteCarla = await prisma.docente.findFirstOrThrow({
      where: { usuario: { correo: 'carla.solicitud@prueba.mx' } },
      select: { usuarioId: true },
    });

    const paraCarla = await enviar(ana, {
      ...propuesta,
      titulo: 'Clase que Carla rechaza',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: docenteCarla.usuarioId,
    }).expect(201);
    const rechazada = await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${paraCarla.body.id}/rechazar`)
      .set(autenticado(carla))
      .send({ motivo: 'No me cuadran las fechas' })
      .expect(201);
    expect(rechazada.body.mensaje).toBeTruthy();

    const enBase = await prisma.solicitudColaboracion.findUniqueOrThrow({
      where: { id: paraCarla.body.id },
      select: { estado: true, motivoRechazo: true, proyectoId: true },
    });
    expect(enBase.estado).toBe('RECHAZADA');
    expect(enBase.motivoRechazo).toContain('fechas');
    expect(enBase.proyectoId).toBeNull();

    // Retirar: la envía Ana a **otro** docente (a Carla no se le puede repetir en
    // 24 horas) y la retira Ana.
    const docenteBeto = await prisma.docente.findFirstOrThrow({
      where: { usuario: { correo: 'beto.solicitud@prueba.mx' } },
      select: { usuarioId: true },
    });
    // Destino distinto de los ya usados: no se puede repetir en 24 horas.
    const docenteInstitucionalB = await prisma.docente.findFirstOrThrow({
      where: { usuario: { correo: semilla.correos.docenteB } },
      select: { usuarioId: true },
    });
    void docenteBeto;
    const retirable = await enviar(ana, {
      ...propuesta,
      titulo: 'Clase que Ana retira',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: docenteInstitucionalB.usuarioId,
    }).expect(201);
    await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${retirable.body.id}/retirar`)
      .set(autenticado(ana))
      .send({})
      .expect(201);

    const trasRetirar = await prisma.solicitudColaboracion.findUniqueOrThrow({
      where: { id: retirable.body.id },
      select: { estado: true },
    });
    expect(trasRetirar.estado).toBe('RETIRADA');
  });

  it('no se repite una solicitud a la misma persona en 24 horas', async () => {
    const docenteCarla = await prisma.docente.findFirstOrThrow({
      where: { usuario: { correo: 'carla.solicitud@prueba.mx' } },
      select: { usuarioId: true },
    });
    const primera = await enviar(ana, {
      ...propuesta,
      titulo: 'Solicitud repetida',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: docenteCarla.usuarioId,
    });
    expect([201, 409]).toContain(primera.status);
    const segunda = await enviar(ana, {
      ...propuesta,
      titulo: 'Solicitud repetida otra vez',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: docenteCarla.usuarioId,
    });
    expect(segunda.status).toBe(409);
  });

  it('el tope de solicitudes pendientes es de tres', async () => {
    // Carla no puede tener más de tres enviadas sin resolver. Se manda a cuatro
    // docentes distintos para que el «no» sea por el tope y no por duplicado.
    await prisma.solicitudColaboracion.updateMany({
      where: { estado: { in: ['ENVIADA', 'EN_REVISION', 'ASIGNADA'] } },
      data: { estado: 'VENCIDA' },
    });

    const destinos: number[] = [];
    for (const correo of [
      'beto.solicitud@prueba.mx',
      'ana.solicitud@prueba.mx',
      semilla.correos.docenteA,
      semilla.correos.docenteB,
    ]) {
      const docente = await prisma.docente.findFirstOrThrow({
        where: { usuario: { correo } },
        select: { usuarioId: true },
      });
      destinos.push(docente.usuarioId);
    }

    for (let i = 0; i < 3; i += 1) {
      await enviar(carla, {
        ...propuesta,
        titulo: `Solicitud ${i + 1} de Carla`,
        materia: `Materia ${i + 1}`,
        destinoTipo: 'DOCENTE',
        docenteDestinoUsuarioId: destinos[i],
      }).expect(201);
    }

    const cuarta = await enviar(carla, {
      ...propuesta,
      titulo: 'Una cuarta de más',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: destinos[3],
    });
    expect(cuarta.status).toBe(409);
    expect(cuarta.body.message).toContain('3');
  });

  it('una solicitud vencida no se puede aceptar', async () => {
    // Beto no ha enviado nada todavía: así no choca con el tope ni con el
    // bloqueo de repetir destino en 24 horas.
    const filaDocenteA = await prisma.docente.findFirstOrThrow({
      where: { usuario: { correo: semilla.correos.docenteA } },
      select: { usuarioId: true },
    });
    const creada = await enviar(beto, {
      ...propuesta,
      titulo: 'Solicitud que vence',
      destinoTipo: 'DOCENTE',
      docenteDestinoUsuarioId: filaDocenteA.usuarioId,
    }).expect(201);

    await prisma.solicitudColaboracion.update({
      where: { id: creada.body.id },
      data: { expiraEn: new Date(Date.now() - 60_000) },
    });

    const aceptar = await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${creada.body.id}/aceptar`)
      .set(autenticado(docenteA))
      .send({});
    expect([409, 410]).toContain(aceptar.status);

    // Al leer la bandeja queda marcada como vencida.
    await request(app.getHttpServer())
      .get('/solicitudes-colaboracion')
      .set(autenticado(beto))
      .expect(200);
    const enBase = await prisma.solicitudColaboracion.findUniqueOrThrow({
      where: { id: creada.body.id },
      select: { estado: true },
    });
    expect(enBase.estado).toBe('VENCIDA');
  });

  it('nadie resuelve la solicitud de otro', async () => {
    const creada = await enviar(beto, {
      ...propuesta,
      titulo: 'Solicitud ajena',
      destinoTipo: 'INSTITUCION',
      institucionDestinoId: semilla.institucionBId,
    }).expect(201);

    // Ana no es la destinataria ni pertenece a esa institución.
    await request(app.getHttpServer())
      .post(`/solicitudes-colaboracion/${creada.body.id}/rechazar`)
      .set(autenticado(ana))
      .send({ motivo: 'No es mía' })
      .expect(403);
  });
});
