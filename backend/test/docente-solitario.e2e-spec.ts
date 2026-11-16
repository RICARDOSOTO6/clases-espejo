/**
 * Flujo crítico de la fase 1: un docente sin institución se registra, crea una
 * clase y se empareja con otro docente mediante una URL privada.
 *
 * No levanta el puerto 3001: usa la aplicación en proceso y la base `_test`.
 */
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import {
  crearAppE2E,
  fechaFutura,
  limpiarBase,
  type AppE2E,
  type CorreoSimulado,
} from './base-e2e';
import type { PrismaService } from '../src/prisma/prisma.service';

jest.setTimeout(120000);

describe('Fase 1: docente solitario', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let correo: CorreoSimulado;

  const diaIso = (dias: number): string =>
    fechaFutura(dias).toISOString().slice(0, 10);

  const instanteIso = (dias: number, hora: number): string => {
    const fecha = fechaFutura(dias);
    fecha.setUTCHours(hora, 0, 0, 0);
    return fecha.toISOString();
  };

  const alta = (direccion: string, nombres: string) => ({
    nombres,
    apellidoPaterno: 'Prueba',
    apellidoMaterno: 'Fase',
    correo: direccion,
    pais: 'México',
    codigoPais: 'MX',
    materiaPrincipal: 'Matemáticas',
    gradoAcademico: 'Maestría',
    especialidad: 'Educación',
    password: 'PracticaSegura12',
    aceptaAviso: true,
  });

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

  beforeAll(async () => {
    const e2e: AppE2E = await crearAppE2E();
    app = e2e.app;
    prisma = e2e.prisma;
    correo = e2e.correo;
    await limpiarBase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('registra, confirma, publica y une a dos docentes sin institución', async () => {
    const correoA = 'solo.a.fase1@prueba.mx';
    const correoB = 'solo.b.fase1@prueba.mx';

    for (const [direccion, nombre] of [
      [correoA, 'Ana'],
      [correoB, 'Beto'],
    ]) {
      await request(app.getHttpServer())
        .post('/auth/registro-docente-solitario')
        .send(alta(direccion, nombre))
        .expect(201);

      const token = tokenConfirmacionDe(direccion);
      expect(token).toBeTruthy();
      await request(app.getHttpServer())
        .get('/auth/confirmar-correo')
        .query({ token })
        .expect(200);
    }

    const loginA = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ correo: correoA, password: 'PracticaSegura12' })
      .expect(201);
    const loginB = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ correo: correoB, password: 'PracticaSegura12' })
      .expect(201);

    expect(loginA.body.usuario.rol).toBe('DOCENTE');
    expect(loginB.body.usuario.rol).toBe('DOCENTE');
    expect(loginA.body.usuario.roles).toEqual(['DOCENTE']);
    expect(loginA.body.usuario.docenteIndependiente).toBe(true);
    expect(loginB.body.usuario.docenteIndependiente).toBe(true);

    const tokenA = loginA.body.access_token as string;
    const tokenB = loginB.body.access_token as string;

    // Fase 6: el alta ya **no crea una institución temporal**. El docente queda
    // vinculado a la Comunidad de Apoyo a Clases Espejo, que es una sola fila
    // compartida por todos los docentes sin institución.
    const vinculoA = await prisma.docenteInstitucion.findFirstOrThrow({
      where: {
        activo: true,
        docente: { usuario: { correo: correoA } },
      },
      select: {
        numeroEmpleado: true,
        institucion: {
          select: { id: true, tipo: true, esTemporal: true, nombre: true },
        },
        docente: { select: { pais: true, codigoPais: true } },
      },
    });
    expect(vinculoA.institucion.tipo).toBe('COMUNIDAD');
    expect(vinculoA.institucion.esTemporal).toBe(false);
    expect(vinculoA.institucion.nombre).toBe(
      'Comunidad de Apoyo a Clases Espejo',
    );
    expect(vinculoA.numeroEmpleado).not.toBe('');
    // El país es de la persona, no de la red.
    expect(vinculoA.docente.pais).toBe('México');
    expect(vinculoA.docente.codigoPais).toBe('MX');

    const temporales = await prisma.institucion.count({
      where: { esTemporal: true },
    });
    expect(temporales).toBe(0);

    // La red no aparece como destino de una solicitud institucional.
    const catalogo = await request(app.getHttpServer())
      .get('/instituciones')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(
      (catalogo.body as { id: number }[]).some(
        (fila) => fila.id === vinculoA.institucion.id,
      ),
    ).toBe(false);

    const creada = await request(app.getHttpServer())
      .post('/docente-solitario/clases')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        titulo: 'Clase de prueba fase uno',
        materia: 'Matemáticas',
        objetivo:
          'Comprobar el flujo completo de una clase entre dos docentes sin institución.',
        pais: 'México',
        nivelEducativo: 'Superior',
        fechaInicio: diaIso(30),
        fechaFin: diaIso(45),
        zonaHoraria: 'America/Mexico_City',
        sesiones: [
          {
            titulo: 'Sesión uno',
            fechaHora: instanteIso(31, 16),
            duracionMinutos: 60,
          },
          {
            titulo: 'Sesión dos',
            fechaHora: instanteIso(38, 16),
            duracionMinutos: 60,
          },
        ],
      })
      .expect(201);

    const claseId = creada.body.id as number;
    expect(claseId).toBeGreaterThan(0);

    const publicada = await request(app.getHttpServer())
      .post(`/docente-solitario/clases/${claseId}/publicar`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(201);

    const url = publicada.body.url as string;
    expect(url).toContain('/unirse/');
    const tokenInvitacion = url.split('/unirse/')[1];
    expect(tokenInvitacion).toBeTruthy();

    // Sin sesión no se revela el resumen de la invitación.
    await request(app.getHttpServer())
      .get(`/invitaciones-clase/${tokenInvitacion}`)
      .expect(401);

    const resumen = await request(app.getHttpServer())
      .get(`/invitaciones-clase/${tokenInvitacion}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(resumen.body.titulo).toBe('Clase de prueba fase uno');

    const aceptada = await request(app.getHttpServer())
      .post(`/invitaciones-clase/${tokenInvitacion}/aceptar`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(201);
    expect(aceptada.body.proyectoId).toBeGreaterThan(0);

    const proyectoId = aceptada.body.proyectoId as number;
    const proyecto = await prisma.proyectoClaseEspejo.findUniqueOrThrow({
      where: { id: proyectoId },
      select: {
        docentes: { select: { rol: true } },
        participantes: {
          select: {
            institucionId: true,
            docenteInstitucionId: true,
            esRed: true,
            estado: true,
          },
        },
        sesiones: { select: { titulo: true } },
        listasAlumnos: true,
      },
    });
    expect(proyecto.docentes).toHaveLength(2);
    // Fase 6.8: en la red el participante es la **persona**: dos docentes de la
    // Comunidad son dos participantes, cada uno con su lista de alumnos.
    expect(proyecto.participantes).toHaveLength(2);
    expect(proyecto.participantes.every((p) => p.esRed)).toBe(true);
    expect(proyecto.participantes[0].estado).toBe('APROBADA');
    expect(proyecto.sesiones).toHaveLength(2);
    expect(proyecto.listasAlumnos).toHaveLength(0);

    // Cada docente solitario tiene su lista y su alumno. Para la prueba se
    // crean directamente: el objetivo es comprobar la emisión y el sello CACE,
    // no volver a probar el importador de Excel.
    for (const [indice, participante] of proyecto.participantes.entries()) {
      const lista = await prisma.listaAlumnos.create({
        data: {
          proyectoId,
          institucionId: participante.institucionId,
          // Fase 6.8: en la red la lista es de cada docente.
          docenteInstitucionId: participante.docenteInstitucionId,
          subidaPorUsuarioId:
            indice === 0
              ? (loginA.body.usuario.id as number)
              : (loginB.body.usuario.id as number),
          origen: 'PEGADO',
          consentimientoVersion: 'prueba-e2e',
          consentimientoEn: new Date(),
          alumnos: {
            create: {
              nombre: `Alumno ${indice + 1}`,
              matricula: `MAT-${indice + 1}`,
              orden: 1,
              incluido: true,
            },
          },
        },
        select: { id: true },
      });
      expect(lista.id).toBeGreaterThan(0);
    }

    await prisma.plantillaCertificado.create({
      data: {
        version: 1,
        activa: true,
        anchoPx: 2480,
        altoPx: 1748,
        campos: {},
        textosLegales: {},
        firmaNombre: 'Presidencia de Prueba',
      },
    });
    await prisma.proyectoClaseEspejo.update({
      where: { id: proyectoId },
      data: { estado: 'FINALIZADO' },
    });

    const emision = await request(app.getHttpServer())
      .post(`/proyectos/${proyectoId}/certificados/emitir`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({})
      .expect(201);
    expect(emision.body.emitidos).toHaveLength(1);

    const certificado = await prisma.certificado.findFirstOrThrow({
      where: { proyectoId },
      select: { archivoPdf: true, folio: true },
    });
    expect(certificado.archivoPdf).toBeTruthy();
    expect(certificado.folio).toBeTruthy();

    // El enlace es de un solo uso.
    await request(app.getHttpServer())
      .post(`/invitaciones-clase/${tokenInvitacion}/aceptar`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(410);
  });
});
